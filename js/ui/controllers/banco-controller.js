/* ============================================
   BANCO-CONTROLLER.JS
   Logica del Banco (Magazzino).
   ============================================ */

   import { runAutoArchive } from "../../data/archive-repository.js";
   import { initSearchBar } from "../components/search-bar.js";
   import { openKeypad } from "../components/keypad.js";
   import { openCutCalculator } from "../components/cut-calculator.js";
   import { openModal } from "../components/modal.js";
   import { openClientPicker } from "../components/client-picker.js";
   import { getArticleFromCache, searchArticles } from "../../domain/article-service.js";
   import {
    setCart, getCart, getLines, subscribe,
    createLineFromArticle, computeLine, computeTotals,
    newLineId, formatEuro,
    isEmpty, canConfirm
  } from "../../domain/cart-service.js";
  import { waitForArticlesDownload } from "../../data/article-repository.js";
  import {
    createCart, loadCart, listenCart, listenAllCarts, getCurrentCartId,
    setCurrentCartId, addLine, updateLine, deleteLine, updateTotals,
    updateNote, updateClient, markCartAsModified,
    updateStatus, sendFromBanco, saveDraftBancoChecks, bancoReviewContentKey, validBancoCheckedIds, lockCart, updateLineLock,
    generateOrderCode, getOrderTimestamp
  } from "../../data/cart-repository.js";
  import {
    trashCart, listenTrashCarts, restoreCart, deleteCartPermanently,
    runScheduledCleanup
  } from "../../data/trash-repository.js";
   import { getSession } from "../../core/auth.js";
   import { SummaryModal } from "../components/summary-modal.js";
import { CompareArticles } from "../components/compare-articles.js";
import { ProductCard } from "../components/product-card.js";
import { renderPriceDot } from "../components/price-dot.js";
import { openInvoiceModal } from "../components/invoice-modal.js";
import { openInvoiceNumberModal } from "../components/invoice-number-modal.js";
import { printInvoice } from "../components/print-invoice.js";
import { printDDT } from "../components/print-ddt.js";
import { generateInvoiceNumber, saveInvoiceToCart, peekNextInvoiceNumber, setNextInvoiceNumber } from "../../data/invoice-repository.js";
import { getClientByKey } from "../../data/client-repository.js";
import { openFornitoriModal } from "../components/fornitori-modal.js";
import { ESAURITI_FORNITORI, loadFornitori } from "../components/esauriti-fornitori.js";
import { openEsauritiModal } from "../components/esauriti-modal.js";
import { openFornitoriTendina, openEsauritoPopup } from "../components/esauriti-helpers.js";

let _user = null;
let _cartId = null;
let _unsubCart = null;
let _unsubAllCarts = null;
let _allCarts = [];
let _lastVisibleCarts = []; // 🆕 Salva la lista per far funzionare le frecce
let _midnightTimer = null;
let _ordersDropdownWired = false;
let _openActionsLines = new Set();
let _ordersFullView = false;
let _bancoWeekOffset = 0;     // 🆕 0 = settimana corrente, 1 = scorsa, ecc.
let _bancoActiveDay = null;   // 🆕 Giorno selezionato nella barra
let _orderNoteEditMode = false;   // 🆕 nota ordine: false = div giallo, true = textarea
let _noteSaving = false;          // 🆕 vero mentre saveOrderNote è in volo
let _isSending = false;           // 🆕 Blocco anti-doppio click per l'invio

   export async function initBancoController() {
     _user = getSession();
     if (!_user) return;
   
     showLoader("Caricamento articoli...");
     runAutoArchive();

     // Inizializza search bar
     initSearchBar(onArticleSelected);

     wireActionButtons();
     wireBottomButtons();
     wireFornitoriButton();
     wireEsauritiButton();

     // 🆕 Carica fornitori da Firebase (in background)
     loadFornitori().catch(err => console.error("loadFornitori:", err));
     startOrdersCounter();
     wireOrdersDropdown();
     wireOrdersViewToggle();   // 🆕 toggle vista completa
     wireTrashTab();
     wireNewCartTab();
     startTrashListener();
     runScheduledCleanup();
     cleanupEmptyModificaCarts();   // 🆕 pulisce carrelli vuoti in "modifica"
     
      // Click sul logo → Cassa
      const logoBtn = document.getElementById("bancoLogoBtn");
      if (logoBtn && !logoBtn._hasLogoClick) {
        logoBtn._hasLogoClick = true;
        logoBtn.addEventListener("click", () => {
          window.location.href = "cassa.html";
        });
      }
    
            // 🆕 Tasto F: impostazioni bolla
            const btnF = document.getElementById("btnInvoiceNumber");
            if (btnF && !btnF._hasFListener) {
              btnF._hasFListener = true;
              btnF.addEventListener("click", () => {
                openInvoiceNumberModal();
              });
            }
   
     // Carica o crea il carrello attivo
     await ensureActiveCart();
   
     console.log("🎛 Banco controller attivo");
     hideLoader(); 
   }
   
   /* ============================================
      CARRELLO ATTIVO
      ============================================ */
   
      async function ensureActiveCart() {
        let cartId = getCurrentCartId();
        let cart = null;
      
        // 🆕 Controlla se il carrello appartiene all'utente attuale
        if (cartId) {
          const owner = cartId.split("_")[0].replace(/^C/, "");
          if (owner !== _user.id) {
            console.log(`⚠️ Carrello "${cartId}" è di "${owner}", ma utente è "${_user.id}" → ne creo uno nuovo`);
            setCurrentCartId(null);
            cartId = null;
          }
        }
      
        if (cartId) {
          cart = await loadCart(cartId);
        }
      
        if (!cart) {
          cartId = await createCart(_user, null, "Cliente 1");
          cart = { meta: { id: cartId, clientName: "Cliente 1", status: "modifica" }, lines: {} };
        }
      
        _cartId = cartId;
        setCart(cart);
      
        if (_unsubCart) _unsubCart();
        _unsubCart = listenCart(cartId, (updated) => {
          if (!updated) return;
          setCart(updated);
          
          // 🛡️ ANTI-FALSO-BLUR: se l'utente sta scrivendo la nota, 
          // NON far ripartire il render che ucciderebbe la tastiera.
          if (_orderNoteEditMode) return;
          
          renderCart();
        });
      
        renderCart();
        renderTotals();
      }
   
   /* ============================================
      AGGIUNTA ARTICOLO
      ============================================ */
   
   async function onArticleSelected(articleKey) {
     const article = getArticleFromCache(articleKey);
     if (!article) return;
   
     if (!_cartId) {
       showToast("Errore: carrello non inizializzato", "error");
       return;
     }

     const cartId = _cartId;
     const epoch = cartChangeEpoch;
     const user = _user;
     const sameCart = () => _cartId === cartId && _user === user && !cartChanges && epoch === cartChangeEpoch;
     if (!sameCart()) return;
     const key = cartArticleKey(cartId,article);
     if (comparisonAdds.has(key)) {
       showToast("Attendi l’aggiunta già in corso.", "info");
       return;
     }
     const operation = {cartId,article,saved:false};
     comparisonAdds.set(key,operation);
     try {
       await markOrderAsModified(cartId,sameCart);
       if (!sameCart()) return;
       const existing = getLines().find(l => l.articleId === article.key);
       if (existing) {
         const newQty = (Number(existing.qty) || 0) + 1;
         const updated = computeLine({ ...existing, qty: newQty });
         await updateLine(cartId, existing.id, {
           qty: updated.qty,
           lineTotal: updated.lineTotal,
           discountAmount: updated.discountAmount
         });
         showToast(`+1 ${article.description} (${newQty})`, "success");
       } else {
         await addStandardCartLine(cartId,article,user);
         operation.saved = true;
         if (sameCart()) {
           settleComparisonAdds(cartId,getLines());
           showToast(`+ ${article.description}`, "success");
         }
       }
     } finally {
       if (!operation.saved) comparisonAdds.delete(key);
     }
   }
   
// A comparison can add a missing line, but must never increment an existing one.
const comparisonAdds = new Map();
let cartChanges = 0;
let cartChangeEpoch = 0;
async function duringCartChange(action) {
  cartChanges++;
  cartChangeEpoch++;
  try { return await action(); }
  finally { cartChanges--; }
}
const comparisonCode = value => String(value ?? "").trim().toLowerCase();
function cartArticleKey(cartId,article) {
  return JSON.stringify([cartId,comparisonCode(article.code) || article.key]);
}
async function addStandardCartLine(cartId,article,user) {
  const line = computeLine(createLineFromArticle(article,user));
  await addLine(cartId,newLineId(),line);
}
function comparisonHasLine(lines, article) {
  const code = comparisonCode(article.code);
  return lines.some(line => line.articleId === article.key || (code && comparisonCode(line.code) === code));
}
function comparisonCartIsWritable(cartId, user) {
  const meta = getCart()?.meta;
  return Boolean(cartId && cartId === _cartId && user && user === _user && !_isSending && !cartChanges
    && (!meta?.id || meta.id === cartId) && ["modifica","sbloccato"].includes(meta?.status));
}
function settleComparisonAdds(cartId, lines) {
  for (const [key, request] of comparisonAdds) {
    if (request.cartId === cartId && request.saved && comparisonHasLine(lines, request.article)) {
      comparisonAdds.delete(key);
    }
  }
}
async function addMissingFromComparison(boundCartId, articleKey) {
  const user = _user;
  const article = getArticleFromCache(articleKey);
  const epoch = cartChangeEpoch;
  const canWrite = () => epoch === cartChangeEpoch && comparisonCartIsWritable(boundCartId,user)
    && !comparisonHasLine(getLines(),article);
  if (!article || !canWrite()) return false;
  const key = cartArticleKey(boundCartId,article);
  if (comparisonAdds.has(key)) return false;
  const request = {cartId:boundCartId,article,saved:false};
  comparisonAdds.set(key,request);
  try {
    await markOrderAsModified(boundCartId,canWrite);
    if (!canWrite()) return false;
    await addStandardCartLine(boundCartId,article,user);
    request.saved = true;
    if (_cartId === boundCartId) {
      settleComparisonAdds(boundCartId,getLines());
      showToast(`+ ${article.description}`, "success");
    }
    return true;
  } finally {
    if (!request.saved) comparisonAdds.delete(key);
  }
}

   /* ============================================
      AZIONI SU UNA RIGA
      ============================================ */
   
      async function onLineAction(lineId, action, extra) {
        const line = getLines().find(l => l.id === lineId);
        if (!line) return;

                        // 🆕 LAVORO D — toggle tasti azione (non richiede markOrderAsModified)
        if (action === "toggle-actions") {
          const cartLineEl = document.querySelector(`.cart-line[data-line-id="${lineId}"]`);
          if (!cartLineEl) return;
          const actionsEl = cartLineEl.querySelector(".cart-line-actions");
          if (!actionsEl) return;
          if (actionsEl.hasAttribute("hidden")) {
            actionsEl.removeAttribute("hidden");
            _openActionsLines.add(lineId);
          } else {
            actionsEl.setAttribute("hidden", "");
            _openActionsLines.delete(lineId);
          }
          return;
        }

        await markOrderAsModified();
      
        if (action === "inc") {
          const newQty = (Number(line.qty) || 0) + 1;
          const updated = computeLine({ ...line, qty: newQty });
          await updateLine(_cartId, lineId, {
            qty: updated.qty,
            lineTotal: updated.lineTotal,
            discountAmount: updated.discountAmount
          });
        }
        else if (action === "dec") {
          const newQty = (Number(line.qty) || 0) - 1;
          if (newQty <= 0) {
            await onLineAction(lineId, "delete");
            return;
          }
          const updated = computeLine({ ...line, qty: newQty });
          await updateLine(_cartId, lineId, {
            qty: updated.qty,
            lineTotal: updated.lineTotal,
            discountAmount: updated.discountAmount
          });
        }
        else if (action === "edit-qty") {
          await openKeypadForLine(lineId, "qty");
        }
        else if (action === "edit-price") {
          await openKeypadForLine(lineId, "price");
        }
        else if (action === "edit-price-base") {
          await openKeypadForLine(lineId, "price-base");
        }
        else if (action === "change-unit") {
          if (!extra) return;
          await updateLine(_cartId, lineId, { unit: extra });
          showToast(`Unità: ${extra}`, "success");
        }
        else if (action === "change-unit") {
          const newUnit = arguments[2];
          if (!newUnit) return;
          await updateLine(_cartId, lineId, {
            unit: newUnit
          });
          showToast(`Unità: ${newUnit}`, "success");
        }
        else if (action === "forbici") {
          await cycleForbici(lineId);
        }
        else if (action === "discount" || action === "edit-discount") {
          const result = await openKeypad({
            title: "Sconto %",
            value: line.discountPct || 0,
            unit: "%",
            allowDecimal: true,
            min: 0,
            max: 100
          });
          if (result == null) return;
      
          const updated = computeLine({ ...line, discountPct: result });
          await updateLine(_cartId, lineId, {
            discountPct: updated.discountPct,
            discountAmount: updated.discountAmount,
            lineTotal: updated.lineTotal
          });
          if (result > 0) {
            showToast(`Sconto ${result}% applicato`, "success");
          } else {
            showToast("Sconto rimosso", "info");
          }
        }
        else if (action === "delete") {
          if (!confirm(`Eliminare "${line.description}" dal carrello?`)) return;
          await deleteLine(_cartId, lineId);
        }
        else if (action === "return") {
          const confirmMsg = line.isReturn ? "Annullare il reso per questo articolo?" : "Questo articolo è un reso?";
          if (!confirm(confirmMsg)) return;

          const updated = computeLine({ ...line, isReturn: !line.isReturn });
          await updateLine(_cartId, lineId, {
            isReturn: updated.isReturn,
            lineTotal: updated.lineTotal,
            discountAmount: updated.discountAmount
          });
        }
        else if (action === "note") {
          const note = prompt("Nota per questa riga:", line.note || "");
          if (note === null) return;
          await updateLine(_cartId, lineId, { note });
        }
        else if (action === "product-card") {
          const article = getArticleFromCache(line.articleId);
          if (!article) {
            showToast("Articolo non trovato", "error");
            return;
          }
          ProductCard.open({
            articleData: article,
            onSaved: () => {
              // ricarica cache per aggiornare descrizioni
              import("../../domain/article-service.js").then(m => m.reloadArticles());
            }
          });
        }
        else if (action === "order") {
          // 🆕 Step 2A — tendina fornitori sotto al tasto 🛒
          const anchorBtn = document.querySelector(
            `.cart-line[data-line-id="${lineId}"] [data-action="order"]`
          );
          if (!anchorBtn) return;
          openFornitoriTendina(anchorBtn, (fornitore) => {
            openEsauritoPopup({
              description: line.description,
              fornitore,
              initialQty: line.esauritoQty ?? 0,
              initialNote: line.esauritoNote || "",
              onConfirm: async (qty, note) => {
                await updateLine(_cartId, lineId, {
                  esauritoFornitore: fornitore,
                  esauritoQty: qty,
                  esauritoNote: note
                });
                showToast(`📦 Esaurito · ${fornitore.nome}`, "success");
              }
            });
          });
        }
      }
   
   /* ============================================
      RENDER
      ============================================ */
   
      function renderCart() {
        const area = document.getElementById("cartArea");
        if (!area) return;

        // 🆕 Salva stato textarea nota (se sei in edit mode)
        // 🛡️ ANTI-FALSO-BLUR: salvo SEMPRE il valore, non solo se ha il focus,
        // perché il re-render di Firebase può rubare il focus per 1 frame.
        const prevNoteInput = document.getElementById("orderNoteInput");
        let noteState = null;
        if (prevNoteInput && _orderNoteEditMode) {
          noteState = {
            value: prevNoteInput.value,
            selStart: prevNoteInput.selectionStart ?? prevNoteInput.value.length,
            selEnd: prevNoteInput.selectionEnd ?? prevNoteInput.value.length,
            wasFocused: document.activeElement === prevNoteInput
          };
        }
      
        const cart = getCart();
        const lines = getLines();
        settleComparisonAdds(_cartId,lines);
        
        // 🆕 LAVORO A — in banco il più recente sta in cima
        lines.sort((a, b) => {
          const ta = Number(a.addedAt || 0);
          const tb = Number(b.addedAt || 0);
          return tb - ta;
        });
      
        // Aggiorna client bar
        updateClientBar(cart);
      
        if (lines.length === 0) {
          CompareArticles.close();
          area.innerHTML = `
            <div class="cart-empty">
              <div class="cart-empty-icon">🛒</div>
              <div class="cart-empty-text">Carrello vuoto</div>
              <div class="cart-empty-hint">
                Cerca un articolo con il campo qui sopra oppure usa il tastierino
              </div>
            </div>
          `;
          return;
        }
      
        const orderNote = cart?.meta?.note || "";
      
        const linesHtml = lines.map((line, idx) => {
          const total = formatEuro(line.lineTotal);
          const discountBadge = ""; // spostato dentro cart-line-actions
      
          const unit = (line.unit || "PZ").toUpperCase();
          const isMeasured = ["KG", "MT", "MQ"].includes(unit);
  
          const article = getArticleFromCache(line.articleId);
          const priceDot = renderPriceDot(article, { size: "sm" });
      
          const forbiciState = line.forbiciState || "neutro";
          const forbiciIcon = "✂️";
          const forbiciLabel = {
            neutro:      "FORBICI",
            scampolo:    "SCAMPOLO",
            rotolo:      "ROTOLO",
            scaglionato: "SCAGLIONATO"
          }[forbiciState];
      
          const noteIndicator = line.note
          ? `<span class="line-note-indicator" title="${escapeHtml(line.note)}">📝</span>`
          : "";

        // 🎨 LAVORO B — colore STABILE basato su hash dell'ID riga
        // (non cambia quando aggiungi altri articoli)
        const colorClass = `clr-${hashLineId(line.id) % 10}`;
        // 🆕 Step 2B — bordo colorato se l'articolo è esaurito
        const esauritoStyle = line.esauritoFornitore
          ? `border-color:${line.esauritoFornitore.colore} !important;`
          : "";
      
                     return `
              <div class="cart-line ${colorClass}" data-line-id="${line.id}" style="${esauritoStyle}">
              <div class="cart-line-grid">

                <!-- Colonna 1: descrizione + codice cliccabile -->
                <div class="clv2-prod">
                  <div class="cart-line-desc pc-clickable" data-action="product-card" title="Apri scheda prodotto">
                    ${idx + 1}. ${escapeHtml(line.description)} ${noteIndicator}
                  </div>
                  <button class="cart-line-code-toggle" data-action="toggle-actions" type="button" title="Mostra/nascondi tasti">
                    ${escapeHtml(line.code)} • ${escapeHtml(line.unit)}
                  </button>
                  ${line.esauritoFornitore ? `
                    <div class="cart-line-esaurito" style="color:${line.esauritoFornitore.colore};">
                      📦 ESAURITO · ${escapeHtml(line.esauritoFornitore.nome)}
                    </div>
                  ` : ""}
                </div>

                <!-- Colonna 2: qty + unità + H×L + prezzo base -->
                <div class="clv2-qty-col">
                  <div class="cart-line-qty">
                    <button class="qty-btn" data-action="dec">−</button>
                    <button class="qty-value qty-editable" data-action="edit-qty" title="Modifica">${formatQty(line.qty)}</button>
                    <button class="qty-btn" data-action="inc">+</button>
                  </div>

                  <select class="cart-line-unit" data-action="change-unit" data-line-id="${line.id}">
                    <option value="PZ" ${unit === "PZ" ? "selected" : ""}>PZ</option>
                    <option value="KG" ${unit === "KG" ? "selected" : ""}>KG</option>
                    <option value="MT" ${unit === "MT" ? "selected" : ""}>MT</option>
                    <option value="MQ" ${unit === "MQ" ? "selected" : ""}>MQ</option>
                  </select>

                  ${unit === "MQ" ? `
                    <div class="clv2-hxl">
                      <span class="clv2-hxl-label">H</span>
                      <input type="number" class="clv2-hxl-input" data-field="h"
                             value="${line.h ?? ""}" placeholder="0" step="0.01" inputmode="decimal">
                      <span class="clv2-hxl-x">×</span>
                      <span class="clv2-hxl-label">L</span>
                      <input type="number" class="clv2-hxl-input" data-field="l"
                             value="${line.l ?? ""}" placeholder="0" step="0.01" inputmode="decimal">
                    </div>
                  ` : ""}

                  ${isMeasured ? `
                    <div class="clv2-base">
                      <button class="clv2-base-label" data-action="edit-price-base" title="Apri calcolatore">PREZZO BASE</button>
                      <button class="clv2-base-value" data-action="edit-price" title="Modifica prezzo base">${formatEuro(line.basePrice || 0)}</button>
                    </div>
                  ` : ""}
                </div>

                    <!-- Colonna 3: prezzo -->
                <div class="cart-line-price-inline" data-action="edit-price">
                  ${renderPriceInline(line, isMeasured, priceDot)}
                </div>

                <!-- Colonna 4: totale -->
                <div class="cart-line-total-inline">
                  ${renderTotalInline(line)}
                </div>

              </div>

              ${(line.isReturn || line.note) ? `
                <div class="cart-line-note-row">
                  ${line.isReturn ? `<span class="reso-badge">RESO</span>` : ""}
                  ${line.note ? `<span class="cart-line-note">📝 ${escapeHtml(line.note)}</span>` : ""}
                </div>
              ` : ""}

              <div class="cart-line-actions"${_openActionsLines.has(line.id) ? "" : " hidden"}>
                <div class="actions-left">
                  <button class="line-action forbici forbici-${forbiciState}" data-action="forbici" title="${forbiciLabel}">
                    <span class="forbici-icon">${forbiciIcon}</span>
                    <span class="forbici-label">${forbiciLabel}</span>
                  </button>

                  ${forbiciState === "scampolo" ? `
                    <button class="scampolo-pct" data-action="edit-discount" title="Modifica % scampolo">
                      ${line.discountPct || 30}
                    </button>
                    <span class="scampolo-pct-symbol">%</span>
                    <span class="scampolo-disc-amount">-${formatEuro(line.discountAmount || 0)}</span>
                  ` : `
                    <button class="line-action" data-action="discount" title="Sconto %">%</button>
                    ${line.discountPct > 0 ? `<span class="line-discount-badge">-${line.discountPct}%</span>` : ""}
                  `}
                </div>

                <div class="actions-right">
                  <button class="line-action" data-action="return" title="Reso">R</button>
                  <button class="line-action" data-action="note" title="Nota">📄</button>
                  <button class="line-action" data-action="order" title="Ordina">🛒</button>
                  <button class="line-action danger" data-action="delete" title="Elimina">🗑</button>
                </div>
              </div>
            </div>
          `;
        }).join("");
      
        const noteHtml = `
        <div class="order-note-wrapper">
          <label class="order-note-label">
            <span class="order-note-icon">📝</span>
            Nota ordine
          </label>
          ${_orderNoteEditMode || !orderNote
            ? `<textarea class="order-note-textarea" id="orderNoteInput"
                        placeholder="Scrivi e premi INVIO per salvare..."
                        rows="2">${escapeHtml(orderNote)}</textarea>`
            : `<div class="order-note-display" id="orderNoteDisplay"
                     title="Clicca per modificare">${escapeHtml(orderNote)}</div>`
          }
        </div>
      `;
      
        area.innerHTML = linesHtml + noteHtml
          + '<button type="button" class="btn compare-inline-trigger" aria-expanded="false" aria-controls="cart-compare-mount">Confronta articoli</button><div id="cart-compare-mount"></div>';
        const compareMount = area.querySelector('#cart-compare-mount');
        CompareArticles.remount(compareMount, _cartId, lines.slice());
        area.querySelector('.compare-inline-trigger').addEventListener('click', () => {
          const boundCartId = _cartId;
          CompareArticles.toggle({
            mount: compareMount, cartKey: boundCartId, cartLines: getLines().slice(),
            getArticle: getArticleFromCache,
            search: (term, limit) => searchArticles(term, limit, 0).results,
            addToCart: (art) => addMissingFromComparison(boundCartId, art.key),
          });
        });
      
        area.querySelectorAll(".cart-line").forEach(el => {
          const lineId = el.dataset.lineId;

          el.querySelectorAll("[data-action]").forEach(btn => {
            const tag = btn.tagName.toLowerCase();
            if (tag === "select") {
              btn.addEventListener("change", (e) => {
                e.stopPropagation();
                onLineAction(lineId, "change-unit", e.target.value);
              });
            } else {
              btn.addEventListener("click", (e) => {
                e.stopPropagation();
                onLineAction(lineId, btn.dataset.action);
              });
            }
          });

          el.querySelectorAll(".clv2-hxl-input").forEach(input => {
            input.addEventListener("change", () => onHlChange(lineId, el));
          });
        });
          
      
      
        const noteInput = document.getElementById("orderNoteInput");
        if (noteInput) {
          // Ripristina valore + cursore + focus
          if (noteState) {
            noteInput.value = noteState.value;
            if (noteState.wasFocused) {
              noteInput.focus();
              try {
                noteInput.setSelectionRange(noteState.selStart, noteState.selEnd);
              } catch (e) { /* ignora */ }
            }
          }

          // Premi INVIO → salva e passa in modalità "display giallo"
          noteInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (_noteSaving) return;          // già in volo, ignora
              _noteSaving = true;
              saveOrderNote(noteInput.value)
                .then(() => {
                  _orderNoteEditMode = false;
                  renderCart();
                })
                .finally(() => {
                  _noteSaving = false;          // sempre, anche in caso di errore
                });
            }
          });

          // Clicchi fuori (blur) → stessa logica di INVIO
          noteInput.addEventListener("blur", () => {
            // Piccolo timeout per evitare che un click su un altro tasto
            // faccia scattare il blur prima che il click venga registrato.
            setTimeout(() => {
              // Se la textarea è stata rimossa dal DOM per un re-render esterno, ignora
              if (!document.body.contains(noteInput)) return;
              // Salta solo se nota nuova mai compilata (entrambi vuoti).
              // Se orderNote aveva un valore e l'utente l'ha cancellato, procede
              // per salvare la stringa vuota (cancellazione voluta).
              if (noteInput.value === "" && orderNote === "") return;
              if (_noteSaving) return;          // salvataggio già in corso, non duplicare
              _noteSaving = true;
              saveOrderNote(noteInput.value)
                .then(() => {
                  _orderNoteEditMode = false;
                  renderCart();
                })
                .finally(() => {
                  _noteSaving = false;          // sempre, anche in caso di errore
                });
            }, 150);
          });
        }

               // 🆕 Clic sul div giallo → torna in edit mode
                const noteDisplay = document.getElementById("orderNoteDisplay");
                if (noteDisplay) {
                  noteDisplay.addEventListener("click", () => {
                    _orderNoteEditMode = true;
                    renderCart();
                    // Fai focus sulla textarea appena creata
                    setTimeout(() => {
                      const ta = document.getElementById("orderNoteInput");
                      if (ta) {
                        ta.focus();
                        ta.setSelectionRange(ta.value.length, ta.value.length);
                      }
                    }, 30);
                  });
                }
              
      
        renderTotals();
        updateBolButton(); // 🆕 Forza l'aggiornamento del tasto BOL
        scheduleTotalsSync();
      }
      
      /**
       * Aggiorna la barra cliente in alto.
       */
      function updateClientBar(cart) {
        const nameEl = document.getElementById("clientName");
        const countEl = document.getElementById("clientCount");
        const changeBtn = document.getElementById("btnClientPicker");
        
        // 🆕 Spostato qui in alto così è visibile in tutta la funzione
        const meta = cart?.meta || {};
      
        if (nameEl) {
          let name;
          if (meta.invoiceNumber) {
            const clientPart = (meta.clientName && meta.clientName !== "Cliente 1")
              ? ` · ${meta.clientName}`
              : "";
            name = `Fattura ${meta.invoiceNumber}${clientPart}`;
          } else if (meta.orderNumber && meta.orderCode) {
            name = `Ordine #${meta.orderNumber} - ${meta.orderCode}`;
          } else {
            name = meta.clientName || "Cliente 1";
          }
          const status = meta.status || "modifica";
          const icon = getClientIcon(status, meta.wasModified);
          nameEl.textContent = icon ? `${name} ${icon}` : name;

          // 👁️ Blocco 4 — occhio vicino a CAMBIA (angolo destro della client-bar)
          const bar = nameEl.closest(".client-bar");
          if (bar) {
            const oldEye = bar.querySelector(".client-eye");
            if (oldEye) oldEye.remove();
            const eyeHtml = renderEyeBanco(meta.seenBy);
            if (eyeHtml) {
              const changeBtnInBar = bar.querySelector("#btnClientPicker");
              if (changeBtnInBar) {
                changeBtnInBar.insertAdjacentHTML("beforebegin", eyeHtml);
              }
            }
          }
        }
      
        if (countEl) {
          const lines = getLines();
          countEl.textContent = `${lines.length} art.`;
        }
        
        if (changeBtn) {
          if (!changeBtn._hasListener) {
            changeBtn._hasListener = true;
            changeBtn.addEventListener("click", openClientPickerForCart);
          }
          
          // 🆕 Nasconde il tasto CAMBIA se la fattura non è ancora stata creata
          // Appare solo quando meta.invoiceNumber esiste (cioè dopo aver premuto BOL)
          if (meta.invoiceNumber) {
            changeBtn.style.display = ""; // Mostra
          } else {
            changeBtn.style.display = "none"; // Nascondi
          }
        }
      }

      /**
       * 👁️ Blocco 4 — Ritorna l'HTML dell'occhio se ALTRI utenti
       * (diversi da quello corrente) hanno visto questo ordine.
       * Altrimenti stringa vuota.
       */
      function renderEyeBanco(seenBy) {
        if (!seenBy || typeof seenBy !== "object") return "";
        const seen = Object.entries(seenBy)
          .filter(([, ts]) => Number(ts) > 0)
          .sort((a, b) => Number(b[1]) - Number(a[1]));
        if (seen.length === 0) return "";

        const users = seen.map(([uid]) => uid.toUpperCase()).join(", ");
        const lastTs = Number(seen[0][1]) || 0;
        const d = new Date(lastTs);
        const hh = String(d.getHours()).padStart(2, "0");
        const mm = String(d.getMinutes()).padStart(2, "0");
        const tooltip = `Visto da ${users} · ${hh}:${mm}`;
        return `<span class="client-eye" style="margin-left:8px;opacity:0.7;cursor:help;font-size:0.95rem;" title="${tooltip}">👁️</span>`;
      }
            /**
       * 👁️ Occhio per il BANNER dell'anteprima ordine.
       * Appare solo se qualcuno ha visto l'ordine.
       */
            function renderEyeBanner(seenBy) {
              if (!seenBy || typeof seenBy !== "object") return "";
              const seen = Object.entries(seenBy)
                .filter(([, ts]) => Number(ts) > 0)
                .sort((a, b) => Number(b[1]) - Number(a[1]));
              if (seen.length === 0) return "";
      
              const users = seen.map(([uid]) => uid.toUpperCase()).join(", ");
              const lastTs = Number(seen[0][1]) || 0;
              const d = new Date(lastTs);
              const hh = String(d.getHours()).padStart(2, "0");
              const mm = String(d.getMinutes()).padStart(2, "0");
              const tooltip = `Visto da ${users} · ${hh}:${mm}`;
              return `<span class="banco-order-eye" title="${tooltip}" style="cursor:help;">👁️</span>`;
            }
      /**
 * Apre il client picker e aggiorna il carrello.
 */
