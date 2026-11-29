/* ============================================
   PRINT-DDT.JS
   Stampa DDT con template definitivo
   ============================================ */

   import { getStampaSenzaNumero } from "../../data/impostazioni-repository.js";
   import { getClientByKey } from "../../data/client-repository.js";

   const TEMPLATE_PATH = 'templates/ddt-template.html';
   const MAX_ROWS = 23;
   
   let _templateCache = null;
   
   async function loadTemplate() {
     if (_templateCache) return _templateCache;
     const res = await fetch(TEMPLATE_PATH);
     if (!res.ok) throw new Error('Template DDT non trovato: ' + TEMPLATE_PATH);
     _templateCache = await res.text();
     return _templateCache;
   }
   
   function formatEuro(n) {
     const v = Number(n) || 0;
     return v.toLocaleString('it-IT', {
       minimumFractionDigits: 2,
       maximumFractionDigits: 2
     });
   }
   
   function formatQty(q) {
     const n = Number(q) || 0;
     if (Number.isInteger(n)) return String(n);
     return n.toFixed(2).replace('.', ',');
   }
   
   function formatDateTime(ts) {
     const d = ts ? new Date(ts) : new Date();
     const dd = String(d.getDate()).padStart(2, '0');
     const mm = String(d.getMonth() + 1).padStart(2, '0');
     const yy = d.getFullYear();
     const hh = String(d.getHours()).padStart(2, '0');
     const mn = String(d.getMinutes()).padStart(2, '0');
     return `${dd}/${mm}/${yy}  ${hh}:${mn}`;
   }
   
   function formatDate(ts) {
     const d = ts ? new Date(ts) : new Date();
     const dd = String(d.getDate()).padStart(2, '0');
     const mm = String(d.getMonth() + 1).padStart(2, '0');
     const yy = d.getFullYear();
     return `${dd}/${mm}/${yy}`;
   }
   
   function fillTemplate(root, data) {
     const set = (name, value) => {
       const el = root.querySelector(`input[name="${name}"]`);
       if (el) {
         el.value = value ?? '';
         el.setAttribute('value', value ?? '');
       }
     };
   
     const now = Date.now();
     const dt = new Date(now);
     const dataStr = String(dt.getDate()).padStart(2, '0') + '/' +
                     String(dt.getMonth() + 1).padStart(2, '0') + '/' +
                     dt.getFullYear();
     const oraStr = String(dt.getHours()).padStart(2, '0') + ':' +
                    String(dt.getMinutes()).padStart(2, '0');
   
     // Residenza = "CITTÀ (PV) VIA CIVICO"
     const prov = data.clientProvince ? ` (${data.clientProvince})` : '';
     const resStr = [
       (data.clientCity || '') + prov,
       data.clientAddress || ''
     ].filter(Boolean).join(' ');
   
          // 🆕 Se flag "stampa senza numero" attivo → vuoto
          const numeroDaStampare = data.stampaSenzaNumero ? '' : (data.invoiceNumber ? String(data.invoiceNumber) : '');
          set('doc_numero', numeroDaStampare);
     set('doc_data', dataStr);
     set('ditta', data.clientName || '');
     set('residenza', resStr);
     set('luogo_comune', '');
     set('luogo_via', '');
     set('luogo_n', '');
     set('pagamento', '');
     set('causale_altro', '');
     set('data_inizio', dataStr);
     set('ora_inizio', oraStr);
   
     // ☒ Vendita
     const cbVendita = root.querySelector('input[name="cb_vendita"]');
     if (cbVendita) {
       cbVendita.checked = true;
       cbVendita.setAttribute('checked', 'checked');
     }
       // ☒ Cessionario
  const cbCessionario = root.querySelector('input[name="cb_cessionario"]');
  if (cbCessionario) {
    cbCessionario.checked = true;
    cbCessionario.setAttribute('checked', 'checked');
  }
     set('vettore_nome', '');
     set('n_colli', '');
     set('kg', '');
     set('firma_vettore', '');
     set('firma_cessionario', '');
     set('firma_conducente', '');
     set('annotazioni', ''); // 🆕 Rimosso il passaggio della nota ordine nel DDT
   
     const lines = Object.values(data.lines || {})
       .sort((a, b) => (Number(b.addedAt) || 0) - (Number(a.addedAt) || 0))
       .slice(0, MAX_ROWS);
   
     for (let i = 1; i <= MAX_ROWS; i++) {
       const line = lines[i - 1];
       if (line) {
         set(`r${i}_codici`,      line.code || '');
         set(`r${i}_descrizione`, line.description || '');
                  // 🆕 Se il prezzo è 0, non stampare nulla
                  const prezzo = Number(line.unitPrice ?? line.basePrice ?? 0);
                  set(`r${i}_extra`, prezzo > 0 ? formatEuro(prezzo) : '');
         set(`r${i}_um`,          (line.unit || '').toUpperCase());
         set(`r${i}_quantita`,    formatQty(line.qty));
         set(`r${i}_prezzo`,      '');
       } else {
         set(`r${i}_codici`,      '');
         set(`r${i}_descrizione`, '');
         set(`r${i}_extra`,       '');
         set(`r${i}_um`,          '');
         set(`r${i}_quantita`,    '');
         set(`r${i}_prezzo`,      '');
       }
     }
   }
   
   function autoFitFonts(win, doc) {
     const pageEl = doc.querySelector('.page');
     if (!pageEl) return;
   
     const pageWidth = pageEl.getBoundingClientRect().width;
     if (!pageWidth) return;
   
     const measureCanvas = doc.createElement('canvas');
     const measureContext = measureCanvas.getContext('2d');
     if (!measureContext) return;
   
     const inputs = doc.querySelectorAll('input[type="text"]');
     const fittedFontSizes = [];
   
     inputs.forEach(el => {
       const text = el.value;
       if (!text) return;
   
       const rect = el.getBoundingClientRect();
       if (!rect.width) return;
   
       const cs = win.getComputedStyle(el);
       const padL = parseFloat(cs.paddingLeft) || 0;
       const padR = parseFloat(cs.paddingRight) || 0;
       const isUnitField = /^r\d+_um$/.test(el.name);
   
    // Margine di sicurezza 8%; minimo ridotto per la colonna U.M. stretta.
    const safetyMargin = Math.max(isUnitField ? 2 : 10, rect.width * 0.08);
    const availableWidth = rect.width - padL - padR - safetyMargin;
       if (availableWidth <= 4) return;
   
       let fontSizePx = isUnitField ? 18 : (parseFloat(cs.fontSize) || 12);
       const MIN_FONT = 3;
       const letterSpacing = parseFloat(cs.letterSpacing) || 0;
       const letterSpacingWidth = Math.max(0, text.length - 1) * letterSpacing;
   
       let safety = 200;
       while (safety-- > 0) {
         measureContext.font = `${cs.fontStyle} ${cs.fontWeight} ${fontSizePx}px ${cs.fontFamily}`;
         const w = measureContext.measureText(text).width + letterSpacingWidth;
         if (w <= availableWidth) break;
         fontSizePx -= 0.5;
         if (fontSizePx < MIN_FONT) { fontSizePx = MIN_FONT; break; }
       }
   
       const fontCqw = (fontSizePx / pageWidth) * 100;
       fittedFontSizes.push([el, fontCqw + 'cqw']);
     });

     fittedFontSizes.forEach(([el, fontSize]) => {
       el.style.fontSize = fontSize;
     });
   
   }
   
   async function loadPdfLib() {
     if (window.PDFLib) return window.PDFLib;
     if (!window._pdfLibPromise) {
       window._pdfLibPromise = new Promise((resolve, reject) => {
         const script = document.createElement('script');
         script.src = new URL('assets/js/vendor/pdf-lib.min.js', window.location.href).href;
         script.onload = () => resolve(window.PDFLib);
         script.onerror = () => reject(new Error('Libreria PDF non caricata'));
         document.head.appendChild(script);
       });
     }
     return window._pdfLibPromise;
   }

   async function openIosDdtPdf(doc, triggerButton) {
     const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
     const pdf = await PDFDocument.create();
     const font = await pdf.embedFont(StandardFonts.Helvetica);
     const boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
     const pages = [...doc.querySelectorAll('.page')];
     const pageWidthPt = 595.276;
     const pageHeightPt = 841.89;

     for (const form of pages) {
       const bounds = form.getBoundingClientRect();
       const scale = pageWidthPt / bounds.width;
       const page = pdf.addPage([pageWidthPt, pageHeightPt]);
       const image = form.querySelector('img');
       if (image?.src.startsWith('data:image/jpeg;base64,')) {
         const bytes = Uint8Array.from(atob(image.src.split(',')[1]), c => c.charCodeAt(0));
         const background = await pdf.embedJpg(bytes);
         page.drawImage(background, { x: 0, y: 0, width: pageWidthPt, height: pageHeightPt });
       }

       form.querySelectorAll('input[type="text"]').forEach(el => {
         if (!el.value) return;
         const rect = el.getBoundingClientRect();
         const style = doc.defaultView.getComputedStyle(el);
         const size = (parseFloat(style.fontSize) || 12) * scale;
         const activeFont = style.fontWeight === '700' ? boldFont : font;
         const textWidth = activeFont.widthOfTextAtSize(el.value, size);
         const left = (rect.left - bounds.left) * scale;
         const top = (rect.top - bounds.top) * scale;
         const x = style.textAlign === 'center' ? left + (rect.width * scale - textWidth) / 2 : left;
         const y = pageHeightPt - top - (rect.height * scale + size) / 2;
         page.drawText(el.value, { x, y, size, font: activeFont, color: rgb(0, 0, 0), maxWidth: rect.width * scale });
       });

       form.querySelectorAll('input[type="checkbox"]:checked').forEach(el => {
         const rect = el.getBoundingClientRect();
         const x = (rect.left - bounds.left) * scale;
         const y = pageHeightPt - (rect.bottom - bounds.top) * scale;
         const w = rect.width * scale;
         const h = rect.height * scale;
         page.drawLine({ start: { x, y }, end: { x: x + w, y: y + h }, thickness: 1.2 });
         page.drawLine({ start: { x, y: y + h }, end: { x: x + w, y }, thickness: 1.2 });
       });
     }

     const blob = new Blob([await pdf.save()], { type: 'application/pdf' });
     const url = URL.createObjectURL(blob);
     const opened = window.open(url, '_blank');
     if (!opened) {
       const shareButton = triggerButton || document.createElement('button');
       if (!triggerButton) {
         shareButton.type = 'button';
         shareButton.textContent = 'Condividi PDF DDT';
         Object.assign(shareButton.style, { position: 'fixed', zIndex: 999999, right: '16px', bottom: 'calc(90px + env(safe-area-inset-bottom))', padding: '14px 18px', border: '0', borderRadius: '8px', background: '#1e3a8a', color: '#fff', font: '600 16px -apple-system, sans-serif', boxShadow: '0 2px 10px #0006' });
       }
       let pendingTimer;
       const cleanup = () => {
         shareButton.removeEventListener('click', sharePdfFromPrintButton, true);
         document.removeEventListener('pointerdown', cancelOutside, true);
         clearTimeout(pendingTimer);
         if (shareButton.__ddtShareCleanup === cleanup) delete shareButton.__ddtShareCleanup;
         if (!triggerButton) shareButton.remove();
         URL.revokeObjectURL(url);
       };
       const cancelOutside = event => {
         if (!shareButton.contains(event.target)) cleanup();
       };
       async function sharePdfFromPrintButton(event) {
         event.stopImmediatePropagation();
         cleanup();
         const file = new File([blob], 'DDT.pdf', { type: 'application/pdf' });
         try {
           if (navigator.share) {
             await navigator.share({ files: [file], title: 'DDT' });
           } else {
             alert('Safari su questo iPhone non consente di condividere il PDF. Prova ad aprire Ferrapp direttamente in Safari e ripeti la stampa.');
           }
         } catch (e) {
           if (e.name !== 'AbortError') {
             console.error('Condivisione PDF non riuscita:', e);
             alert('Non riesco ad aprire il menu Condividi del PDF. Chiudi Ferrapp, riaprilo in Safari e riprova.');
           }
         }
       }
       if (triggerButton?.__ddtShareCleanup) triggerButton.__ddtShareCleanup();
       shareButton.__ddtShareCleanup = cleanup;
       shareButton.addEventListener('click', sharePdfFromPrintButton, true);
       document.addEventListener('pointerdown', cancelOutside, true);
       pendingTimer = setTimeout(cleanup, 120000);
       if (!triggerButton) document.body.appendChild(shareButton);
     }
   }

   function printViaIframe(html, triggerButton) {
     const iframe = document.createElement('iframe');
     iframe.style.cssText =
       'position:fixed;left:0;top:0;width:900px;height:1300px;border:0;' +
       'opacity:0;pointer-events:none;z-index:-1;';
     document.body.appendChild(iframe);
   
     iframe.onload = () => {
       const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
       const runAutoFit = () => {
         try {
           autoFitFonts(iframe.contentWindow, iframe.contentDocument);
         } catch (e) {
           console.error('Errore auto-fit:', e);
         }
       };

       if (isIOS) {
         setTimeout(() => {
           try {
             iframe.contentWindow.requestAnimationFrame(() => {
               iframe.contentWindow.requestAnimationFrame(() => {
                 runAutoFit();
                 openIosDdtPdf(iframe.contentDocument, triggerButton).catch(e => {
                   console.error('Errore PDF iPhone:', e);
                   iframe.contentWindow.print();
                 });
               });
             });
           } catch (e) {
             runAutoFit();
             openIosDdtPdf(iframe.contentDocument, triggerButton).catch(err => console.error('Errore PDF iPhone:', err));
           }
         }, 150);
         return;
       }
   
       setTimeout(() => {
         try {
           iframe.contentWindow.requestAnimationFrame(() => {
             iframe.contentWindow.requestAnimationFrame(runAutoFit);
           });
         } catch (e) {
           runAutoFit();
         }
       }, 150);
   
       setTimeout(() => {
         try {
           iframe.contentWindow.focus();
           iframe.contentWindow.print();
         } catch (e) {
           console.error('Errore stampa iframe:', e);
         }
         setTimeout(() => {
           if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
         }, 30000);
       }, 400);
     };
   
     const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
     if (isIOS) {
       const iosPrintStyle = '<style>@media print { .page { width: 100% !important; height: auto !important; aspect-ratio: 707 / 1000 !important; } }</style>';
       html = html.replace('</head>', `${iosPrintStyle}</head>`);
     }
     iframe.srcdoc = html;
   }
   
   export async function printDDT(opts) {
    const { cart, invoiceNumber, client, extraFields } = opts || {};
    const triggerButton = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    if (!cart) {
      alert('Nessun ordine da stampare');
      return;
    }
  
    const meta = cart.meta || {};
    const lines = cart.lines || {};
    const stampaSenzaNumero = await getStampaSenzaNumero();
  
    // Se non mi è stato passato il cliente, lo scarico da Firebase
    let clientData = client;
    if (!clientData && meta.clientId) {
      try {
        clientData = await getClientByKey(meta.clientId);
      } catch (e) {
        console.warn('Client non trovato:', e);
      }
    }
  
    const templateHtml = await loadTemplate();
  
    const parser = new DOMParser();
    const doc = parser.parseFromString(templateHtml, 'text/html');
  
    const data = {
      invoiceNumber:  invoiceNumber || meta.invoiceNumber,
      stampaSenzaNumero,
      clientName:     clientData?.name     || meta.clientName || '',
      clientAddress:  clientData?.address  || '',
      clientCity:     clientData?.city     || '',
      clientProvince: clientData?.province || '',
      note:           meta.note || '',
      lines,
      ...extraFields
    };
  
    fillTemplate(doc, data);
  
    // 🆕 Duplica il contenuto per stampare 2 copie
    const originalBody = doc.body.innerHTML;
    doc.body.innerHTML = `
      ${originalBody}
      <div style="page-break-before: always; break-before: page; height: 0; overflow: hidden;"></div>
      ${originalBody}
    `;
  
    const finalHtml = '<!DOCTYPE html>' + doc.documentElement.outerHTML;
    printViaIframe(finalHtml, triggerButton);
  }
