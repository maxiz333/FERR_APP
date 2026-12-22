/* ============================================
   CASSA-CONTROLLER.JS
   Logica della Cassa (scontrino) - Blocco 3B
   ============================================ */

   import { renderOrders, isEditMode, setEditMode, getCurrentDetailId, closeDetail, updateDetailPriceDot } from "../views/cassa-view.js";
   import { listenAllCarts, updateStatus, updateLine, getOrderTimestamp } from "../../data/cart-repository.js";
   import { openKeypad } from "../components/keypad.js";
   import { computeLine, computeTotals } from "../../domain/cart-service.js";
   import { db, ref, onValue } from "../../core/firebase-init.js";
   
   let _user = null;
   let _orders = [];
   let _searchQuery = "";
   let _unsubListener = null;
   
   /* ============================================
      INIT
      ============================================ */
   
   export async function initCassaController(user) {
     _user = user;
   
     const userEl = document.getElementById("casUser");
     if (userEl) userEl.textContent = _user.name;
   
     // Wire ricerca
     const searchInput = document.getElementById("casSearch");
     if (searchInput) {
       let debounce = null;
       searchInput.addEventListener("input", () => {
         clearTimeout(debounce);
         debounce = setTimeout(() => {
           _searchQuery = searchInput.value.trim().toLowerCase();
           refresh();
         }, 150);
       });
     }
   
     // Ascolta Firebase
     if (_unsubListener) _unsubListener();
     _unsubListener = listenAllCarts((carts) => {
       // Cassa vede SOLO ordini da battere:
       // - stato "nuovo" o "in_arrivo"
       // - NON bloccati, NON fatti
       _orders = carts
         .map((c) => {
           const meta = c.meta || {};
           return {
             id: c.id,
             status: meta.status || "modifica",
             clientName: meta.clientName || "Cliente 1",
             createdByName: meta.createdByName || "—",
             createdAt: getOrderTimestamp(meta),
             orderNumber: meta.orderNumber || null,
             orderCode: meta.orderCode || null,
             lines: c.lines || {},
           };
         })
         .filter((o) => ["nuovo", "in_arrivo"].includes(o.status));
   
       console.log(`💰 Ricevuti ${_orders.length} ordini da battere`);
       refresh();
     });
   
     // Wire pulsanti FATTO (delegation)
     document.getElementById("casList").addEventListener("click", onListClick);
     window.addEventListener("cassa:refresh", () => refresh());
   
     console.log("💰 Cassa controller attivo (Blocco 3B)");
   }
   
   /* ============================================
      REFRESH
      ============================================ */
   
   function refresh() {
     let result = _orders;
   
     if (_searchQuery) {
       result = result.filter((o) => {
         const hay = `${o.clientName} ${o.createdByName} ${o.id}`.toLowerCase();
         return hay.includes(_searchQuery);
       });
     }
   
     // Ordina: più recenti prima
     result = result.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
   
     const detail = result.find(o => o.id === getCurrentDetailId());
     watchDetailArticles(detail);
     const enriched = result.map(o => {
       if (o !== detail) return o;
       const lines = Object.fromEntries(Object.entries(o.lines).map(([id,line]) => [
         id, { ...line, _article: detailArticles.get(String(line.articleId ?? ""))?.data }
       ]));
       return { ...o, lines };
     });
     renderOrders(enriched);
   }

   const detailArticles = new Map();
   let trackedDetailId = null;

   function watchDetailArticles(order) {
     const nextId = order?.id ?? null;
     const keys = new Set(Object.values(order?.lines ?? {})
       .map(line => String(line.articleId ?? ""))
       .filter(key => key && !/[.#$\[\]\/\x00-\x1f\x7f]/.test(key)));

     for (const [key, entry] of detailArticles) {
       if (nextId === trackedDetailId && keys.has(key)) continue;
       detailArticles.delete(key);
       entry.stop();
     }
     trackedDetailId = nextId;

     for (const key of keys) {
       if (detailArticles.has(key)) continue;
       const entry = { data: null, stop: () => {} };
       detailArticles.set(key, entry);
       entry.stop = onValue(ref(db, "articles/" + key), snap => {
         if (detailArticles.get(key) !== entry || getCurrentDetailId() !== nextId) return;
         entry.data = snap.val();
         updateDetailPriceDot(key, entry.data);
       }, err => {
         if (detailArticles.get(key) !== entry || getCurrentDetailId() !== nextId) return;
         entry.data = null;
         updateDetailPriceDot(key, null);
         console.warn("Pallino prezzo non disponibile:", err);
       });
     }
   }

   /* ============================================
      CLICK HANDLER
      ============================================ */
   
   async function onListClick(e) {
     // 1) Tasto FATTO
     const btnFatto = e.target.closest("#casDetFatto");
     if (btnFatto) {
       e.stopPropagation();
       const orderId = btnFatto.dataset.orderId;
       if (!orderId) return;
       if (!confirm("Segnare questo ordine come FATTO? Sparirà dalla cassa.")) return;
   
       try {
         btnFatto.disabled = true;
         btnFatto.textContent = "⏳";
   
         // 🆕 PRIMA sincronizza i prezzi delle righe → articoli
         try {
           const { syncOrderPricesToArticles } = await import("../../data/cart-repository.js");
           const res = await syncOrderPricesToArticles(orderId);
           if (res.updated > 0 || res.skipped > 0) {
             console.log(`💰 Prezzi sincronizzati (cassa): ${res.updated} aggiornati, ${res.skipped} invariati`);
           }
         } catch (err) {
           console.error("Errore sync prezzi:", err);
         }
   
         await updateStatus(orderId, "fatto");
         console.log(`✅ Ordine ${orderId} → fatto (da cassa)`);
         closeDetail();
       } catch (err) {
         console.error("Errore:", err);
         alert("Errore durante l'aggiornamento");
         btnFatto.disabled = false;
         btnFatto.textContent = "✅ FATTO";
       }
       return;
     }
   
     // 2) Tasto SBLOCCA (solo locale — NON cambia stato Firebase)
     const btnUnlock = e.target.closest("#casDetUnlock");
     if (btnUnlock) {
       e.stopPropagation();
       const newMode = !isEditMode();
       setEditMode(newMode);
       console.log(newMode ? "🔓 Edit mode attivo" : "🔒 Edit mode disattivo");
       return;
     }
   
     // 3) Click su QTY (solo se edit mode)
     const btnQty = e.target.closest('[data-action="edit-qty"]');
     if (btnQty && isEditMode()) {
       e.stopPropagation();
       await editLineFromCassa(btnQty.dataset.lineId, "qty");
       return;
     }
   
     // 4) Click su PREZZO (solo se edit mode)
     const btnPrice = e.target.closest('[data-action="edit-price"]');
     if (btnPrice && isEditMode()) {
       e.stopPropagation();
       await editLineFromCassa(btnPrice.dataset.lineId, "price");
       return;
     }
   }
   
   /* ============================================
      MODIFICA RIGHE DA CASSA
      ============================================ */
   
   async function editLineFromCassa(lineId, field) {
     const orderId = getCurrentDetailId();
     if (!orderId) return;
   
     const order = _orders.find((o) => o.id === orderId);
     if (!order) return;
   
     const line = order.lines[lineId];
     if (!line) return;
   
     let result, updates;
   
     if (field === "qty") {
       result = await openKeypad({
         title: "Quantità",
         value: Number(line.qty) || 1,
         unit: line.unit || "PZ",
         allowDecimal: true,
         min: 0.01
       });
       if (result == null) return;
   
       const updated = computeLine({ ...line, qty: result });
       updates = {
         qty: updated.qty,
         lineTotal: updated.lineTotal,
         discountAmount: updated.discountAmount
       };
     } else if (field === "price") {
       const currentPrice = Number(line.unitPrice ?? line.basePrice) || 0;
       result = await openKeypad({
         title: "Prezzo unitario",
         value: currentPrice,
         unit: "€",
         allowDecimal: true,
         min: 0
       });
       if (result == null) return;
   
       const updated = computeLine({ ...line, unitPrice: result });
       updates = {
         unitPrice: updated.unitPrice,
         lineTotal: updated.lineTotal,
         discountAmount: updated.discountAmount
       };
     }
   
     try {
       await updateLine(orderId, lineId, updates);
   
       // Ricalcola totali generali
       const allLines = Object.entries(order.lines).map(([id, l]) => {
         if (id === lineId) return { id, ...line, ...updates };
         return { id, ...l };
       });
       const totals = computeTotals(allLines);
   
       // Aggiorna totals su Firebase
       const { updateTotals } = await import("../../data/cart-repository.js");
       await updateTotals(orderId, totals);
   
       // 🆕 Aggiorna OGGETTO locale per riflettere subito i cambi
       Object.assign(line, updates);
   
       // 🆕 Forza refresh immediato (non aspettare il listener Firebase)
       setTimeout(() => refresh(), 50);
   
       console.log(`✏️ Cassa: riga ${lineId} aggiornata (${field})`);
     } catch (err) {
       console.error("Errore modifica:", err);
       alert("Errore durante la modifica");
     }
   }