async function openClientPickerForCart() {
  const cart = getCart();
  const currentName = cart?.meta?.clientName || "Cliente 1";

  const result = await openClientPicker({
    currentClientName: currentName
  });

  if (!result) return; // annullato

  // Aggiorna il carrello su Firebase
  await updateClient(_cartId, result.clientKey, result.name);
  showToast(`Cliente: ${result.name}`, "success");
}

   function renderTotals() {
     const lines = getLines();
     const totals = computeTotals(lines);
   
     const totalEl = document.getElementById("totalValue");
     if (totalEl) totalEl.textContent = formatEuro(totals.grandTotal);
   
     const countEl = document.getElementById("clientCount");
     if (countEl) countEl.textContent = `${lines.length} art.`;
   }
   
   /* ============================================
      UTILS
      ============================================ */
   
   function formatQty(q) {
     const n = Number(q);
     if (Number.isInteger(n)) return String(n);
     return n.toFixed(2).replace(".", ",");
   }
   
   function escapeHtml(s) {
     return String(s || "")
       .replace(/&/g, "&amp;")
       .replace(/</g, "&lt;")
       .replace(/>/g, "&gt;");
   }
   
   function showToast(msg, type = "info") {
    // 🆕 Safety: se body non è pronto, ignora
    if (!document.body) return;
    let container = document.querySelector(".toast-container");
    if (!container) {
      container = document.createElement("div");
      container.className = "toast-container";
      document.body.appendChild(container);
    }
    const toast = document.createElement("div");
     toast.className = `toast toast-${type}`;
     toast.textContent = msg;
     container.appendChild(toast);
     setTimeout(() => toast.remove(), 2500);
   }
   /**
 * Apre il tastierino per modificare un valore.
 */
   async function openKeypadForLine(lineId, field) {
    const line = getLines().find(l => l.id === lineId);
    if (!line) return;
  
    const unit = (line.unit || "PZ").toUpperCase();
  
    if (field === "qty") {
      const result = await openKeypad({
        title: "Quantità",
        value: line.qty,
        unit: line.unit,
        allowDecimal: true,
        min: 0.01
      });
      if (result == null) return;
  
      const updated = computeLine({ ...line, qty: result });
      await updateLine(_cartId, lineId, {
        qty: updated.qty,
        lineTotal: updated.lineTotal,
        discountAmount: updated.discountAmount
      });
      showToast(`Quantità: ${formatQty(result)} ${line.unit}`, "success");
      return;
    }
  
    if (field === "price-base") {
      const isMeasured = ["KG", "MT", "MQ"].includes(unit);
      if (!isMeasured) return;

      const art = getArticleFromCache(line.articleId);
      const result = await openCutCalculator({
        description: line.description,
        basePrice: art?.basePrice ?? line.basePrice ?? 0,
        totU: art?.totU ?? line.totU ?? 0,
        mtRot: art?.mtRot ?? line.mtRot ?? 0,
        unit: unit
      });

      if (result == null) return;
  
        // 🆕 qty = PESO in kg, prezzo = basePrice (€/kg)
        // I metri vengono salvati a parte in mtTotal per annotazione
        const updated = computeLine({
          ...line,
          qty: result.kg,               // 0,281 kg
          unitPrice: line.basePrice,    // 11,00 €/kg (invariato!)
          basePrice: line.basePrice     // 11,00 (invariato!)
        });
  
        await updateLine(_cartId, lineId, {
          qty: updated.qty,              // 0,281 (kg)
          unitPrice: updated.unitPrice,  // 11,00 (€/kg)
          lineTotal: updated.lineTotal,  // 3,09 ✅
          discountAmount: updated.discountAmount,
          // 🆕 Valori extra per riferimento
          totU: art?.totU ?? line.totU ?? 0,
          mtRot: art?.mtRot ?? line.mtRot ?? 0,
          kgPerUm: art?.kgPerUm ?? line.kgPerUm ?? 0,
          kgTotal: result.kg,            // 0,281 (peso)
          mtTotal: result.meters         // 10 (metri tagliati)
        });
  
        showToast(
          `${result.meters.toFixed(2).replace(".", ",")} mt → ${result.kg.toFixed(3).replace(".", ",")} kg → ${formatEuro(result.price)}`,
          "success"
        );
        return;
    }

    if (field === "price") {
      const isMeasured = ["KG", "MT", "MQ"].includes(unit);

      if (isMeasured) {
        // 🆕 Articolo a misura → modifica il PREZZO BASE (€/MQ, €/KG, €/MT)
        const result = await openKeypad({
          title: `Prezzo base (€/${unit})`,
          value: line.basePrice || 0,
          unit: "€/" + unit,
          allowDecimal: true,
          min: 0
        });
        if (result == null) return;

        const updated = computeLine({
          ...line,
          basePrice: result,
          unitPrice: result
        });
        await updateLine(_cartId, lineId, {
          basePrice: updated.basePrice,
          unitPrice: updated.unitPrice,
          lineTotal: updated.lineTotal,
          discountAmount: updated.discountAmount
        });
        showToast(`Prezzo base: ${formatEuro(result)}/${unit}`, "success");
        return;
      }

      // PZ → tastierino prezzo unitario normale
      const result = await openKeypad({
        title: "Prezzo unitario",
        value: line.unitPrice,
        unit: "€",
        allowDecimal: true,
        min: 0
      });
      if (result == null) return;

      const updated = computeLine({ ...line, unitPrice: result });
      await updateLine(_cartId, lineId, {
        unitPrice: updated.unitPrice,
        lineTotal: updated.lineTotal,
        discountAmount: updated.discountAmount
      });
      showToast(`Prezzo: ${formatEuro(result)}`, "success");
    }
  }
/**
 * Cicla lo stato forbici di una riga.
 * neutro → scampolo → rotolo → scaglionato → neutro
 *
 * SCAMPOLO: applica sconto 30% di default (modificabile dopo col tasto %)
 * ROTOLO: solo stato visivo
 * SCAGLIONATO: solo stato visivo
 * NEUTRO: rimuove tutti gli sconti
 */
async function cycleForbici(lineId) {
  const line = getLines().find(l => l.id === lineId);
  if (!line) return;

  const current = line.forbiciState || "neutro";
  const order = ["neutro", "scampolo", "rotolo", "scaglionato"];
  const nextIdx = (order.indexOf(current) + 1) % order.length;
  const next = order[nextIdx];

  // Reset dei campi
  const updates = {
    forbiciState: next,
    isRemnant: false,
    isRoll: false,
    isTiered: false
  };

  if (next === "scampolo") {
    // Applica sconto 30% di default
    const pct = 30;
    updates.isRemnant = true;
    updates.scampoloPct = pct;
    updates.discountPct = pct;

    const recalc = computeLine({ ...line, discountPct: pct });
    updates.discountAmount = recalc.discountAmount;
    updates.lineTotal = recalc.lineTotal;

    await updateLine(_cartId, lineId, updates);
    showToast(`Scampolo -${pct}%`, "success");
    return;
  }

  if (next === "rotolo") {
    // Rotolo: rimuove sconto scampolo (se c'era)
    updates.isRoll = true;
    updates.discountPct = 0;
    const recalc = computeLine({ ...line, discountPct: 0 });
    updates.discountAmount = recalc.discountAmount;
    updates.lineTotal = recalc.lineTotal;

    await updateLine(_cartId, lineId, updates);
    showToast("Rotolo intero", "info");
    return;
  }

  if (next === "scaglionato") {
    // Scaglionato: solo stato visivo (auto-apply scaglioni in Blocco 10)
    updates.isTiered = true;
    await updateLine(_cartId, lineId, updates);
    showToast("Scaglionato", "info");
    return;
  }

  // neutro → rimuove tutti gli sconti
  updates.discountPct = 0;
  const recalc = computeLine({ ...line, discountPct: 0 });
  updates.discountAmount = recalc.discountAmount;
  updates.lineTotal = recalc.lineTotal;

  await updateLine(_cartId, lineId, updates);
  showToast("Forbici: neutro", "info");
}
/**
 * Salva la nota dell'ordine su Firebase.
 */
async function saveOrderNote(text) {
  if (!_cartId) return;
  try {
    await updateNote(_cartId, text);
  } catch (e) {
    console.error("Errore salvataggio nota ordine:", e);
  }
}

/* ============================================
   BLOCCO 2B.4 — RIEPILOGO ORDINE
   ============================================ */

/**
 * Apre la modale di riepilogo ordine.
 * Mostra tutte le righe con checkbox + "spunta tutto".
 */
function summaryLines(cart) {
  // Usa la chiave Firebase, non un eventuale vecchio id nel contenuto della riga.
  return Object.entries(cart?.lines || {}).map(([id, line]) => ({ ...line, id }));
}

const draftCheckPending = new Set();

function waitForDraftCheckBeforeSending() {
  if (!draftCheckPending.has(_cartId)) return false;
  showToast("Attendi il salvataggio delle spunte prima di inviare.", "info");
  return true;
}

function metaForReview(cart) {
  return { ...cart?.meta, reviewKey: bancoReviewContentKey(cart), bancoCheckedLineIds: validBancoCheckedIds(cart) };
}

function openSummaryModal() {
  if (waitForDraftCheckBeforeSending()) return;
  const cart = getCart();
  const lines = summaryLines(cart);

  if (lines.length <= 1) {
    showToast("Il riepilogo serve da 2 articoli in su", "info");
    return;
  }

  const clientName = cart?.meta?.clientName || "Cliente 1";
  const cartId = _cartId;
  const meta = metaForReview(cart);
  const { revision, reviewKey } = SummaryModal.getChecks(cartId, meta, lines);

  SummaryModal.open({
    lines,
    clientName,
    cartId,
    meta,
    onDraftChange: cart?.meta?.status === "bozza" ? async (changes) => {
      draftCheckPending.add(cartId);
      try {
        return await saveDraftBancoChecks(cartId, revision, changes, reviewKey);
      } catch (error) {
        const message = error?.code === "banco/stale-order"
          ? error.message
          : "Spunte non salvate. Riprova quando torna la connessione.";
        showToast(message, "error");
        throw new Error(message);
      } finally {
        draftCheckPending.delete(cartId);
      }
    } : null,
    onConfirm: () => {
      showToast("✅ Ordine verificato! Ora premi UFF. o CONFERMA", "success");
    }
  });
}

/**
 * Collega il pulsante RIEP. alla modale.
 * Sicuro: non aggiunge listener doppi.
 */
function wireActionButtons() {
  const btnRiep = document.getElementById("btnRiepilogo");
  if (btnRiep && !btnRiep._hasSummaryListener) {
    btnRiep._hasSummaryListener = true;
    btnRiep.addEventListener("click", openSummaryModal);
    console.log("✅ Pulsante RIEP. collegato");
  }
}
/* ============================================
   BLOCCO 2B.5 — BOZZA / CONFERMA / TRASH
   ============================================ */

/**
 * 📤 Invia la bozza all'ufficio.
 * Il carrello resta aperto per aggiungere altri articoli.
 */

async function sendDraftToOffice() {
  if (waitForDraftCheckBeforeSending()) return;
  if (isEmpty()) {
    showToast("Carrello vuoto, niente da inviare", "error");
    return;
  }

  if (_isSending) return;
  _isSending = true;
  showLoader("Invio bozza in corso...");

  try {
    await waitForArticlesDownload();

    const currentCart = getCart();
    const checks = SummaryModal.getChecks(_cartId, metaForReview(currentCart), summaryLines(currentCart));
    await sendFromBanco(_cartId, "bozza", currentCart?.meta?.status || "modifica", checks);

    const hasCode = currentCart?.meta?.orderCode;
    if (!hasCode) {
      try {
        const code = await generateOrderCode(_cartId);
        showToast(`📤 Bozza inviata · #${code.number} - ${code.letter}`, "success");
      } catch (codeErr) {
        showToast("📤 Bozza inviata all'ufficio", "success");
      }
    } else {
      showToast("📤 Bozza inviata all'ufficio", "success");
    }

    console.log("📤 Bozza inviata e verificata:", _cartId);
  } catch (e) {
    console.error("Errore invio bozza:", e);
    if (e.code === "banco/stale-order") {
      showToast(e.message, "error");
      return;
    }
    alert("⚠️ Errore di rete: la bozza NON è stata inviata.\nControlla la connessione e riprova.");
  } finally {
    _isSending = false;
    hideLoader();
  }
}

/**
 * ✅ Conferma l'ordine.
 * Chiude il carrello e ne crea uno nuovo vuoto.
 */
async function confirmOrder() {
  if (waitForDraftCheckBeforeSending()) return;
  if (isEmpty()) {
    showToast("Carrello vuoto, niente da inviare", "error");
    return;
  }

  if (_isSending) return;
  _isSending = true;
  showLoader("Invio ordine in corso...");

  if (!confirm("Confermare l'ordine? Il carrello verrà chiuso e ne inizierà uno nuovo.")) {
    _isSending = false;
    hideLoader();
    return;
  }

  try {
    await waitForArticlesDownload();

    const cart = getCart();
    const currentStatus = cart?.meta?.status || "modifica";
    const finalStatus = currentStatus === "bozza" ? "in_arrivo" : "nuovo";

    const checks = SummaryModal.getChecks(_cartId, metaForReview(cart), summaryLines(cart));
    await sendFromBanco(_cartId, finalStatus, currentStatus, checks);

    const hasCode = cart?.meta?.orderCode;
    if (!hasCode) {
      try {
        const code = await generateOrderCode(_cartId);
        showToast(`✅ Ordine confermato · #${code.number} - ${code.letter}`, "success");
      } catch (codeErr) {
        showToast(`✅ Ordine confermato (${finalStatus})`, "success");
      }
    } else {
      showToast(`✅ Ordine confermato (${finalStatus})`, "success");
    }

    console.log("✅ Ordine confermato e verificato su Firebase:", _cartId);

    await switchToNewCart();
  } catch (e) {
    console.error("Errore conferma ordine:", e);
    if (e.code === "banco/stale-order") {
      showToast(e.message, "error");
      return;
    }
    alert("⚠️ Errore di rete: l'ordine NON è stato inviato.\nControlla la connessione e riprova.");
  } finally {
    _isSending = false;
    hideLoader();
  }
}

/**
 * 🗑 Cestina il carrello corrente.
 */
async function trashCurrentCart() {
  if (isEmpty()) {
    showToast("Carrello già vuoto", "info");
    return;
  }

  // 🆕 Blocco 8 — cestina solo se il carrello è in "modifica" o "sbloccato"
  // (cioè il banco ci sta lavorando). Se è già stato inviato all'ufficio
  // (bozza/nuovo/in_arrivo/fatto/pronto) NON va cestinato da qui.
  const cart = getCart();
  const status = cart?.meta?.status || "modifica";
  const canTrash = (status === "modifica");

  if (!canTrash) {
    if (!confirm(`Questo ordine è già stato inviato all'ufficio (stato: "${status}").\n\nVuoi comunque iniziare un nuovo carrello vuoto?\n(l'ordine resta in ufficio, NON viene cestinato)`)) {
      return;
    }
    // Solo nuovo carrello, NON cestinare
    await switchToNewCart();
    showToast("🆕 Nuovo carrello avviato", "success");
    return;
  }

  if (!confirm("Svuotare il carrello? Verrà spostato nel cestino.")) {
    return;
  }

  try {
    // 1) Sposta nel cestino (con source="banco")
    await trashCart(_cartId, "banco", _user);

    // 2) Passa a un nuovo carrello vuoto
    await switchToNewCart();

    showToast("🗑 Carrello cestinato", "success");
  } catch (e) {
    console.error("Errore cestinamento:", e);
    showToast("Errore durante il cestinamento", "error");
  }
}

/**
 * Collega i 3 pulsanti UFF., CONFERMA e TRASH.
 */
function wireBottomButtons() {
  const btnUff = document.getElementById("btnUfficio");
  if (btnUff && !btnUff._hasUffListener) {
    btnUff._hasUffListener = true;
    btnUff.addEventListener("click", sendDraftToOffice);
    console.log("✅ Pulsante UFF. collegato");
  }

  // 🆕 Tasto BOL
  const btnBol = document.getElementById("btnBol");
  if (btnBol && !btnBol._hasBolListener) {
    btnBol._hasBolListener = true;
    btnBol.addEventListener("click", handleBolClick);
    console.log("✅ Pulsante BOL. collegato");
  }

  const btnConf = document.getElementById("btnConferma");
  if (btnConf && !btnConf._hasConfListener) {
    btnConf._hasConfListener = true;
    btnConf.addEventListener("click", confirmOrder);
    console.log("✅ Pulsante CONFERMA collegato");
  }

  const btnTrash = document.getElementById("btnTrash");
  if (btnTrash && !btnTrash._hasTrashListener) {
    btnTrash._hasTrashListener = true;
    btnTrash.addEventListener("click", trashCurrentCart);
    console.log("✅ Pulsante TRASH collegato");
  }

  // Aggiorna subito il testo del BOL
  updateBolButton();
}

/* ============================================
   🆕 BLOCCO 7 — BOL / FATTURA
   ============================================ */

/**
 * Aggiorna testo e comportamento del tasto BOL in base
 * allo stato del carrello (già fatturato o no).
 */
function updateBolButton() {
  const btn = document.getElementById("btnBol");
  if (!btn) return;
  const cart = getCart();
  const meta = cart?.meta || {};

  // Aggiorna SOLO gli span interni (non textContent!)
  const iconEl = btn.querySelector(".bb-icon");
  const labelEl = btn.querySelector(".bb-label");
  if (!iconEl || !labelEl) return;

  if (meta.invoiceNumber) {
    iconEl.textContent = "🖨";
    labelEl.textContent = "STAMPA";
    btn.title = `Ristampa fattura ${meta.invoiceNumber}`;
  } else {
    iconEl.textContent = "📄";
    labelEl.textContent = "BOL.";
    btn.title = "Crea fattura";
  }
}

