// Comparison is read-only except the explicitly injected add-to-cart action.
export const CompareArticles = (() => {
  const money = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
  let panel, items, options, cartKey, activeDialog, pendingAdds, confirmedAdds, refreshCards;
  function element(tag, value = '', className = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value;
    return node;
  }
  function button(label, fn, className = 'btn btn-ghost') {
    const node = element('button', label, className);
    node.type = 'button';
    node.addEventListener('click', fn);
    return node;
  }
  function price(art) {
    const value = art.basePrice;
    return value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value))
      ? money.format(Number(value)) : 'Prezzo non indicato';
  }
  function hydrate(line) {
    const record = options.getArticle?.(line.articleId) || {};
    return {
      ...record, key: line.articleId || record.key || line.code,
      code: record.code || line.code,
      description: record.description || line.description,
      supplier: record.supplier || line.supplier,
      supplierCode: record.supplierCode || line.supplierCode,
      specs: record.specs ?? line.specs,
      basePrice: record.basePrice ?? line.basePrice,
      unit: record.unit || line.unit,
    };
  }
  function close() {
    activeDialog?.close();
    activeDialog?.remove();
    activeDialog = null;
    panel?.remove();
    panel = null;
    items = [];
    options = null;
    cartKey = null;
    refreshCards = null;
  }
  function remount(container, currentKey, cartLines) {
    if (!panel) return;
    if (currentKey !== cartKey) { close(); return; }
    options.mount = container;
    const previousCart = cartFingerprint(options.cartLines);
    options.cartLines = cartLines ?? options.cartLines;
    for (const key of confirmedAdds) {
      if (cartContains(key)) confirmedAdds.delete(key);
    }
    if (cartFingerprint(options.cartLines) !== previousCart) refreshCards?.();
    container?.append(panel);
    container?.previousElementSibling?.setAttribute('aria-expanded', 'true');
  }
  function open(config) {
    close();
    if (!config.mount) return;
    options = config;
    cartKey = config.cartKey;
    items = [];
    pendingAdds = new Set();
    confirmedAdds = new Set();
    panel = element('section', '', 'compare-inline');
    panel.setAttribute('aria-label', 'Confronto articoli');
    config.mount.append(panel);
    render();
  }
  function render() {
    if (!panel) return;
    panel.replaceChildren();
    const tools = element('div', '', 'compare-inline-tools');
    const choose = (art) => {
      if (!art || !identity(art) || items.some((other) => identity(other) === identity(art))) return;
      items.push(art); render();
      const headings = panel.querySelectorAll('.compare-inline-card h3');
      headings[headings.length - 1]?.focus({ preventScroll: true });
    };
    const cartRecords = () => (options.cartLines || []).map(hydrate);
    function openPicker(mode, opener) {
      if (activeDialog) return;
      const isCart = mode === 'cart';
      const dialog = element('dialog', '', 'compare-picker-dialog');
      activeDialog = dialog;
      const heading = element('h3', isCart ? 'Scegli dal carrello' : 'Aggiungi articolo da confrontare');
      heading.id = 'compare-picker-title';
      dialog.setAttribute('aria-labelledby', heading.id);
      const shell = element('div', '', 'compare-picker-surface');
      const header = element('div', '', 'compare-picker-header');
      let selected = false;
      const dismiss = button('Chiudi', () => dialog.close());
      dismiss.setAttribute('aria-label', 'Chiudi scelta articoli');
      header.append(heading, dismiss);
      shell.append(header);
      const results = element('div', '', 'compare-inline-results');
      const message = element('p', '', 'compare-inline-status'); message.setAttribute('aria-live', 'polite');
      function draw(records, empty) {
        results.replaceChildren();
        const seen = new Set();
        for (const art of records) {
          const key = identity(art);
          if (!key || seen.has(key)) continue;
          seen.add(key);
          const b = button([art.code,art.description].filter(Boolean).join(' · '), () => {
            selected = true;
            dialog.close();
            choose(art);
          });
          if (items.some(item => identity(item) === key)) {
            b.disabled = true;
            b.append(element('small','Già nel confronto'));
          }
          results.append(b);
        }
        message.textContent = results.children.length ? '' : empty;
      }
      let input;
      if (isCart) {
        draw(cartRecords(), 'Non ci sono articoli nel carrello.');
      } else {
        input = element('input');
        input.type = 'search';
        input.setAttribute('aria-label', 'Cerca codice o nome');
        input.placeholder = 'Cerca codice o nome';
        input.autocomplete = 'off';
        input.addEventListener('input', () => {
          const q = input.value.trim().toLocaleLowerCase('it');
          if (!q) draw([], 'Scrivi un codice o un nome per cercare.');
          else draw((options.search?.(q, 20) || []).slice(0,20), 'Nessun articolo trovato.');
        });
        draw([], 'Scrivi un codice o un nome per cercare.');
        shell.append(input);
      }
      shell.append(message, results);
      dialog.append(shell);
      dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
      dialog.addEventListener('close', () => {
        if (activeDialog === dialog) activeDialog = null;
        dialog.remove();
        if (!selected) {
          const target = opener.isConnected ? opener : options?.mount?.previousElementSibling;
          target?.focus({ preventScroll:true });
        }
      }, { once:true });
      document.body.append(dialog);
      dialog.showModal();
      // The search doesn't grab focus on arrival: opening the dialog doesn't jolt the page with a keyboard.
      dismiss.focus({ preventScroll:true });
    }
    const fromCart = button('Scegli dal carrello', () => openPicker('cart', fromCart));
    tools.append(fromCart, button('Chiudi confronto', () => {
      const trigger = options.mount?.previousElementSibling;
      close(); trigger?.setAttribute('aria-expanded', 'false'); trigger?.focus();
    }));
    const grid = element('div', '', 'compare-inline-grid');
    function drawCards() {
      grid.replaceChildren();

      for (const art of items) {
        const card = element('article', '', 'compare-inline-card');
        const heading = element('div', '', 'compare-inline-card-head');
        const title = element('h3', art.description || 'Articolo senza descrizione'); title.tabIndex = -1;
        const remove = button('×', () => { items = items.filter(item => item !== art); render(); panel.querySelector('.compare-add-card')?.focus(); });
        remove.setAttribute('aria-label', `Rimuovi ${art.code || art.description} dal confronto`);
        const meta = element('p', [art.code ? `Codice: ${art.code}` : '', art.supplier ? `Fornitore: ${art.supplier}` : '', art.unit ? `Unità: ${art.unit}` : ''].filter(Boolean).join(' · '));
        const specs = element('p', String(art.specs ?? '').trim() || 'Descrizione non disponibile.', 'compare-inline-specs');
        const priceEl = element('p', price(art), 'compare-inline-price');
        heading.append(title, remove);
        card.append(heading, meta, specs, priceEl);
        if (typeof options.addToCart === 'function') {
          const key = identity(art);
          const actionArea = element('div', '', 'compare-inline-cart-action');
          if (!cartContains(key) && !confirmedAdds.has(key)) {
            const addCart = button('Aggiungi al carrello', async () => {
              if (pendingAdds.has(key) || confirmedAdds.has(key) || cartContains(key)) return;
              const activeOptions = options;
              const requests = pendingAdds;
              requests.add(key);
              addCart.disabled = true;
              try {
                const didAdd = await activeOptions.addToCart(art);
                if (options !== activeOptions) return;
                if (didAdd !== true && !cartContains(key)) throw new Error('Aggiunta non confermata');
                if (!cartContains(key)) confirmedAdds.add(key);
                refreshCards?.();
                const currentTitle = [...panel.querySelectorAll('article')].find(el => el.dataset.articleKey === key)?.querySelector('h3');
                currentTitle?.focus({ preventScroll:true });
                status.textContent = `${art.description || art.code} aggiunto al carrello.`;
              } catch {
                if (options !== activeOptions) return;
                status.textContent = 'Non ho potuto aggiungere l’articolo al carrello. Riprova.';
                addCart.disabled = false;
              } finally {
                requests.delete(key);
              }
            }, 'btn compare-inline-to-cart');
            addCart.disabled = pendingAdds.has(key);
            actionArea.append(addCart);
          }
          card.append(actionArea);
          card.dataset.articleKey = key;
        }
        grid.append(card);
      }
      const add = button('+ Aggiungi articolo da confrontare', () => openPicker('catalog', add), 'compare-inline-card compare-add-card');
      add.append(element('small', 'Cerca per codice o nome'));
      grid.append(add);
    }
    const status = element('p', '', 'sr-only');
    status.setAttribute('role','status');
    panel.append(tools, grid, status);
    refreshCards = drawCards;
    drawCards();
  }
  function cartContains(key) {
    return (options?.cartLines || []).some(line => identity(hydrate(line)) === key);
  }
  function cartFingerprint(lines) {
    return (lines || []).map(line => identity(hydrate(line))).sort().join('\u001f');
  }
  function identity(art) { return String(art.code || art.key || '').trim().toLocaleLowerCase('it'); }
  function toggle(config) {
    if (!panel || cartKey !== config.cartKey) open(config);
    else close();
    config.mount?.previousElementSibling?.setAttribute('aria-expanded', String(Boolean(panel)));
  }
  return { open, close, remount, toggle };
})();
