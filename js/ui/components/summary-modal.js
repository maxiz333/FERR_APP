// js/ui/components/summary-modal.js
// Blocco 2B.4 — Modale Riepilogo Ordine (v3, stile vecchia app)

export const SummaryModal = (() => {
  let overlayEl = null;
  let state = { lines: [], checked: new Set(), onConfirm: null, clientName: "Cliente 1" };

  // Le spunte locali sono valide solo per questo carrello e per la revisione aperta.
  const savedChecksByCart = new Map();
  let savedCheckedByLineId = new Set();

  function checksFor(cartId, meta) {
    const rawRevision = meta?.bancoContentRevision;
    const revision = Number.isSafeInteger(rawRevision) && rawRevision >= 0 ? rawRevision : 0;
    let saved = savedChecksByCart.get(cartId);
    if (saved?.revision !== revision || saved?.reviewKey !== meta?.reviewKey || meta?.status === "bozza") {
      const ids = Array.isArray(meta?.bancoCheckedLineIds) ? meta.bancoCheckedLineIds : [];
      saved = { revision, reviewKey: meta?.reviewKey, checked: new Set(ids) };
      savedChecksByCart.set(cartId, saved);
    }
    return saved;
  }

  function getChecks(cartId, meta, lines) {
    const { revision, checked } = checksFor(cartId, meta);
    const ids = lines.map(line => line.id).filter(id => id && checked.has(id));
    return { revision, ids, reviewKey: meta?.reviewKey, keepSavedChecks: meta?.status === "bozza" };
  }

  function open({ cartId, meta, lines, clientName, onConfirm, onDraftChange }) {
    if (!Array.isArray(lines) || lines.length === 0) return;
    savedCheckedByLineId = checksFor(cartId, meta).checked;
    state.lines = lines;
    state.onDraftChange = onDraftChange;
    state.saving = false;
    state.clientName = clientName || "Cliente 1";
    state.onConfirm = typeof onConfirm === 'function' ? onConfirm : null;

    // 🆕 Ripristina spunte dalle righe già spuntate in precedenza
    state.checked = new Set();
    state.lines.forEach((line, idx) => {
      const id = line.id;
      if (id && savedCheckedByLineId.has(id)) {
        state.checked.add(idx);
      }
    });

    render();
  }

  function destroy() {
    if (overlayEl) {
      overlayEl.remove();
      overlayEl = null;
    }
    document.removeEventListener('keydown', onKeydown);
  }

  function close() {
    destroy();
    state = { lines: [], checked: new Set(), onConfirm: null, clientName: "Cliente 1" };
  }

  function onKeydown(e) {
    if (e.key === 'Escape') close();
  }

  function fmtMoney(v) {
    const n = Number(v) || 0;
    return n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function lineTotal(line) {
    if (typeof line.lineTotal === 'number') return line.lineTotal;
    const qty = Number(line.qty) || 0;
    const price = Number(line.unitPrice ?? line.basePrice) || 0;
    const disc = Number(line.discountPct) || 0;
    return qty * price * (1 - disc / 100);
  }

  function render() {
    destroy();

    const total = state.lines.length;
    const done = state.checked.size;
    const grand = state.lines.reduce((s, l) => s + lineTotal(l), 0);

    overlayEl = document.createElement('div');
    overlayEl.className = 'fapp-modal-overlay summary-overlay';
    overlayEl.innerHTML = `
      <div class="fapp-modal-box summary-modal-v2" role="dialog" aria-modal="true" aria-labelledby="smv2-client">

        <div class="smv2-header">
          <span class="smv2-client" id="smv2-client">${escapeHtml(state.clientName)}</span>
          <span class="smv2-counter" id="smv2-counter" aria-live="polite">${done}/${total}</span>
          <div class="smv2-totbox">
            <div class="smv2-totlabel">TOTALE ORDINE</div>
            <div class="smv2-totvalue" id="smv2-grand">€${fmtMoney(grand)}</div>
          </div>
          <button class="smv2-close" type="button" aria-label="Chiudi riepilogo">✕</button>
          <div class="smv2-countlines">${total} articoli</div>
        </div>

        <div class="smv2-list" id="smv2-list"></div>

        <div id="smv2-save-status" role="status" hidden></div>
        <div class="smv2-footer">
          <button class="smv2-btn-reset" type="button" id="smv2-reset">↺ Reset spunte</button>
          <button class="smv2-btn-close" type="button" id="smv2-close-btn">Chiudi</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlayEl);

    // Riempimento lista
    const listEl = overlayEl.querySelector('#smv2-list');
    state.lines.forEach((line, idx) => {
      const qty = Number(line.qty) || 0;
      const unitPrice = Number(line.unitPrice ?? line.basePrice) || 0;
      const tot = lineTotal(line);
      const unitLabel = (line.unit || 'PZ').toLowerCase();

      const row = document.createElement('label');
      row.className = 'smv2-row';
      row.dataset.idx = String(idx);
      row.innerHTML = `
        <input type="checkbox" class="smv2-check" data-idx="${idx}" aria-labelledby="smv2-item-${idx}">
        <div class="smv2-row-main">
          <div class="smv2-row-desc" id="smv2-item-${idx}">${escapeHtml(line.description || line.code || 'Articolo')}</div>
          <div class="smv2-row-code">${escapeHtml(line.code || '')}</div>
        </div>
        <div class="smv2-row-side">
          <div class="smv2-row-qty">${fmtQty(qty)} ${escapeHtml(unitLabel)}</div>
          <div class="smv2-row-price">€${fmtMoney(unitPrice)} × ${fmtQty(qty)} ${escapeHtml(unitLabel)} = €${fmtMoney(tot)}</div>
        </div>
      `;
      listEl.appendChild(row);
    });

    // --- LISTENER ---
    overlayEl.querySelector('.smv2-close').addEventListener('click', close);

    overlayEl.querySelector('#smv2-close-btn').addEventListener('click', () => {
      const allChecked = !state.saving && state.checked.size === state.lines.length;
      const cb = state.onConfirm;
      close();
      if (allChecked && cb) cb();
    });

    overlayEl.querySelector('#smv2-reset').addEventListener('click', () => {
      const changes = state.lines.filter((line) => savedCheckedByLineId.has(line.id))
        .map(({ id }) => ({ id, checked: false }));
      void changeChecks(changes);
    });

    overlayEl.addEventListener('click', (e) => {
      if (e.target === overlayEl) close();
    });

    listEl.addEventListener('change', (e) => {
      const cb = e.target.closest('.smv2-check');
      const lineId = cb && state.lines[Number(cb.dataset.idx)]?.id;
      if (lineId) void changeChecks([{ id: lineId, checked: cb.checked }]);
    });

    document.addEventListener('keydown', onKeydown);
    syncCheckboxes();
  }

  function showSaveStatus(message) {
    const node = overlayEl?.querySelector('#smv2-save-status');
    if (!node) return;
    node.hidden = !message;
    node.textContent = message;
  }

  async function changeChecks(changes) {
    if (!changes.length || state.saving) return;
    const active = state;
    const ids = savedCheckedByLineId;
    if (active.onDraftChange) {
      // Non mostrare la bozza come verificata prima della conferma del salvataggio.
      active.saving = true;
      showSaveStatus("Salvataggio spunte…");
      syncCheckboxes();
      try {
        const savedIds = await active.onDraftChange(changes);
        ids.clear();
        for (const id of savedIds) ids.add(id);
        if (state === active) showSaveStatus("");
      } catch (error) {
        if (state === active) showSaveStatus(error.message);
      } finally {
        active.saving = false;
      }
    } else {
      for (const { id, checked } of changes) {
        if (checked) ids.add(id);
        else ids.delete(id);
      }
    }
    if (state !== active) return;
    active.checked = new Set(active.lines.flatMap((line, idx) => ids.has(line.id) ? [idx] : []));
    syncCheckboxes();
  }

  function syncCheckboxes() {
    if (!overlayEl) return;
    const total = state.lines.length;
    const done = state.checked.size;

    overlayEl.querySelector('#smv2-reset').disabled = !!state.saving;
    overlayEl.querySelectorAll('.smv2-check').forEach((cb) => {
      cb.disabled = !!state.saving;
      cb.checked = state.checked.has(Number(cb.dataset.idx));
      cb.closest('.smv2-row').classList.toggle('is-checked', cb.checked);
    });

    overlayEl.querySelector('#smv2-counter').textContent = `${done}/${total}`;
  }

  function fmtQty(q) {
    const n = Number(q) || 0;
    return Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',');
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  return { open, close, getChecks };
})();