/**
 * Handler del tasto BOL.
 * - Se già fatturato → ristampa
 * - Altrimenti → popup → genera numero → salva → stampa
 */
/**
 * Handler del tasto BOL.
 * - Se già fatturato → ristampa
 * - Altrimenti → chiede CLIENTE → conferma → genera numero → salva → stampa
 */
async function handleBolClick() {
  if (isEmpty()) {
    alert("Carrello vuoto");
    return;
  }
  const cart = getCart();
  const meta = cart?.meta || {};

  // Già fatturato → il tasto è diventato "Stampa DDT" → stampa!
  if (meta.invoiceNumber) {
    let client = null;
    if (meta.clientId) {
      try { client = await getClientByKey(meta.clientId); } catch (e) {}
    }
    // Usa il nuovo template DDT definitivo
    printDDT({
      cart: cart,
      invoiceNumber: meta.invoiceNumber,
      client: client
    });
    return;
  }

  // 🆕 1) Apri il selettore cliente
  const pick = await openClientPicker({
    currentClientName: meta.clientName || "Cliente 1"
  });

  // Se l'utente annulla il selettore, fermiamo tutto
  if (!pick) return;

  // 🆕 2) Se ha scelto un cliente, salvalo sul carrello
  if (pick.clientKey) {
    try {
      await updateClient(_cartId, pick.clientKey, pick.name);
      meta.clientName = pick.name; // aggiorna in memoria per il messaggio
    } catch (e) {
      console.error("Errore salvataggio cliente:", e);
    }
  }

  // 🆕 3) Ora chiedi conferma con il cliente corretto
  const clientName = meta.clientName || "Cliente 1";
  const preview = await peekNextInvoiceNumber();
  const ok = confirm(
    "Creare fattura per questo ordine?\n\n" +
    "Cliente: " + clientName + "\n" +
    "Numero bolla: " + preview
  );
  if (!ok) return;

  try {
    const invoiceNumber = await generateInvoiceNumber();
    await saveInvoiceToCart(_cartId, invoiceNumber);

    if (cart?.meta) cart.meta.invoiceNumber = invoiceNumber;
    updateBolButton();
    updateClientBar(getCart());

    alert("✅ Fattura " + invoiceNumber + " creata!\n\nOra premi '🖨 Stampa DDT' per stamparla.");
  } catch (err) {
    console.error("Errore fatturazione:", err);
    alert("Errore: " + err.message);
  }
}
/* ============================================
   BLOCCO 2B.5b — Cambio carrello (fix listener)
   ============================================ */

/**
 * 🔄 Passa a un nuovo carrello vuoto.
 * Fa TUTTO: stacca il vecchio listener, crea il nuovo carrello,
 * riattacca il listener al NUOVO carrello, e renderizza.
 */
async function switchToNewCart() {
  return duringCartChange(() => switchToNewCartInternal());
}
async function switchToNewCartInternal() {
  // 🆕 Reset tasti aperti
  _openActionsLines.clear();

  // 1) Stacca il vecchio listener (importante!)
  if (_unsubCart) {
    _unsubCart();
    _unsubCart = null;
  }

  // 2) Crea un nuovo carrello vuoto
  const newId = await createCart(_user, null, "Cliente 1");
  _cartId = newId;

  // 3) Carica il nuovo carrello e mettilo in memoria
  const fresh = await loadCart(newId);
  if (fresh) setCart(fresh);

  // 4) Riattacca il listener al NUOVO carrello (fondamentale!)
  _unsubCart = listenCart(newId, (updated) => {
    if (!updated) return;
    setCart(updated);
    renderCart();
  });

  // 5) Renderizza
  renderCart();
  renderTotals();

  console.log("🔄 Passato a nuovo carrello:", newId);
  return newId;
}

/**
 * Segna l'ordine come "modificato" per la matita permanente.
 */

/**
 * Segna l'ordine come "modificato" per la matita permanente.
 */
async function markOrderAsModified(boundCartId = _cartId, canWrite = () => true) {
  if (!boundCartId || boundCartId !== _cartId) return;

  const cart = getCart();
  const status = cart?.meta?.status;

  // Il banco NON scrive seenBy. Solo l'ufficio lo fa.
  // (L'occhio in banco appare solo se l'ufficio tocca l'ordine)

  // Solo se stiamo modificando un ordine sbloccato
  if (status !== "sbloccato") return;
  if (cart?.meta?.wasModified === true) return;

  try {
    if (boundCartId !== _cartId || !canWrite()) return;
    await markCartAsModified(boundCartId, () => boundCartId === _cartId && canWrite());
    console.log("📝 Ordine marcato wasModified:", boundCartId);
  } catch (err) {
    console.error("Errore markOrderAsModified:", err);
  }
}

/**
 * 🎯 Carica un ordine esistente come carrello attivo del banco.
 * Usato dal pulsante "Sblocca e modifica".
 */
async function switchToCart(cartId) {
  return duringCartChange(() => switchToCartInternal(cartId));
}
async function switchToCartInternal(cartId) {
  // 🆕 Reset tasti aperti
  _openActionsLines.clear();

  // 1) Stacca il vecchio listener
  if (_unsubCart) {
    _unsubCart();
    _unsubCart = null;
  }

  // 2) Imposta il cartId corrente
  _cartId = cartId;
  setCurrentCartId(cartId);

  // 3) Carica il carrello da Firebase
  const cart = await loadCart(cartId);
  if (cart) setCart(cart);

  // 4) Riattacca il listener
  _unsubCart = listenCart(cartId, (updated) => {
    if (!updated) return;
    setCart(updated);
    renderCart();
  });

  // 5) Render
  renderCart();
  renderTotals();

  console.log("🔄 Caricato carrello esistente nel banco:", cartId);
}

/* ============================================
   CONTATORE ORDINI GIORNO (Blocco 3.3b)
   Conta gli ordini di oggi (tutti gli utenti).
   Si azzera automaticamente a mezzanotte.
   ============================================ */

   function startOrdersCounter() {
    if (_unsubAllCarts) _unsubAllCarts();
  
    _unsubAllCarts = listenAllCarts((carts) => {
      _allCarts = carts || [];
      updateOrdersCount();
    });
  
    scheduleMidnightRefresh();
  }
  
  function updateOrdersCount() {
    const visible = _allCarts.filter(isVisibleInDropdown);
    const el = document.getElementById("countOrdini");
    if (el) el.textContent = String(visible.length);
  }

  /**
   * 🆕 Blocco 8 — Regola visibilità tendina banco:
   * - Ordini di OGGI (createdAt >= mezzanotte) → sempre visibili
   * - Ordini vecchi → visibili SOLO se:
   *     · status === "modifica"   (✏️ in corso)
   *     · status === "bozza"      (🔵 in lavorazione)
   *     · status === "sbloccato"  (🔓 ripreso in mano)
   *     · status === "pronto"     (🟣 in attesa)
   *     · wasModified === true    (✏️ permanente)
   *   Quelli con ✅ (nuovo/in_arrivo/fatto) di giorni precedenti
   *   spariscono dalla tendina ma RESTANO in activeCarts (ufficio).
   */
  function isVisibleInDropdown(cart) {
    const meta = cart.meta || {};

    // Carrelli vuoti → non visibili
    const lineCount = Object.keys(cart.lines || {}).length;
    if (lineCount === 0) return false;

    // Ordini di OGGI → sempre visibili
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (getOrderTimestamp(meta) >= startOfToday.getTime()) return true;


    // Ordini VECCHI → solo se modifica o bozza
    const st = meta.status || "modifica";
    if (st === "modifica" || st === "bozza") return true;

    return false;
  }
  
  function scheduleMidnightRefresh() {
    if (_midnightTimer) clearTimeout(_midnightTimer);
  
    const now = new Date();
    const next = new Date();
    next.setHours(24, 0, 5, 0); // domani 00:00:05 (5 secondi di margine)
    const ms = next.getTime() - now.getTime();
  
    _midnightTimer = setTimeout(() => {
      updateOrdersCount();
      scheduleMidnightRefresh();
      console.log("🌙 Contatore ordini resettato (mezzanotte)");
    }, ms);
  }
  
/* ============================================
   TENDINA ORDINI (Blocco 3.3c)
   ============================================ */

function wireOrdersDropdown() {
  if (_ordersDropdownWired) return;

  const btnTabOrdini = document.getElementById("btnTabOrdini");
  const dropdown = document.getElementById("ordersDropdown");
  if (!btnTabOrdini || !dropdown) return;

  // Toggle apertura
  btnTabOrdini.addEventListener("click", (e) => {
    e.stopPropagation();
    if (dropdown.hasAttribute("hidden")) {
      openOrdersDropdown();
    } else {
      closeOrdersDropdown();
    }
  });

  // Chiudi cliccando fuori dalla CARD (l'overlay scuro)
  dropdown.addEventListener("click", (e) => {
    if (e.target === dropdown) closeOrdersDropdown();
  });

  // Chiudi su Esc
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeOrdersDropdown();
  });

  _ordersDropdownWired = true;
}

function openOrdersDropdown() {
  const dropdown = document.getElementById("ordersDropdown");
  if (!dropdown) return;
  renderOrdersDropdown();
  dropdown.removeAttribute("hidden");
}

function closeOrdersDropdown() {
  const dropdown = document.getElementById("ordersDropdown");
  if (dropdown) dropdown.setAttribute("hidden", "");
}
  
function renderOrdersDropdown() {
  const listEl = document.getElementById("ordersDropdownList");
  const countEl = document.getElementById("ordersDropdownCount");
  const toggleBtn = document.getElementById("ordersViewToggle");
  if (!listEl) return;

  // Cambia il testo del toggle in base alla modalità
  if (toggleBtn) {
    toggleBtn.textContent = _ordersFullView
      ? "📋 Tutti gli ordini"
      : "📋 Ordini di oggi";
    toggleBtn.classList.toggle("is-full-view", _ordersFullView);
  }

  // 🆕 Se in vista completa, inizializza il giorno se non c'è
  if (_ordersFullView && !_bancoActiveDay) {
    _bancoActiveDay = bancoDayKeyFromTs(Date.now());
  }

  let visibleCarts;

  if (_ordersFullView) {
    // 🆕 Vista completa: TUTTI gli ordini (senza filtri), filtrati per il giorno scelto
    visibleCarts = _allCarts.filter(c => Object.keys(c.lines || {}).length > 0);
    if (_bancoActiveDay) {
      visibleCarts = visibleCarts.filter(c => bancoDayKeyFromTs(getOrderTimestamp(c.meta)) === _bancoActiveDay);
    }
  } else {
    // Vista normale (solo oggi + vecchi aperti)
    visibleCarts = _allCarts.filter(isVisibleInDropdown);
  }

  // Ordina per data DESC
  visibleCarts.sort((a, b) => getOrderTimestamp(b.meta) - getOrderTimestamp(a.meta));

  // 🆕 Salva la lista attuale per far funzionare le frecce nell'anteprima
  _lastVisibleCarts = visibleCarts; 

  if (countEl) countEl.textContent = String(visibleCarts.length);

  let html = "";

  // 🆕 Se in vista completa, disegna la barra settimanale
  if (_ordersFullView) {
    html += renderBancoWeekBar();
  }

  if (visibleCarts.length === 0) {
    html += `<div class="orders-empty">Nessun ordine per questo giorno</div>`;
  } else {
    html += visibleCarts.map((cart) => renderDropdownItem(cart, false)).join("");
  }

  listEl.innerHTML = html;

  // 🆕 Listener per i bottoni dei giorni
  if (_ordersFullView) {
    listEl.querySelectorAll(".banco-week-btn").forEach(btn => {
      const dayKey = btn.dataset.day;
      let lastClick = 0;
      
      btn.addEventListener("click", (e) => {
        const now = Date.now();
        if (now - lastClick < 300) {
          e.preventDefault();
          e.stopPropagation();
          openBancoWeekPicker(btn, dayKey);
          lastClick = 0;
        } else {
          lastClick = now;
          setTimeout(() => {
            if (lastClick === now) {
              _bancoActiveDay = dayKey;
              renderOrdersDropdown();
            }
          }, 300);
        }
      });
    });
  }

  // Listener click item
  listEl.querySelectorAll(".orders-dropdown-item").forEach((el) => {
    el.addEventListener("click", () => {
      handleOrderFromDropdown(el.dataset.cartId, el.dataset.status);
    });
  });
}


