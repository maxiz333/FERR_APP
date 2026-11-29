/* ============================================================
   PRICE-DOT.JS — Blocco 2B.7
   Logica del pallino stato prezzo (condivisa tra banco/ufficio/cassa)
   ============================================================ */

/**
 * Ritorna info sul pallino: { cls, label }
 * - cls: "gray" | "green" | "yellow" | "orange" | "red" | "purple"
 * - label: testo tooltip
 */
export function getPriceDotInfo(article) {
    if (!article) return { cls: "gray", label: "Articolo non trovato" };
  
    const verified = article.priceVerified === true;
    const lastChange = Number(article.priceLastChangedAt);
    const changedAt = new Date(lastChange);
  
    // ⚫ Mai verificato
    if (!verified || !Number.isFinite(lastChange) || lastChange <= 0 || Number.isNaN(changedAt.getTime())) {
      return { cls: "gray", label: "Prezzo mai verificato" };
    }
  
    // Giorni interi trascorsi; le soglie restano quelle originali (mesi di 30 giorni).
    const days = Math.max(0, Math.floor((Date.now() - lastChange) / (24 * 60 * 60 * 1000)));
    const elapsed = days === 0 ? "meno di un giorno fa" : days === 1 ? "1 giorno fa" : `${days} giorni fa`;
    const date = changedAt.toLocaleString("it-IT", {
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
    });
    const label = `Ultima modifica prezzo: ${elapsed} (${date})`;
  
    if (days < 30)  return { cls: "green",  label: `${label} — verificato di recente` };
    if (days < 90)  return { cls: "yellow", label: `${label} — da controllare` };
    if (days < 180) return { cls: "orange", label: `${label} — da aggiornare` };
    if (days < 360) return { cls: "red",    label: `${label} — urgente` };
    return { cls: "purple", label: `${label} — critico` };
  }
  
  /**
   * Ritorna HTML del pallino. Se non c'è articolo → "" (niente pallino).
   * opts.size: "sm" | "md" | "lg" (default "md")
   */
  export function renderPriceDot(article, opts = {}) {
    if (!article) return "";
    const info = getPriceDotInfo(article);
    const size = opts.size || "md";
    return `<span class="price-dot price-dot-${info.cls} price-dot-${size}" title="${escapeHtml(info.label)}"></span>`;
  }
  
  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }
