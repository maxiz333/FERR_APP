/* ============================================
   CART-REPOSITORY.JS
   Persistenza del carrello attivo su Firebase.
   Usa scritture atomiche per evitare conflitti
   tra Banco e Ufficio.
   ============================================ */

   import { db, ref, set, update, get, onValue, off, remove, runTransaction, serverTimestamp } from "../core/firebase-init.js";

   const isValidTs = (t) => typeof t === 'number' && Number.isFinite(t) && t > 1e12;

export function getOrderTimestamp(meta) {
  if (!meta) return Date.now();
  for (const t of [meta.sentAt, meta.createdAt, meta.updatedAt]) {
    if (isValidTs(t)) return t;
  }
  return Date.now();
}

   const CARTS_PATH = "activeCarts";
   const LOCAL_CART_KEY = "ferapp_current_cart_id";
   
   /**
    * Ritorna l'ID del carrello corrente per questa postazione.
    */
   export function getCurrentCartId() {
     return localStorage.getItem(LOCAL_CART_KEY) || null;
   }
   
   /**
    * Salva l'ID del carrello corrente in localStorage.
    */
   export function setCurrentCartId(cartId) {
     if (cartId) {
       localStorage.setItem(LOCAL_CART_KEY, cartId);
     } else {
       localStorage.removeItem(LOCAL_CART_KEY);
     }
   }
   
   /**
    * Genera un nuovo cartId univoco.
    */
   export function newCartId(user) {
     return `C${user.id}_${Date.now()}`;
   }
   
   /**
    * Crea un nuovo carrello su Firebase e ritorna il cartId.
    */
   export async function createCart(user, clientId, clientName) {
     const cartId = newCartId(user);
     const now = Date.now();
   
     const meta = {
       clientId: clientId || null,
       clientName: clientName || "Cliente 1",
       status: "modifica",
       note: "",
       createdBy: user.id,
       createdByName: user.name,
       createdAt: now, // 🆕 Ora locale istantanea
       updatedAt: now, // 🆕 Ora locale istantanea
       lineCount: 0,
       totals: { subtotal: 0, discount: 0, grandTotal: 0 }
     };
   
     await set(ref(db, `${CARTS_PATH}/${cartId}/meta`), meta);
     setCurrentCartId(cartId);
     return cartId;
   }
   
   /**
    * Carica il carrello corrente (una volta).
    */
   export async function loadCart(cartId) {
     const snap = await get(ref(db, `${CARTS_PATH}/${cartId}`));
     if (!snap.exists()) return null;
     const val = snap.val();
     return {
       meta: { id: cartId, ...(val.meta || {}) },
       lines: val.lines || {}
     };
   }
   
   /**
    * Ascolta in tempo reale un carrello.
    * Ritorna una funzione per rimuovere il listener.
    */
   export function listenCart(cartId, callback) {
     const cartRef = ref(db, `${CARTS_PATH}/${cartId}`);
     const handler = (snap) => {
       if (!snap.exists()) {
         callback(null);
         return;
       }
       const val = snap.val();
       callback({
         meta: { id: cartId, ...(val.meta || {}) },
         lines: val.lines || {}
       });
     };
     onValue(cartRef, handler);
     return () => off(cartRef, "value", handler);
   }
   
   /* ============================================
      RIGHE
      ============================================ */
   
   // update/set del medesimo client possono interrompere una transazione RTDB.
   // Serializziamo le scritture locali del singolo ordine, non quelle degli altri ordini.
   const cartWrites = new Map();
   function withCartWrite(cartId, work) {
     const previous = cartWrites.get(cartId) || Promise.resolve();
     const next = previous.catch(() => {}).then(work);
     cartWrites.set(cartId, next);
     const clear = () => { if (cartWrites.get(cartId) === next) cartWrites.delete(cartId); };
     next.then(clear, clear);
     return next;
   }

   // Il contenuto e le spunte devono cambiare nello stesso commit RTDB.
   const contentRevision = (meta) =>
     Number.isSafeInteger(meta?.bancoContentRevision) ? meta.bancoContentRevision : 0;

   // Anche una scheda vecchia può modificare righe senza incrementare la revisione.
   // Le spunte valgono solo per il contenuto commerciale effettivamente verificato.
   export function bancoReviewContentKey(cart) {
     function stable(value) {
       if (Array.isArray(value)) return value.map(stable);
       if (!value || typeof value !== "object") return value;
       return Object.fromEntries(Object.keys(value).sort()
         .filter((key) => value[key] != null)
         .map((key) => [key, stable(value[key])]));
     }
     const meta = cart?.meta || {};
     const lines = Object.fromEntries(Object.entries(cart?.lines || {}).map(([id, line]) => {
       const { updatedAt, addedAt, ...content } = line || {};
       return [id, content];
     }));
     const encoded = JSON.stringify(stable({
       lines, note: meta.note || "", clientId: meta.clientId || "", clientName: meta.clientName || "Cliente 1"
     }));
     let first = 2166136261, second = 2654435761;
     for (let i = 0; i < encoded.length; i++) {
       first = Math.imul(first ^ encoded.charCodeAt(i), 16777619);
       second = Math.imul(second ^ encoded.charCodeAt(i), 2246822519);
     }
     return `v1:${encoded.length}:${first >>> 0}:${second >>> 0}`;
   }

   export function validBancoCheckedIds(cart) {
     const meta = cart?.meta;
     if (!Array.isArray(meta?.bancoCheckedLineIds) || meta.bancoChecksKey !== bancoReviewContentKey(cart)) return [];
     return meta.bancoCheckedLineIds.filter((id) => Object.hasOwn(cart.lines || {}, id));
   }

   function equalValue(a, b) {
     if (a === b || (a == null && b == null)) return true;
     if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
     const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
     return [...keys].every((key) => equalValue(a[key], b[key]));
   }

   function mergeFields(target, fields) {
     const merged = { ...target };
     for (const [key, value] of Object.entries(fields)) {
       if (value === null) delete merged[key];
       else merged[key] = value;
     }
     return merged;
   }

   async function changeCheckedContent(cartId, change, applyLocally = false) {
     return withCartWrite(cartId, async () => {
       const cartRef = ref(db, `${CARTS_PATH}/${cartId}`);
       const now = Date.now();
       const result = await runTransaction(cartRef, (current) => {
         // Firebase può invocare l'update con cache vuota prima di leggere il server.
         if (!current?.meta) return current;
         const next = change(current, now);
         if (!next) return current;
         const meta = {
           ...next.meta,
           bancoContentRevision: contentRevision(current.meta) + 1
         };
         delete meta.bancoCheckedLineIds;
         delete meta.bancoChecksKey;
         return { ...next, meta };
       }, { applyLocally });
       if (!result.committed || !result.snapshot.val()?.meta) {
         throw new Error("Carrello non disponibile");
       }
     });
   }

   export async function addLine(cartId, lineId, line) {
     await changeCheckedContent(cartId, (current) => {
       const lines = current.lines || {};
       // Lo stesso ID non deve creare duplicati né annullare modifiche già salvate.
       if (Object.hasOwn(lines, lineId)) return null;
       return { ...current, lines: { ...lines, [lineId]: line } };
     }, true);
   }

   export async function updateLine(cartId, lineId, fields) {
     await changeCheckedContent(cartId, (current, now) => {
       const lines = current.lines || {};
       if (!Object.hasOwn(lines, lineId)) return null;
       const line = lines[lineId];
       const nextLine = mergeFields(line, fields);
       if (equalValue(line, nextLine)) return null;
       return { ...current, lines: { ...lines, [lineId]: { ...nextLine, updatedAt: now } } };
     });
   }

   export async function deleteLine(cartId, lineId) {
     await changeCheckedContent(cartId, (current) => {
       const lines = { ...current.lines };
       if (!Object.hasOwn(lines, lineId)) return null;
       delete lines[lineId];
       return { ...current, lines };
     });
   }
   
   /* ============================================
      META
      ============================================ */
   
   /**
    * Aggiorna i totali del carrello.
    * Usa update su path specifico (non riscrive tutto meta).
    */
   export async function updateTotals(cartId, totals) {
     return withCartWrite(cartId, async () => {
       await update(ref(db, `${CARTS_PATH}/${cartId}/meta/totals`), totals);
       await update(ref(db, `${CARTS_PATH}/${cartId}/meta`), {
         lineCount: totals.lineCount,
         updatedAt: Date.now() // 🆕 Ora locale
       });
     });
   }
   
   /**
    * Aggiorna la nota dell'ordine.
    */
   export async function updateNote(cartId, note) {
     await changeCheckedContent(cartId, (current, now) => {
       if ((current.meta.note || "") === note) return null;
       return { ...current, meta: { ...current.meta, note, updatedAt: now } };
     });
   }

   /** Aggiorna il cliente del carrello. */
   export async function updateClient(cartId, clientId, clientName) {
     await changeCheckedContent(cartId, (current, now) => {
       const meta = mergeFields(current.meta, {
         clientId: clientId || null,
         clientName: clientName || "Cliente 1"
       });
       if (equalValue(current.meta, meta)) return null;
       return { ...current, meta: { ...meta, updatedAt: now } };
     });
   }

   /* ============================================
      STATO ORDINE (Blocco 2B.5)
      ============================================ */
   
   /**
    * Solo per UFF. e CONFERMA: spunte e invio sono atomici sullo stesso ordine.
    * Nessun retry può applicare una verifica a una revisione più nuova.
    */
   // Aggiorna solo le spunte della bozza già in Ufficio; collega le spunte
   // alla stessa revisione dell'ordine e unisce le modifiche a righe diverse.
   export function saveDraftBancoChecks(cartId, revision, changes, expectedKey) {
     return withCartWrite(cartId, async () => {
       const cartRef = ref(db, `${CARTS_PATH}/${cartId}`);
       const result = await runTransaction(cartRef, (current) => {
         if (!current?.meta) return current;
         const prev = current.meta;
         const key = bancoReviewContentKey(current);
         if (prev.status !== "bozza" || prev.isLocked || contentRevision(prev) !== revision || (expectedKey != null && expectedKey !== key)) return;
         const lines = current.lines || {};
         if (!changes.length || changes.some(({ id }) => !Object.hasOwn(lines, id))) return;
         const ids = new Set(validBancoCheckedIds(current));
         for (const { id, checked } of changes) {
           if (checked) ids.add(id);
           else ids.delete(id);
         }
         const meta = { ...prev };
         if (ids.size) { meta.bancoCheckedLineIds = [...ids]; meta.bancoChecksKey = key; }
         else { delete meta.bancoCheckedLineIds; delete meta.bancoChecksKey; }
         return { ...current, meta };
       }, { applyLocally: false });
       const saved = result.snapshot.val()?.meta;
       if (!result.committed || !saved) {
         const error = new Error("La bozza è cambiata. Riapri RIEP. e ricontrolla le righe.");
         error.code = "banco/stale-order";
         throw error;
       }
       return Array.isArray(saved.bancoCheckedLineIds) ? saved.bancoCheckedLineIds : [];
     });
   }

   export async function sendFromBanco(cartId, status, expectedStatus, checks) {
     return withCartWrite(cartId, async () => {
       const cartRef = ref(db, `${CARTS_PATH}/${cartId}`);
       const timestamp = serverTimestamp();
       const result = await runTransaction(cartRef, (current) => {
         if (!current?.meta) return current;
         const prev = current.meta;
         const prevStatus = prev.status || "modifica";
         const key = bancoReviewContentKey(current);
         if (contentRevision(prev) !== checks.revision || prevStatus !== expectedStatus
           || (checks.reviewKey != null && checks.reviewKey !== key)) return;
         const lines = current.lines || {};
         if (Object.keys(lines).length === 0) return;
         const sourceIds = prevStatus === "bozza" && checks.keepSavedChecks
           ? validBancoCheckedIds(current)
           : checks.ids;
         const ids = [...new Set(Array.isArray(sourceIds) ? sourceIds : [])].filter((id) => Object.hasOwn(lines, id));
         const meta = { ...prev, status, updatedAt: timestamp };
         if (prevStatus === "modifica" || prevStatus === "sbloccato" || !prev.sentAt) {
           meta.sentAt = timestamp;
         }
         if (ids.length > 0) { meta.bancoCheckedLineIds = ids; meta.bancoChecksKey = key; }
         else { delete meta.bancoCheckedLineIds; delete meta.bancoChecksKey; }
         return { ...current, meta };
       }, { applyLocally: false });
       if (!result.committed || !result.snapshot.val()?.meta) {
         const error = new Error("Il carrello è cambiato. Ricontrolla il riepilogo prima di inviare.");
         error.code = "banco/stale-order";
         throw error;
       }
     });
   }

   /**
    * Cambia lo stato del carrello.
    * Valori: modifica | bozza | nuovo | in_arrivo | fatto | pronto | sbloccato
    */
   export async function updateStatus(cartId, status, currentMeta = null) {
    return withCartWrite(cartId, async () => {
      const updates = { status: status, updatedAt: serverTimestamp() };
      const prevStatus = currentMeta?.status;

      // Se stiamo inviando l'ordine, salviamo l'ora di invio (sentAt)
      const isSending = ['bozza', 'nuovo', 'in_arrivo'].includes(status);
      const isFirstSend = !prevStatus || prevStatus === 'modifica' || prevStatus === 'sbloccato';

      if (isSending && (isFirstSend || !currentMeta?.sentAt)) {
        updates.sentAt = serverTimestamp();
      }

      await update(ref(db, `${CARTS_PATH}/${cartId}/meta`), updates);
    });
  }
   
   /**
    * Blocca l'ordine (non più modificabile).
    */
   export async function lockCart(cartId) {
     return withCartWrite(cartId, async () => {
       await update(ref(db, `${CARTS_PATH}/${cartId}/meta`), {
         isLocked: true,
         updatedAt: Date.now() // 🆕 Ora locale
       });
     });
   }
   
   /**
    * Sblocca/blocca l'ordine (true/false).
    */
   export async function updateLineLock(cartId, isLocked) {
     return withCartWrite(cartId, async () => {
       await update(ref(db, `${CARTS_PATH}/${cartId}/meta`), {
         isLocked: isLocked,
         updatedAt: Date.now() // 🆕 Ora locale
       });
     });
   }
   
   /**
    * Segna l'ordine come "modificato" (per la ✏️ permanente).
    */
   export async function markCartAsModified(cartId, canWrite = () => true) {
     return withCartWrite(cartId, async () => {
       if (!canWrite()) return;
       // 1) Leggi lo stato attuale dal meta
       const snap = await get(ref(db, `${CARTS_PATH}/${cartId}/meta`));
       if (!snap.exists() || !canWrite()) return;
       const meta = snap.val() || {};

       // 2) Solo se l'ordine è stato SBLoccato (cioè era "fatto" e qualcuno l'ha riaperto)
       if (meta.status !== "sbloccato") return;

       // 3) Non riscrivere se già marcato
       if (meta.wasModified === true) return;

       // 4) Ok, scrivi il flag
       await update(ref(db, `${CARTS_PATH}/${cartId}/meta`), {
         wasModified: true,
         updatedAt: Date.now() // 🆕 Ora locale
       });
     });
   }
   
   /**
    * Sposta il carrello nel cestino.
    * 1) Copia il carrello in trash/carts/{cartId}
    * 2) Elimina da activeCarts
    */
   export async function trashCart(cartId) {
     const snap = await get(ref(db, `${CARTS_PATH}/${cartId}`));
     if (!snap.exists()) return;
   
     const cartData = snap.val();
   
     // Copia nel cestino
     await set(ref(db, `trash/carts/${cartId}`), {
       ...cartData,
       trashedAt: Date.now() // 🆕 Ora locale
     });
   
     // Elimina dall'attivo
     await remove(ref(db, `${CARTS_PATH}/${cartId}`));
   }
   
   /* ============================================
      CODICE ORDINE (Blocco 3.7)
      Formato: Ordine #N - L  (es. #27 - A)
      Alfabeto alternato A-Z-B-Y-C-X...
      Reset automatico a mezzanotte (lato client).
      ============================================ */
   
   const ORDER_ALPHABET = [
     "A","Z","B","Y","C","X","D","W","E","V",
     "F","U","G","T","H","S","I","R","J","Q",
     "K","P","L","O","M","N"
   ];
   
   /**
    * Genera un codice univoco per un ordine.
    */
   export async function generateOrderCode(cartId) {
     const today = getTodayKey();
   
     // 1) Controlla se è un nuovo giorno → reset
     const metaRef = ref(db, "counters");
     const snap = await get(metaRef);
     const meta = snap.exists() ? snap.val() : {};
     const lastDate = meta.lastResetDate || null;
   
     let currentNumber = Number(meta.orderNumber) || 0;
   
     if (lastDate !== today) {
       // Nuovo giorno → reset
       currentNumber = 0;
       await update(ref(db, "counters"), {
         orderNumber: 0,
         lastResetDate: today
       });
       console.log("🌅 Reset contatore ordini (nuovo giorno)");
     }
   
     // 2) Incrementa
     const newNumber = currentNumber + 1;
   
     // 3) Calcola lettera (1..26 → indice 0..25)
     const letterIndex = (newNumber - 1) % 26;
     const letter = ORDER_ALPHABET[letterIndex];
   
     // 4) Salva contatore globale + meta carrello
     await update(ref(db, "counters"), {
       orderNumber: newNumber,
       lastResetDate: today
     });
   
     await update(ref(db, `${CARTS_PATH}/${cartId}/meta`), {
       orderNumber: newNumber,
       orderCode: letter,
       updatedAt: Date.now() // 🆕 Ora locale
     });
   
     return { number: newNumber, letter };
   }
   
   /**
    * Ritorna la data di oggi in formato "YYYY-MM-DD".
    */
   function getTodayKey() {
     const d = new Date();
     const y = d.getFullYear();
     const m = String(d.getMonth() + 1).padStart(2, "0");
     const g = String(d.getDate()).padStart(2, "0");
     return `${y}-${m}-${g}`;
   }
   
   /* ============================================
      LISTEN ALL CARTS (per Ufficio e Cassa)
      Blocco 3.2
      ============================================ */
   
   export function listenAllCarts(callback) {
     const allRef = ref(db, CARTS_PATH);
   
     const handler = (snap) => {
       if (!snap.exists()) {
         callback([]);
         return;
       }
   
       const val = snap.val() || {};
       const carts = Object.entries(val).map(([id, cart]) => ({
         id,
         meta: cart.meta || {},
         lines: cart.lines || {}
       }));
   
       callback(carts);
     };
   
     onValue(allRef, handler);
     return () => off(allRef, "value", handler);
   }
   
   /* ============================================
      SYNC PREZZI ORDINE → ARTICOLI (Blocco 2B.7)
      ============================================ */
      export async function syncOrderPricesToArticles(orderId) {
        const snap = await get(ref(db, `${CARTS_PATH}/${orderId}/lines`));
        if (!snap.exists()) return { updated: 0, skipped: 0 };
      
        const lines = snap.val() || {};
        const now = Date.now();
        const updates = {};
        let updatedCount = 0;
        let skippedCount = 0;
      
        const candidates = [];
        for (const [_, l] of Object.entries(lines)) {
          const code = l.articleId || l.code;
          if (!code) continue;
      
          const unit = (l.unit || "PZ").toUpperCase();
          const isMeasured = ["KG", "MT", "MQ"].includes(unit);
          const price = isMeasured
            ? Number(l.basePrice) || 0
            : Number(l.unitPrice ?? l.basePrice) || 0;
      
          if (price <= 0) continue;
      
          candidates.push({ code, price });
        }
      
        if (candidates.length === 0) return { updated: 0, skipped: 0 };
      
        const currentPrices = await Promise.all(
          candidates.map(async (c) => {
            const key = String(c.code).trim().replace(/[.#$\[\]\/]/g, "_");
            try {
              // 🆕 Prendiamo l'intero articolo per leggere anche lo storico attuale
              const s = await get(ref(db, `articles/${key}`));
              const art = s.exists() ? s.val() : {};
              return { 
                ...c, 
                key, 
                current: Number(art.basePrice) || 0,
                history: art.priceHistory || [] 
              };
            } catch {
              return { ...c, key, current: 0, history: [] };
            }
          })
        );
      
        for (const c of currentPrices) {
          if (c.price === c.current) {
            skippedCount++;
            continue;
          }
      
          // 🆕 Gestione storico prezzi (mantiene gli ultimi 5)
          let historyArray = Array.isArray(c.history) ? [...c.history] : Object.values(c.history || {});
          
          if (c.current > 0) {
            historyArray.push({
              price: c.current,
              date: now,
              source: "Ufficio" // Indica che la modifica è avvenuta tramite un ordine
            });
          }
          
          // Taglia l'array per mantenere solo gli ultimi 5 prezzi
          if (historyArray.length > 5) {
            historyArray = historyArray.slice(historyArray.length - 5);
          }
      
          updates[`articles/${c.key}/basePrice`] = c.price;
          updates[`articles/${c.key}/priceHistory`] = historyArray; // 🆕 Salva lo storico
          updates[`articles/${c.key}/priceLastChangedAt`] = now;
          updates[`articles/${c.key}/priceVerified`] = true;
          updates[`articles/${c.key}/updatedAt`] = now;
          updatedCount++;
        }
      
        if (updatedCount === 0) return { updated: 0, skipped: skippedCount, articles: [] };
      
        await update(ref(db), updates);
        return {
          updated: updatedCount,
          skipped: skippedCount,
          articles: currentPrices
            .filter(c => c.price !== c.current)
            .map(c => ({ key: c.key, price: c.price, history: updates[`articles/${c.key}/priceHistory`] }))
        };
      }
   
   /* ============================================
      OCCHIO 👁️ — Blocco 4
      Segna che un utente ha "visto" un ordine.
      ============================================ */
   
   export async function writeSeenBy(cartId, userId) {
     return withCartWrite(cartId, async () => {
       if (!cartId || !userId) return;
       try {
         const path = `${CARTS_PATH}/${cartId}/meta/seenBy/${userId}`;
         const snap = await get(ref(db, path));
         const now = Date.now();
         if (snap.exists()) {
           const prev = Number(snap.val()) || 0;
           if (now - prev < 60000) return;
         }
         await update(ref(db, `${CARTS_PATH}/${cartId}/meta/seenBy`), {
           [userId]: now
         });
       } catch (err) {
         console.error("Errore writeSeenBy:", err);
       }
     });
   }