/* 🆕 Genera l'HTML della barra settimanale */
function renderBancoWeekBar() {
  const monday = bancoGetMondayOfWeek(_bancoWeekOffset);
  const labels = ["Lun.", "Mar.", "Mer.", "Gio.", "Ven.", "Sab.", "D."];
  const todayKey = bancoDayKeyFromTs(Date.now());

  // Prendi tutti gli ordini per contare quanti ce ne sono per giorno
  const allCarts = _allCarts.filter(c => Object.keys(c.lines || {}).length > 0);

  const html = labels.map((label, i) => {
    const dayDate = new Date(monday);
    dayDate.setDate(monday.getDate() + i);
    const dayKey = bancoDayKeyFromTs(dayDate.getTime());

    const isToday = dayKey === todayKey;
    const isActive = _bancoActiveDay === dayKey;

    let dayLabel = label;
    if (_bancoWeekOffset === 1) dayLabel = `S. ${label}`;
    else if (_bancoWeekOffset > 1) dayLabel = `${_bancoWeekOffset}° ${label}`;

    const count = allCarts.filter(c => bancoDayKeyFromTs(getOrderTimestamp(c.meta)) === dayKey).length;
    const countHtml = count > 0 ? `<span class="banco-week-count">${count}</span>` : "";

    const classes = [
      "banco-week-btn",
      isToday ? "is-today" : "",
      isActive ? "is-active" : ""
    ].filter(Boolean).join(" ");

    return `<button class="${classes}" data-day="${dayKey}">${dayLabel}${countHtml}</button>`;
  }).join("");

  return `<div class="banco-week-bar">${html}</div>`;
}

/* 🆕 Helper per le date */
function bancoDayKeyFromTs(ts) {
  if (!ts) return null;
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const g = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${g}`;
}

function bancoGetMondayOfWeek(offsetWeeks) {
  const now = new Date();
  const dow = now.getDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMon - (offsetWeeks * 7));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function bancoDayLabelShort(dayKey) {
  const d = new Date(dayKey + "T00:00:00");
  const names = ["Dom.", "Lun.", "Mar.", "Mer.", "Gio.", "Ven.", "Sab."];
  return names[d.getDay()];
}

/* 🆕 Apre la tendina settimane scorse nel banco */
let _bancoPickerEl = null;
function openBancoWeekPicker(btn, dayKey) {
  closeBancoWeekPicker();

  const baseDate = new Date(dayKey + "T00:00:00");
  const items = [];

  for (let w = 0; w <= 4; w++) { // 🆕 Allineato all'Ufficio (4 settimane)
    const d = new Date(baseDate);
    d.setDate(d.getDate() - (w * 7));
    const key = bancoDayKeyFromTs(d.getTime());
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    
    let weekLabel = "";
    if (w === 0) weekLabel = "Questa sett. · ";
    else if (w === 1) weekLabel = "S. ";
    else weekLabel = `${w}° `;

    items.push({
      key,
      label: `${weekLabel}${bancoDayLabelShort(key)} · ${dd}/${mm}`,
      weekOffset: w
    });
  }

  const picker = document.createElement("div");
  picker.className = "banco-week-picker";
  picker.innerHTML = items.map(it => `
    <div class="banco-week-picker-item" data-day="${it.key}" data-offset="${it.weekOffset}">${it.label}</div>
  `).join("");

  document.body.appendChild(picker);
  _bancoPickerEl = picker;

  const r = btn.getBoundingClientRect();
  picker.style.left = (r.left + r.width / 2) + "px";
  picker.style.top = (r.bottom + 6) + "px";

  picker.querySelectorAll(".banco-week-picker-item").forEach(item => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      
      // 🆕 Lettura sicura dei dati
      const chosenDay = item.getAttribute("data-day");
      const chosenOffset = parseInt(item.getAttribute("data-offset"), 10);
      
      _bancoActiveDay = chosenDay;
      _bancoWeekOffset = chosenOffset;

      // 🆕 Chiudi la tendina
      closeBancoWeekPicker();

      // 🆕 Aspetta un attimo prima di ridisegnare per evitare bug visivi
      setTimeout(() => {
        renderOrdersDropdown();
      }, 50);
    });
  });

  setTimeout(() => {
    document.addEventListener("click", _closeBancoPickerOutside);
  }, 10);
}

function closeBancoWeekPicker() {
  if (_bancoPickerEl) {
    _bancoPickerEl.remove();
    _bancoPickerEl = null;
  }
  document.removeEventListener("click", _closeBancoPickerOutside);
}

function _closeBancoPickerOutside(e) {
  if (_bancoPickerEl && !_bancoPickerEl.contains(e.target)) {
    closeBancoWeekPicker();
  }
}

/**
 * Rende una singola voce della tendina.
 * @param {object} cart — il carrello
 * @param {boolean} showDate — se true mostra la data al posto dell'ora
 */
function renderDropdownItem(cart, showDate) {
  const status = cart.meta?.status || "modifica";
  const icon = getStatusIcon(status);
  const clientName = cart.meta?.clientName || "Cliente 1";
  const time = formatTimeHHMM(getOrderTimestamp(cart.meta));
  const total = formatEuro(cart.meta?.totals?.grandTotal || 0);
  const lineCount = Object.keys(cart.lines || {}).length;

  // 🆕 Occhio se qualcuno ha visto l'ordine
  const seenBy = cart.meta?.seenBy || {};
  const hasEye = Object.keys(seenBy).length > 0;
  const eyeHtml = hasEye ? ` <span class="orders-eye" title="Visto">👁️</span>` : "";

  let displayName;
  if (cart.meta?.invoiceNumber) {
    const cp = (cart.meta?.clientName && cart.meta.clientName !== "Cliente 1")
      ? " · " + cart.meta.clientName
      : "";
    displayName = `Fattura ${cart.meta.invoiceNumber}${cp}`;
  } else if (cart.meta?.orderNumber && cart.meta?.orderCode) {
    displayName = `Ordine #${cart.meta.orderNumber} - ${cart.meta.orderCode}`;
  } else {
    displayName = clientName;
  }

  // 🆕 Anteprima articoli (max 2, poi +N)
  const linesArr = Object.values(cart.lines || {});
  let itemsDesc = "";
  if (linesArr.length > 0) {
    const first = linesArr.slice(0, 2).map(l => l.description || "").join(", ");
    const rest = linesArr.length > 2 ? `, +${linesArr.length - 2}` : "";
    itemsDesc = first + rest;
  }

  return `
    <div class="orders-dropdown-item"
         data-cart-id="${cart.id}"
         data-status="${status}">
      <span class="orders-dropdown-icon">${icon}</span>
      <div class="orders-dropdown-info">
        <div class="orders-dropdown-client">${escapeHtml(displayName)}${eyeHtml}</div>
        ${itemsDesc ? `<div class="orders-dropdown-items">${escapeHtml(itemsDesc)}</div>` : ""}
        <div class="orders-dropdown-meta">${time} · ${lineCount} art.</div>
      </div>
      <div class="orders-dropdown-total">${total}</div>
    </div>
  `;
}

/**
 * Raggruppa i carrelli per giorno (es. "Oggi", "Ieri", "07/10/2026").
 * Ritorna un oggetto { "Oggi": [...], "Ieri": [...], ... }
 */
function groupCartsByDay(carts) {
  const groups = {};
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = today - 24 * 60 * 60 * 1000;

  for (const c of carts) {
    const ts = getOrderTimestamp(c.meta);
    const d = new Date(ts);
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

    let label;
    if (dayStart === today) label = "Oggi";
    else if (dayStart === yesterday) label = "Ieri";
    else {
      const dd = String(d.getDate()).padStart(2, "0");
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const yy = d.getFullYear();
      label = `${dd}/${mm}/${yy}`;
    }

    if (!groups[label]) groups[label] = [];
    groups[label].push(c);
  }

  return groups;
}

function getStatusIcon(status) {
  if (status === "modifica") return "✏️";
  if (status === "bozza") return "🔵";
  if (status === "nuovo" || status === "in_arrivo" || status === "fatto") return "✅";
  if (status === "pronto") return "🟣";
  if (status === "sbloccato") return "🔓";
  return "⚪";
}

function getClientIcon(status, wasModified) {
  if (status === "modifica") return "✏️";
  if (status === "bozza") return "🔵";
  if (wasModified === true) return "✏️";
  return "";
}

function formatTimeHHMM(ms) {
  const d = new Date(safeTs(ms));
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function handleOrderFromDropdown(cartId, status) {
  closeOrdersDropdown();

  // Se è il TUO carrello in modifica corrente
  if (cartId === _cartId && status === "modifica") {
    showToast("Stai già lavorando su questo ordine", "info");
    return;
  }

  // Apri anteprima ordine dentro il banco
  openOrderPreview(cartId);
}

function openOrderPreview(cartId) {
  const cart = _allCarts.find((c) => c.id === cartId);
  if (!cart) {
    showToast("Ordine non trovato", "error");
    return;
  }

  const meta = cart.meta || {};
  const lines = Object.entries(cart.lines || {}).map(([id, l]) => ({ id, ...l }));
  const status = meta.status || "modifica";

  // Banner info per stato
  const bannerInfo = {
    modifica:   { text: "✏️ In modifica" },
    bozza:      { text: "🔵 In lavorazione" },
    nuovo:      { text: "🟡 Nuovo" },
    in_arrivo:  { text: "🔴 In arrivo" },
    fatto:      { text: "✅ Ordine inviato alla cassa" },
    pronto:     { text: "🟣 Pronto" },
    sbloccato:  { text: "🟢 Sbloccato" },
  }[status] || { text: status.toUpperCase() };

  // Logica per il badge di stato (solo pallino)
  let badgeText = "🟡";
  let badgeClass = "status-nuovi";
  if (status === "fatto") { badgeText = "🟢"; badgeClass = "status-fatto"; }
  else if (status === "pronto") { badgeText = "🟣"; badgeClass = "status-pronto"; }

  // Logica per il tasto Dinamico
  const isFatto = (status === "fatto");
  const btnStatusText = isFatto ? "🟡 Riapri" : "🟢 Fatto";
  const btnStatusClass = isFatto ? "is-fatto" : "is-nuovo";

  // Logica Frecce Navigazione
  const currentIndex = _lastVisibleCarts.findIndex(c => c.id === cartId);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < _lastVisibleCarts.length - 1;

  const linesHtml = lines.length === 0
    ? `<div class="banco-order-line-empty">Nessun articolo</div>`
    : lines.map((l, i) => {
        const qty = Number(l.qty) || 0;
        const price = Number(l.unitPrice ?? l.basePrice) || 0;
        const total = Number(l.lineTotal) || 0;
        const isEsaurito = l.esauritoFornitore;
        const esauritoLabel = isEsaurito ? `<div style="color:${l.esauritoFornitore.colore}; font-size:10px; font-weight:bold; margin-top:2px;">📦 ESAURITO · ${escapeHtml(l.esauritoFornitore.nome)}</div>` : "";
        const borderStyle = isEsaurito ? `border-left: 3px solid ${l.esauritoFornitore.colore};` : "";

        return `
          <div class="banco-order-line" data-line-id="${l.id}" style="${borderStyle}">
            <span class="idx">${i + 1}.</span>
            <div class="desc">
              <div class="name">${escapeHtml(l.description || "")}</div>
              <div class="code">${escapeHtml(l.code || "")}</div>
              ${esauritoLabel}
            </div>
            <span class="qty">${formatQty(qty)} ${escapeHtml((l.unit || "PZ").toLowerCase())}</span>
            <span class="price">${formatEuro(price)}</span>
            <span class="total">${formatEuro(total)}</span>
            <button class="bo-btn-esaurito" data-line-id="${l.id}" type="button" title="Segna come esaurito">🛒</button>
          </div>
        `;
      }).join("");

  const total = Number(meta.totals?.grandTotal) || 0;
  const eyeHtml = renderEyeBanner(meta.seenBy);

  const overlay = document.createElement("div");
  overlay.className = "fapp-modal-overlay";
  overlay.innerHTML = `
    <div class="fapp-modal-box banco-order-view">
            <div class="banco-order-banner" data-status="${status}" style="display:flex; justify-content:space-between; align-items:center; padding: 10px 15px;">
        <div style="display:flex; align-items:center; gap: 8px;">
          <span>${bannerInfo.text}</span>
          <span class="bo-badge-status ${badgeClass}" style="font-size: 16px; padding: 0; background: transparent;" title="Stato Ufficio">${badgeText}</span>
          ${eyeHtml}
        </div>
        <div class="bo-creator" style="font-size: 14px; font-weight: 800;">${escapeHtml(meta.createdByName || '---')}</div>
      </div>

      <div class="banco-order-client" style="padding: 15px 15px 0 15px;">${escapeHtml(
        meta.invoiceNumber
          ? `Fattura ${meta.invoiceNumber}${meta.clientName && meta.clientName !== "Cliente 1" ? " · " + meta.clientName : ""}`
          : (meta.orderNumber && meta.orderCode)
            ? `Ordine #${meta.orderNumber} - ${meta.orderCode}`
            : (meta.clientName || "Cliente 1")
      )}</div>

            <div class="banco-order-lines" style="flex:1; overflow-y:auto; padding: 5px 15px;">
        ${linesHtml}
      </div>

      <div class="banco-order-totalbox" style="padding: 0 15px 15px 15px;">
        <span>TOTALE</span>
        <strong>${formatEuro(total)}</strong>
      </div>

      <div class="banco-order-actions">
        <div class="banco-order-actions-row" style="margin-bottom: 8px;">
          <button class="bo-action-btn bo-btn-half" id="boBtnSblocca" type="button">🔓 Sblocca e modifica</button>
          <button class="bo-action-btn bo-btn-half" id="boBtnOrdini" type="button">📋 Ordini</button>
        </div>
        <div class="banco-order-actions-row">
          <button class="bo-action-btn bo-btn-nav" id="boBtnPrev" type="button" ${hasPrev ? "" : "disabled style='opacity:0.3'"}>⬅️</button>
          <button class="bo-action-btn bo-btn-nav" id="boBtnNext" type="button" ${hasNext ? "" : "disabled style='opacity:0.3'"}>➡️</button>
          <button class="bo-action-btn bo-btn-stampa" id="boBtnStampa" type="button">🖨</button>
          <button class="bo-action-btn bo-btn-status ${btnStatusClass}" id="boBtnStatus" type="button">${btnStatusText}</button>
          <button class="bo-action-btn bo-btn-status is-pronto" id="boBtnPronto" type="button">🟣</button>
          <button class="bo-action-btn bo-btn-trash" id="boBtnTrash" type="button">🗑</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", function esc(e) {
    if (e.key === "Escape") { close(); document.removeEventListener("keydown", esc); }
  });

  // Listener per il tasto CARRELLO (Esaurito)
  overlay.querySelectorAll(".bo-btn-esaurito").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const lineId = btn.dataset.lineId;
      const line = lines.find(x => x.id === lineId);
      if (!line) return;

      openFornitoriTendina(btn, (fornitore) => {
        openEsauritoPopup({
          description: line.description,
          fornitore,
          initialQty: line.esauritoQty ?? 0,
          initialNote: line.esauritoNote || "",
          onConfirm: async (qty, note) => {
            try {
              await updateLine(cartId, lineId, { esauritoFornitore: fornitore, esauritoQty: qty, esauritoNote: note });
              showToast(`📦 Esaurito · ${fornitore.nome}`, "success");
              close(); setTimeout(() => openOrderPreview(cartId), 150);
            } catch (err) { console.error("Errore salvataggio esaurito:", err); }
          }
        });
      });
    });
  });

  // Frecce di Navigazione
  overlay.querySelector("#boBtnPrev").addEventListener("click", () => {
    if (hasPrev) { close(); openOrderPreview(_lastVisibleCarts[currentIndex - 1].id); }
  });
  overlay.querySelector("#boBtnNext").addEventListener("click", () => {
    if (hasNext) { close(); openOrderPreview(_lastVisibleCarts[currentIndex + 1].id); }
  });

  // Tasto Ordini
  overlay.querySelector("#boBtnOrdini").addEventListener("click", () => { close(); setTimeout(() => openOrdersDropdown(), 10); });

  // Tasto Stampa
  overlay.querySelector("#boBtnStampa").addEventListener("click", async () => {
    if (meta.invoiceNumber) {
      let client = null;
      if (meta.clientId) { try { client = await getClientByKey(meta.clientId); } catch (e) {} }
      printDDT({ cart: { meta, lines: cart.lines || {} }, invoiceNumber: meta.invoiceNumber, client });
    } else {
      const { printOrders } = await import("../components/print-orders-modal.js");
      printOrders([{ id: cartId, orderNumber: meta.orderNumber, orderCode: meta.orderCode, clientName: meta.clientName, createdByName: meta.createdByName, createdAt: meta.createdAt, wasModified: meta.wasModified, note: meta.note, lines: cart.lines || {}, grandTotal: Number(meta.totals?.grandTotal) || 0 }]);
    }
  });

    // Tasto Dinamico (Fatto / Riapri)
    overlay.querySelector("#boBtnStatus").addEventListener("click", async () => {
      // 🆕 Controllo se l'ordine è ancora in modifica
      if (status === "modifica") {
        alert("⚠️ Prima invia l'ordine all'ufficio premendo UFF. o CONFERMA!");
        return;
      }

    const newStatus = isFatto ? "sbloccato" : "fatto";
    
    // Popup di conferma
      const confirmMsg = isFatto ? "Riaprire questo ordine? Tornerà nei NUOVI." : "Segnare questo ordine come FATTO?";
      if (!confirm(confirmMsg)) return;
  
      try {
        await updateStatus(cartId, newStatus);
      // Aggiorna la vista locale e ricarica la modale
      close();
      setTimeout(() => openOrderPreview(cartId), 150); 
    } catch (err) { console.error(err); showToast("Errore cambio stato", "error"); }
  });

  // Tasto Pronto (Viola)
  overlay.querySelector("#boBtnPronto").addEventListener("click", async () => {
    // 🆕 Controllo se l'ordine è ancora in modifica
    if (status === "modifica") {
      alert("⚠️ Prima invia l'ordine all'ufficio premendo UFF. o CONFERMA!");
      return;
    }

    // Popup di conferma
    if (!confirm("Segnare questo ordine come PRONTO?")) return;

    try {
      await updateStatus(cartId, "pronto");
      close();
      setTimeout(() => openOrderPreview(cartId), 150);
    } catch (err) { console.error(err); showToast("Errore cambio stato", "error"); }
  });

  // Tasto Trash (Elimina)
  overlay.querySelector("#boBtnTrash").addEventListener("click", async () => {
    if (status !== "modifica") { showToast(`🗑 Non cestinabile: ordine in stato "${status}"`, "info"); return; }
    if (!confirm("Spostare questo ordine nel cestino?")) return;
    try { await trashCart(cartId, "banco", _user); close(); } catch (e) { console.error(e); }
  });

  // Tasto Sblocca (Originale)
  overlay.querySelector("#boBtnSblocca").addEventListener("click", async () => {
    if (!confirm("Sbloccare l'ordine per modificarlo?")) return;
    try {
      await updateStatus(cartId, "sbloccato");
      await updateLineLock(cartId, false);
      close();
      await switchToCart(cartId);
      showToast("🔓 Ordine caricato nel banco", "success");
    } catch (err) { console.error("Errore sblocco:", err); }
  });
}
/* ============================================
   SYNC TOTALI (Blocco 3.2b)
   Aggiorna lineCount e totals su Firebase ogni
   volta che il carrello cambia. Debounced per
   evitare loop.
   ============================================ */

   let _totalsSyncTimer = null;
let _lastSyncedKey = null;

function scheduleTotalsSync() {
  if (_totalsSyncTimer) clearTimeout(_totalsSyncTimer);
  _totalsSyncTimer = setTimeout(async () => {
    if (!_cartId) return;
    const lines = getLines();
    const totals = computeTotals(lines);

    // 🛡️ GUARDIA ANTI-LOOP: se identico all'ultimo sync, non scrivere
    const key = `${_cartId}|${totals.lineCount}|${totals.subtotal}|${totals.discount}|${totals.grandTotal}`;
    if (key === _lastSyncedKey) return;
    _lastSyncedKey = key;

    try {
      await updateTotals(_cartId, totals);
      console.log(`🔄 Sync totali: ${totals.lineCount} righe, €${totals.grandTotal}`);
    } catch (e) {
      console.error("Errore sync totali:", e);
      _lastSyncedKey = null; // in caso di errore, permetti retry
    }
  }, 400);
}
/* ============================================
   CESTINO (Blocco 8) — Tab 🗑 in banco
   ============================================ */

   let _unsubTrash = null;
   let _trashCarts = [];
   
   function startTrashListener() {
     if (_unsubTrash) _unsubTrash();
     _unsubTrash = listenTrashCarts((carts) => {
       _trashCarts = carts || [];
       updateTrashCount();
       // Se la modale cestino è aperta, aggiorna la lista
       const dd = document.getElementById("trashDropdown");
       if (dd) renderTrashDropdown();
     });
   }
   
   function updateTrashCount() {
     const el = document.getElementById("countCestino");
     if (el) el.textContent = String(_trashCarts.length);
   }
   
   function wireTrashTab() {
     const tab = document.querySelector('.banco-tab[data-tab="cestino"]');
     if (!tab || tab._hasTrashListener) return;
     tab._hasTrashListener = true;
     tab.addEventListener("click", openTrashOverlay);
   }
   
   function openTrashOverlay() {
     const existing = document.getElementById("trashDropdown");
     if (existing) existing.remove();
   
     const overlay = document.createElement("div");
     overlay.id = "trashDropdown";
     overlay.className = "fapp-modal-overlay";
     overlay.innerHTML = `
       <div class="fapp-modal-box banco-order-view">
         <div class="banco-order-banner" style="background:#7f1d1d;color:#fff;">
           <span>🗑 CESTINO <span id="trashOverlayCount">${_trashCarts.length}</span></span>
         </div>
         <div class="banco-order-lines" id="trashListArea"></div>
         <div class="banco-order-actions">
           <div class="banco-order-actions-row">
             <button class="btn btn-outline" id="trashBtnClose" type="button">Chiudi</button>
           </div>
         </div>
       </div>
     `;
     document.body.appendChild(overlay);
   
     overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
     document.addEventListener("keydown", function esc(e) {
       if (e.key === "Escape") { overlay.remove(); document.removeEventListener("keydown", esc); }
     });
     overlay.querySelector("#trashBtnClose").addEventListener("click", () => overlay.remove());
   
     renderTrashDropdown();
   }
   
   function renderTrashDropdown() {
     const area = document.getElementById("trashListArea");
     const cnt = document.getElementById("trashOverlayCount");
     if (cnt) cnt.textContent = String(_trashCarts.length);
     if (!area) return;
   
     if (_trashCarts.length === 0) {
       area.innerHTML = `<div class="banco-order-line-empty">Cestino vuoto</div>`;
       return;
     }
   
     area.innerHTML = _trashCarts.map((c) => {
       const meta = c.meta || {};
       const lines = Object.entries(c.lines || {});
       let name;
       if (meta.invoiceNumber) {
         const cp = (meta.clientName && meta.clientName !== "Cliente 1") ? ` · ${meta.clientName}` : "";
         name = `Fattura ${meta.invoiceNumber}${cp}`;
       } else if (meta.orderNumber && meta.orderCode) {
         name = `Ordine #${meta.orderNumber} - ${meta.orderCode}`;
       } else {
         name = meta.clientName || "Cliente 1";
       }
   
       const time = formatTimeHHMM(c.trashedAt);
       const total = formatEuro(meta.totals?.grandTotal || 0);
       const src = c.source === "ufficio" ? "🏢" : "🏭";
       const who = c.trashedBy?.name || "—";
   
       return `
         <div class="banco-order-line" data-trash-id="${c.id}" style="flex-wrap:wrap;align-items:center;">
           <div class="desc" style="flex:1;min-width:160px;">
             <div class="name">${escapeHtml(name)}</div>
             <div class="code">${src} ${escapeHtml(who)} · ${time} · ${lines.length} art.</div>
           </div>
           <span class="total" style="min-width:80px;text-align:right;">${total}</span>
           <button class="btn btn-success" data-trash-action="restore" data-trash-id="${c.id}" style="margin-left:8px;">♻️ Ripristina</button>
           <button class="btn btn-danger" data-trash-action="delete" data-trash-id="${c.id}" style="margin-left:4px;">❌ Elimina</button>
         </div>
       `;
     }).join("");
   
     area.querySelectorAll("[data-trash-action]").forEach((btn) => {
       btn.addEventListener("click", async (e) => {
         e.stopPropagation();
         const cartId = btn.dataset.trashId;
         const action = btn.dataset.trashAction;
         if (action === "restore") {
           if (!confirm("Ripristinare questo ordine? Tornerà in stato 'modifica'.")) return;
           try {
             await restoreCart(cartId);
             showToast("♻️ Ordine ripristinato", "success");
           } catch (err) {
             console.error("Errore ripristino:", err);
             showToast("Errore ripristino", "error");
           }
         } else if (action === "delete") {
           if (!confirm("Eliminare DEFINITIVAMENTE questo ordine? Irreversibile!")) return;
           try {
             await deleteCartPermanently(cartId);
             showToast("❌ Eliminato definitivamente", "success");
           } catch (err) {
             console.error("Errore eliminazione:", err);
             showToast("Errore eliminazione", "error");
           }
         }
       });
     });
   }

      /* 🆕 Apre modale fornitori (USAG ecc) */
      function wireFornitoriButton() {
        const btn = document.getElementById("btnFornitori");
        if (!btn || btn._hasFornitoriListener) return;
        btn._hasFornitoriListener = true;
        btn.addEventListener("click", () => {
          openFornitoriModal();
        });
        console.log("✅ Pulsante FORNITORI collegato");
      }
   
/* ============================================
   🆕 Tab "+ NUOVO" — crea un nuovo carrello
   ============================================ */

   function wireNewCartTab() {
    const tab = document.querySelector('.banco-tab[data-tab="nuovo"]');
    if (!tab || tab._hasNewCartListener) return;
    tab._hasNewCartListener = true;
    tab.addEventListener("click", startNewCart);
  }
  
  async function startNewCart() {
    const lines = getLines();
  
    // Carrello vuoto → nulla da mettere in sospeso
    if (lines.length === 0) {
      showToast("Carrello già vuoto", "info");
      return;
    }
  
    // Chiedi conferma
    if (!confirm("Iniziare un nuovo ordine?\nQuello attuale resta salvato negli ORDINI (non viene perso).")) {
      return;
    }
  
    try {
      // Il carrello attuale è già salvato in Firebase (status "modifica").
      // Basta staccarsi da esso e creare un nuovo carrello vuoto.
      await switchToNewCart();
      showToast("🆕 Nuovo ordine avviato", "success");
    } catch (e) {
      console.error("Errore nuovo ordine:", e);
      showToast("Errore apertura nuovo ordine", "error");
    }
  }

   /**
 * Gestisce il cambio di H o L (solo MQ) → ricalcola qty = H × L
 */
async function onHlChange(lineId, lineEl) {
  const inputs = lineEl.querySelectorAll(".clv2-hxl-input");
  if (inputs.length < 2) return;

  const h = parseFloat(inputs[0].value) || 0;
  const l = parseFloat(inputs[1].value) || 0;
  const qty = h * l;
  if (qty <= 0) return;

  const line = getLines().find(x => x.id === lineId);
  if (!line) return;

  const updated = computeLine({ ...line, qty: qty });
  await updateLine(_cartId, lineId, {
    qty: updated.qty,
    h: h,
    l: l,
    lineTotal: updated.lineTotal,
    discountAmount: updated.discountAmount
  });

  showToast(`H ${h} × L ${l} = ${qty} MQ`, "success");
}
/* ============================================
   🆕 PREZZO/TOTALE con sconto a 3 righe (stile vecchia app)
   ============================================ */

/**
 * Genera l'HTML del prezzo unitario.
 * Se c'è sconto → 3 numeri: pieno barrato, nuovo giallo, sconto rosso
 * Altrimenti → 1 numero giallo
 */
function renderPriceInline(line, isMeasured, priceDot) {
  const unitPrice = Number(line.unitPrice ?? line.basePrice) || 0;
  const discPct = Number(line.discountPct) || 0;
  const hasDisc = discPct > 0;
  const isReturn = line.isReturn || false;
  const sign = isReturn ? "-" : "";
  const redClass = isReturn ? "is-return" : "";

  if (!hasDisc) {
    return `<span class="cart-line-price-new ${redClass}">${sign}${formatEuro(unitPrice)}${priceDot || ""}</span>`;
  }

  const unitPriceNew = unitPrice * (1 - discPct / 100);
  const unitDiscAmount = unitPrice - unitPriceNew;

  return `
    <span class="cart-line-price-old ${redClass}">${sign}${formatEuro(unitPrice)}</span>
    <span class="cart-line-price-new ${redClass}">${sign}${formatEuro(unitPriceNew)}</span>
    <span class="cart-line-price-disc ${redClass}">${sign}-${formatEuro(unitDiscAmount)}</span>
  `;
}

/**
 * Genera l'HTML del totale riga.
 * Se c'è sconto → 3 numeri: pieno barrato, nuovo giallo, sconto rosso
 * Altrimenti → 1 numero giallo
 */
function renderTotalInline(line) {
  const qty = Number(line.qty) || 0;
  const unitPrice = Number(line.unitPrice ?? line.basePrice) || 0;
  const discPct = Number(line.discountPct) || 0;
  const hasDisc = discPct > 0;
  const isReturn = line.isReturn || false;
  const sign = isReturn ? "-" : "";
  const redClass = isReturn ? "is-return" : "";

  const subtotal = qty * unitPrice;
  const lineTotal = Math.abs(Number(line.lineTotal) || 0);
  const discAmount = subtotal - lineTotal;

  if (!hasDisc || Math.abs(discAmount) < 0.005) {
    return `<span class="cart-line-total-new ${redClass}">${sign}${formatEuro(lineTotal)}</span>`;
  }

  return `
    <span class="cart-line-total-old ${redClass}">${sign}${formatEuro(subtotal)}</span>
    <span class="cart-line-total-new ${redClass}">${sign}${formatEuro(lineTotal)}</span>
    <span class="cart-line-total-disc ${redClass}">${sign}-${formatEuro(discAmount)}</span>
  `;
}
/**
 * Hash stabile di un lineId → numero 0-9.
 * Usato per assegnare un colore fisso a ogni riga del carrello.
 */
function hashLineId(id) {
  let h = 0;
  const s = String(id || "");
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}
/* ============================================
   🆕 PULIZIA CARRELLI VUOTI IN "MODIFICA"
   Cancella da Firebase i carrelli vuoti dell'utente corrente
   (tranne quello attivo). Evita accumulo di "Cliente 1 · 0 art."
   ============================================ */
   async function cleanupEmptyModificaCarts() {
    try {
      if (!_user || !_cartId) return;
      const snap = await import("../../core/firebase-init.js").then(m =>
        m.get(m.ref(m.db, "activeCarts"))
      );
      if (!snap.exists()) return;
  
      const val = snap.val() || {};
      const toDelete = [];
  
      for (const [id, cart] of Object.entries(val)) {
        if (id === _cartId) continue; // salta il carrello attivo
        const meta = cart.meta || {};
        const owner = id.split("_")[0].replace(/^C/, "");
        if (owner !== _user.id) continue;           // non toccare quelli di altri
        if ((meta.status || "modifica") !== "modifica") continue; // solo "modifica"
        const lines = cart.lines || {};
        if (Object.keys(lines).length > 0) continue; // solo vuoti
  
        toDelete.push(id);
      }
  
      if (toDelete.length === 0) return;
  
      const { db, ref, remove } = await import("../../core/firebase-init.js");
      for (const id of toDelete) {
        await remove(ref(db, `activeCarts/${id}`));
      }
      console.log(`🧹 Puliti ${toDelete.length} carrelli vuoti`);
    } catch (err) {
      console.error("Errore cleanupEmptyModificaCarts:", err);
    }
  }
/* ============================================
   🆕 VISTA COMPLETA (toggle dentro la modale)
   ============================================ */
   function wireOrdersViewToggle() {
    const btn = document.getElementById("ordersViewToggle");
    if (!btn || btn._hasToggleListener) return;
    btn._hasToggleListener = true;
  
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      _ordersFullView = !_ordersFullView;
      
      // 🆕 Quando passi a "Tutti gli ordini", seleziona OGGI e settimana corrente
      if (_ordersFullView) {
        _bancoWeekOffset = 0;
        _bancoActiveDay = bancoDayKeyFromTs(Date.now());
      }
      
      renderOrdersDropdown();
    });
  }

function updateOrdersTabStyle() {
  const tab = document.getElementById("btnTabOrdini");
  if (!tab) return;
  if (_ordersFullView) {
    tab.classList.add("is-full-view");
  } else {
    tab.classList.remove("is-full-view");
  }
}

/* ============================================
   🆕 STEP 4B — Aggiunge esaurito da CATALOGO
   NON tocca il carrello. Va nel nodo esauriti/.
   ============================================ */

   export async function addOrUpdateEsaurito(articleKey, fornitore, qty, note) {
    if (!_user) return false;
  
    const article = getArticleFromCache(articleKey);
    if (!article) return false;
  
    const { addEsaurito } = await import("../../data/esauriti-repository.js");
    await addEsaurito({
      fornitore,
      articolo: article,
      qty,
      note,
      user: _user
    });
    return true;
  }

   /* ============================================
   🆕 STEP 2B — POPUP CONFERMA ESAURITO
   Qty (default 0) + Nota, entrambi opzionali.
   Salva i dati direttamente sulla riga del carrello.
   ============================================ */

/* ============================================
   🆕 STEP 3A — Tasto 📦 ESAUR. apre modale
   ============================================ */

   function wireEsauritiButton() {
    const btn = document.getElementById("btnEsauriti");
    if (!btn || btn._hasEsauritiListener) return;
    btn._hasEsauritiListener = true;
    btn.addEventListener("click", () => {
      openEsauritiModal({
        onAddEsaurito: addOrUpdateEsaurito,
        onArchivia: rimuoviEsauritiPerFornitore
      });
    });
    console.log("✅ Pulsante ESAUR. collegato");
  }

/* ============================================
   🆕 STEP 4A.1 — Rimuove gli esauriti di un fornitore.
   - Da carrello → scollega la riga + salva in archivio
   - Da catalogo → rimuove dal nodo esauriti/ + salva in archivio
   ============================================ */

   async function rimuoviEsauritiPerFornitore(fornitore, articoli, note) {
    if (!_user) return;
  
    const { archiviaEsauriti } = await import("../../data/esauriti-archivio-repository.js");
    const { removeEsauritiByFornitore } = await import("../../data/esauriti-repository.js");
  
    // Prepara articoli completi per l'archivio
    const lines = getLines();
    const articoliCompleti = articoli.map(it => {
      let supplierCode = it.supplierCode || "";
      // Se è da carrello, arricchisci con supplierCode dalla cache
      if (it.source === "carrello" && it.cartId && it.lineId) {
        const line = lines.find(l => l.id === it.lineId);
        if (line && line.articleId) {
          const articleData = getArticleFromCache(line.articleId);
          if (articleData && articleData.supplierCode) {
            supplierCode = articleData.supplierCode;
          }
        }
      }
      return {
        code: it.code,
        supplierCode,
        description: it.description,
        note: it.note || "",
        qty: it.qty,
        unit: it.unit,
        price: it.price
      };
    });
  
    // 1) Salva su archivio
    await archiviaEsauriti({
      fornitore,
      articoli: articoliCompleti,
      note,
      user: _user
    });
  
    // 2) Scollega dal carrello (solo gli item di origine "carrello")
    if (_cartId) {
      for (const line of lines) {
        if (line.esauritoFornitore && line.esauritoFornitore.id === fornitore.id) {
          await updateLine(_cartId, line.id, {
            esauritoFornitore: null,
            esauritoQty: null,
            esauritoNote: null
          });
        }
      }
    }
  
    // 3) Rimuove dal nodo esauriti/ (solo quelli di origine "catalogo")
    await removeEsauritiByFornitore(fornitore.id);
  
    console.log(`📦 Archiviati ${articoli.length} articoli per ${fornitore.nome}`);
  }

  function safeTs(ts) {
    if (typeof ts === "number" && !isNaN(ts)) return ts;
    return Date.now();
  }

  export function showLoader(msg = "Caricamento...") {
    const loader = document.getElementById("appLoader");
    const text = document.getElementById("appLoaderText");
    if (loader && text) {
      text.textContent = msg;
      loader.removeAttribute("hidden");
    }
  }
  
  export function hideLoader() {
    const loader = document.getElementById("appLoader");
    if (loader) loader.setAttribute("hidden", "");
  }