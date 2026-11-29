📘 FerApp — Documento di Progetto Ufficiale

**Versione**: 2.21  
**Data creazione**: 22 settembre 2026  
**Ultima modifica**: 9 novembre 2026  
**Stato progetto**: In sviluppo attivo — Archivio Ordini (auto-archiviazione + pagina dedicata), Nuova Anteprima Ordine, Importazioni sicure, Ricerca Clienti intelligente, DDT con spunta Cessionario e doppia copia. Prossimo: Ricerca Vocale (Microfono).

> **Documento vivo.** Fonte unica di verità del progetto.
> Ogni volta che si riprende il lavoro, **leggere prima questo file**.

---

## 📑 INDICE

1. [Obiettivo del Progetto](#1-obiettivo-del-progetto)
2. [Panoramica Funzionale](#2-panoramica-funzionale)
3. [Utenti e Postazioni](#3-utenti-e-postazioni)
4. [Flusso di Lavoro](#4-flusso-di-lavoro)
5. [Architettura Tecnica](#5-architettura-tecnica)
6. [Modello Dati Firebase](#6-modello-dati-firebase)
7. [Sincronizzazione e Concorrenza](#7-sincronizzazione-e-concorrenza)
8. [Funzionalità Dettagliate](#8-funzionalità-dettagliate)
9. [UI/UX](#9-uiux)
10. [Struttura File Completa](#10-struttura-file-completa)
11. [Ambiente di Sviluppo](#11-ambiente-di-sviluppo)
12. [Roadmap Completa](#12-roadmap-completa)
13. [Stato Avanzamento Attuale](#13-stato-avanzamento-attuale)
14. [Note Tecniche Importanti](#14-note-tecniche-importanti)
15. [Come Riprendere il Lavoro](#15-come-riprendere-il-lavoro)
16. [Blocchi in Dettaglio](#16-blocchi-in-dettaglio)
17. [Cronologia Modifiche](#17-cronologia-modifiche)

---

## 1. Obiettivo del Progetto

Riscrivere **da zero** l'applicazione gestionale "FerApp" della **Ferramenta Rattazzi** (Cartellini Prezzi) in:

- **Vanilla JS ES6+** (JavaScript puro, no framework)
- **HTML5 + CSS3** (Dark Mode alto contrasto)
- **Firebase Realtime Database** come backend
- **Nessun bundler** (no npm, no build)
- **Firebase SDK v10** via CDN ES Modules
- **Cache Locale (IndexedDB)** per caricamento istantaneo

### Requisiti chiave
- ⚡ Veloce e leggera (Caricamento istantaneo <100ms)
- 📱 Touch-friendly (Mobile + PC)
- 🔄 Zero bug di sincronizzazione tra postazioni
- 🎯 Focus su **Carrello** (magazzino) e **Ordini** (ufficio)
- 🎨 Dark mode (nero/giallo) + Light mode (bianco/rosso)
- 📦 **~19.348 articoli** + **~3.651 clienti** (importati)

---

## 2. Panoramica Funzionale

L'app ha **3 interfacce principali** che condividono gli stessi dati su Firebase:

### 🏭 Banco (Magazzino)
- **2 tasti grandi in alto** per modalità ricerca: `🔢 CODICE` (giallo) e `🔤 NOME` (nero)
  - **CODICE** → tastierino numerico inline (fisso in basso) + risultati live sopra → match esatto aggiunge diretto
  - **NOME** → barra di ricerca + tastiera del telefono automatica + risultati live
  - **Tap fuori dal tastierino** → chiude la ricerca
- **📦 ESAUR.** in alto → Apre la nuova modale Esauriti (Blocco 5).
- **Cache IndexedDB**: L'app si apre in un lampo. Un loader animato mostra "Caricamento articoli..." e in background scarica gli aggiornamenti.
- Modifica quantità, unità, sconti, scaglioni
- Usa calcolatore taglio/peso per KG/MT/MQ (**funzionante dal 04/10/2026**)
- Crea **bozze** per far iniziare l'ufficio a mettere i prezzi
- **Conferma** ordine quando finito (anche senza prezzi!)
- **Genera codice ordine** sia su bozza (`UFF.`) sia su conferma diretta (`CONFERMA`)
- **Sicurezza Invio**: usiamo `waitForArticlesDownload`, `runTransaction` e il timestamp `sentAt` per non perdere ordini e assegnare l'ora corretta.
- **Tasto "R" (Reso)**: Trasforma l'articolo in reso (prezzo negativo, colore rosso, badge "RESO").
- **Tendina ordini** nell'header:
  - Vista normale: ordini di oggi + vecchi aperti (`modifica`/`bozza`)
  - Vista completa (pulsante toggle): **tutti** gli ordini raggruppati per giorno con navigazione settimanale
  - Anteprima articoli in ogni riga + occhio 👁️ se visto
- **Anteprima Ordine** (ridisegnata il 02/11/2026, vedi 8.13): modale al 90% dello schermo con banner di stato, frecce ⬅️ ➡️ per scorrere gli ordini, tasti rapidi (Fatto/Riapri, Pronto, Stampa, Elimina, Sblocca, Ordini). Mantiene il tasto 🛒 per aggiungere un articolo agli esauriti senza sbloccare l'ordine.
- **Sblocca e modifica** un ordine fatto direttamente dal banco (carica il carrello)
- **Scheda prodotto** cliccando sul nome articolo
- **Pallini stato prezzo** accanto ai prezzi
- **📄 BOL.** nella bottom bar → crea fattura (ora apre sempre il **selettore clienti** prima di procedere)
- **👤 CAMBIA cliente**: nascosto finché non esiste una fattura (`meta.invoiceNumber`); prima di allora il cliente si cambia passando dal tasto BOL
- **📄 F** in header → apre popup per modificare il prossimo numero bolla e attivare "Stampa senza numero"
- **🖨 Stampa DDT** (nuovo template definitivo dal 12/10/2026)
- **Tasto + NUOVO** → mette in sospeso il carrello attuale e ne apre uno nuovo
- **Tab 🗑** → cestino con contatore
- **Tab 💰** → apre modale fornitori (USAG)
- **Barra in basso** ridisegnata: `BOL · RIEP · UFF · CONFERMA · 🗑` con icona sopra + label sotto
- **Pulizia automatica** carrelli vuoti in `modifica` all'avvio
- **Archiviazione automatica** all'avvio: gli ordini `fatto` più vecchi di 35 giorni vengono spostati in `archivedCarts` (vedi 8.17)
- **Menu long press** sul tasto 🏢 Ufficio (tenere premuto ~0,5 s) → voce 🗄 Archivio Ordini
- **Niente pulsante CASSA nel login**: l'accesso alla cassa è nascosto nel logo

### 🏢 Ufficio (Gestione Ordini)
**A cosa serve**: mettere i prezzi agli ordini in arrivo, gestire tutto il ciclo di vita degli ordini.
- Vede tutti gli ordini/bozze in arrivo
- **Modifica prezzi, sconti, verifica prezzi** (prezzo editabile **inline**, no tastierino)
- **Modifica righe** cliccando sui prezzi/qty/sconto
- **Scheda prodotto** cliccando sul nome articolo
- **Pallini stato prezzo**
- **Occhio 👁️** se qualcuno ha visto l'ordine (tooltip *"Visto da PAPA · 22:45"*)
  - Nel **banner dell'ordine** appare **solo se qualcuno l'ha visto** (12/10/2026)
- **Notifiche modali** al centro schermo quando arrivano nuovi ordini da altri utenti
- **Barra giorni settimanale**: Lun-Dom. Click singolo per resoconto, doppio click per tendina settimane scorse (`S. Lun`, `2° Mar`).
  - **Solo papa/mati/massi**: click sul giorno attivo → mostra `N ordini € X · N fatture € Y` (fatture separate)
  - **Paul**: i giorni sono cliccabili solo per filtrare, nessun totale
- **Ricerca** dentro gli articoli degli ordini (codice + descrizione), note, ecc.
- **Codice articolo** cliccabile per copiarlo negli appunti
- **Nota riga articolo** visibile in arancione con contorno nero sottile
- **Nota ordine** con editor placeholder/textarea/div giallo (stessa logica del banco)
- **Menu long press** sul tasto 🏭 Banco (tenere premuto ~0,5 s) → voce 🗄 Archivio Ordini (vedi 8.17)
  - **Allineata a destra** (12/10/2026)
  - **Anti-falso-blur**: `_pendingRefresh` blocca refresh durante edit mode
- Blocca/sblocca ordini
- Chiude ordine ("Fatto") → va in tab FATTI + **sync prezzi automatico**
- Sblocca ordini fatti → tab NUOVI + scroll automatico
- **🖨 Stampa** ordini (multi-selezione) — **esclude le fatture**
- **🖨 Stampa DDT** (se l'ordine è fattura) — **usa nuovo template definitivo**
- **📄 BOL.** in ogni ordine → apre client picker + conferma → crea fattura
- **📄 F** in header → apre popup per modificare il prossimo numero bolla
- **Pulsante 💰 Fornitori** in header → apre modale listini fornitori (USAG)
- **Pulsante 🗑 nei tab** (dopo 🟣 PRONTO) → cestino con contatore
- **Tab bar compatta**: 5 tab su una riga senza scroll

**Accesso**: TUTTI (papa, mati, massi, paul, cassa). Tutti possono modificare tutto.

### 💰 Modale Fornitori (12/10/2026)
- Si apre da **banco** (tab 💰) e **ufficio** (header 💰)
- **Tasti grandi colorati** per ogni fornitore (attualmente solo **USAG** rosso)
- Click su un fornitore → si apre la sua app in un iframe dentro la modale
- **Tasto ← Indietro** per tornare alla lista fornitori
- **USAG**: barra ricerca codice + **tasto 📋 Incolla** (legge appunti) → mostra descrizione, codice fornitore, prezzo ivato
- **Per aggiungere un fornitore**: basta aggiungere una riga all'array `FORNITORI` in `fornitori-modal.js` + creare il file HTML in `fornitori/`

### 📦 Modale Esauriti (Blocco 5)
- Apre dal tasto 📦 ESAUR.
- **Switch**: Cerca negli Esauriti / Cerca nel Catalogo.
- **Tasto 🛒 in carrello o anteprima**: tendina fornitori, popup Qty+Nota, marca l'articolo.
- **Due fonti**: Da carrello (riga) e da catalogo (nodo `esauriti/`).
- **Invio & Archivia**: salva in `esauritiArchivio/`, storico ultimi 5, stampa A4 e CSV.
- **Fornitori dinamici**: su Firebase, con modifica/elimina/aggiungi.

### 💰 Cassa (Scontrino)
**A cosa serve**: leggere l'ordine già fatto e **battere lo scontrino a mano** sul registratore di cassa fiscale fisico.
- **Lista COMPATTA**: card piccole (cliente, codice ordine, data, n° articoli, totale)
- **Dettaglio su click**: header con cliente + codice + data + n° articoli
- Righe con **BADGE QTY giallo** ben visibile + prezzo + **pallino stato prezzo** + totale riga
- **Codice articolo più grande e su una riga** (aggiornato 07/10)
- **Totale grande in basso**
- Pulsante **✅ FATTO** → l'ordine passa in tab FATTI + sync prezzi automatico
- Pulsante **🔓 Sblocca e modifica** → attiva edit mode locale (NON cambia stato Firebase)
- **Modalità edit**: badge qty e prezzo cliccabili → tastierino → salvataggio automatico **con refresh live**
- **Per ora**: scontrino battuto a mano sul registratore fiscale fisico

**Accesso**: TUTTI (chiunque può andare in cassa a battere uno scontrino).

### 🔄 Cambio interfaccia
Da qualsiasi interfaccia si può passare alle altre **senza ri-loggarsi**, tramite pulsante nell'header.
Il **logo RATTAZZI** è cliccabile → apre la Cassa.

### Condivisione
- Tutti vedono tutti i carrelli/ordini
- Nome di chi ha creato ogni ordine visibile
- **Emoji 👁️** quando qualcuno ha visto l'ordine (tooltip "Visto da X · HH:MM")
- **Icona ✏️** accanto al nome cliente quando `wasModified: true`
- **Codice ordine** (`Ordine #N - L`) visibile in banco/ufficio/cassa
- **Codice fattura** (`Fattura N · NOME CLIENTE`) visibile in banco/ufficio
- Pallini stato prezzo ovunque
- **Scheda prodotto** cliccabile da banco e ufficio
- **Cestino condiviso** tra banco e ufficio
- **Notifiche** modali colorate quando arrivano ordini da altri utenti

---

## 3. Utenti e Postazioni

| ID | Nome | Ruolo | Postazione default | Colore |
|---|---|---|---|---|
| papa | PAPA | Proprietario | Banco | Blu `#3b82f6` |
| mati | MATI | Proprietario | Banco | Verde `#22c55e` |
| massi | MASSI | Commesso | Banco | Giallo `#eab308` |
| poli | PAUL | Commesso | Banco | Rosso `#ef4444` |
| cassa | CASSA | Cassa | Ufficio | Verde `#22c55e` |

### 🔑 Regole di accesso
- **Autenticazione**: selezione utente (no password)
- **Sessione**: `localStorage` (chiave `ferapp_session`)
- **Postazione default**: dove l'utente viene reindirizzato al login
- **⚠️ IMPORTANTE**: TUTTI gli utenti possono accedere a TUTTE le interfacce (Banco, Ufficio, Cassa) e **modificare qualsiasi cosa**
- **Cambio interfaccia**: possibile da dentro l'app tramite pulsante nell'header, senza ri-loggarsi
- **Login CASSA**: il pulsante verde "CASSA" è stato **rimosso** dal login (l'utente `cassa` resta nel DB ma non è più mostrato)
- **Rinomina poli → paul (09/10/2026)**: `id` Firebase rimane `poli`, `name` visualizzato è `paul`. Ordini già creati con `createdBy: "poli"` continuano a funzionare

### 🎯 Postazioni contemporanee
- 2 postazioni Banco (magazzino)
- 2 postazioni Ufficio/Cassa
- Tutte le postazioni vedono gli stessi dati in tempo reale

---

## 4. Flusso di Lavoro

### Stati dell'ordine

| Stato | Banner | Chi lo imposta | Quando |
|---|---|---|---|
| `modifica` | nessuno | Banco (auto) | Carrello attivo non inviato |
| `bozza` | 🔵 Blu "In lavorazione" | Banco | Invia bozza, carrello resta aperto |
| `nuovo` | 🟡 Giallo "Nuovo" | Banco | Ordine diretto (con o senza prezzi) |
| `in_arrivo` | 🔴 Rosso "In arrivo" | Banco | Conferma dopo bozza |
| `fatto` | 🟢 Verde | Ufficio o Cassa | Chiude e blocca |
| `pronto` | 🟣 Viola | Ufficio | In attesa di direttive |
| `sbloccato` | 🟢 Verde | Ufficio o Banco | Riporta a modifica |

### 🏭 → 🏢 Flusso tipico — con bozza
1. Banco crea carrello, aggiunge articoli (anche senza prezzi)
2. **Bozza** → ufficio riceve notifica blu
3. **Alla prima bozza** viene generato il codice ordine `#N - L`
4. Ufficio mette prezzi **mentre** banco aggiunge
5. Banco preme **Conferma** → banner rosso "In arrivo"
6. Ufficio completa e preme **Fatto** → bloccato, va in tab FATTI
7. **Al "Fatto"** → sync automatico dei prezzi delle righe verso gli articoli

### 🏭 → 🏢 Flusso tipico — diretto (senza bozza)
1. Banco crea carrello con prezzi noti
2. **Conferma** → il codice ordine `#N - L` viene generato **anche se non è passato per UFF.**
3. Banner giallo "Nuovo" + notifica all'ufficio
4. Ufficio verifica e preme **Fatto**

### 🏢 → 💰 Flusso Cassa
1. Ufficio ha un ordine **in_arrivo** o **nuovo** (prezzi confermati)
2. Cliente arriva in cassa
3. **Cassa** vede la lista compatta → click su un ordine → dettaglio
4. Cassa **batte lo scontrino a mano** sul registratore fiscale
5. Cassa preme **FATTO** → l'ordine passa in tab FATTI + **sync prezzi**
6. L'ordine **sparisce dalla vista Cassa**
7. L'ordine **resta visibile in Ufficio** nella tab FATTI

### 💰→📄 Flusso Fatturazione (Blocco 7)
1. Ordine pronto (in qualsiasi stato tranne già fatturato)
2. **Banco**: premi **📄 BOL.** → si apre selettore clienti → confermi → fattura creata → il tasto diventa **🖨 Stampa DDT**
3. **Ufficio**: premi **📄 BOL.** → si apre client picker → scegli cliente → confermi → fattura creata → il tasto diventa **🖨 Stampa DDT**
4. **Numerazione atomica** (`runTransaction`): zero duplicati anche con 2 postazioni in contemporanea
5. **🖨 Stampa DDT** → apre anteprima di stampa con **nuovo template DDT definitivo** (12/10/2026):
   - File template HTML compilabile: `templates/ddt-template.html`
   - Modulo `print-ddt.js` riempie tutti i campi
   - **Auto-fit font** (margine sicurezza 8%) per testi lunghi
   - Stampa in **iframe isolato** (mai pagina bianca)
6. Il numero fattura rimane fisso anche se modifichi l'ordine dopo
7. **Stampa senza numero**: se il flag nel Tasto F è attivo, il numero DDT è vuoto. I prezzi a `0,00` non vengono stampati.

### 🔓 Flusso "Sblocca e modifica"
1. Un ordine `fatto` non è più modificabile
2. Per modificarlo, si preme **Sblocca e modifica** (da Ufficio, Banco o Cassa)
3. Lo stato passa a `sbloccato`, `isLocked: false`
4. Se modificato (qty/prezzo/sconto) → `wasModified: true` → icona ✏️ appare accanto al nome cliente (permanente)
5. Per richiudere, si preme di nuovo **Fatto** → `isLocked: true`, stato `fatto`
6. **Da Ufficio**: il tab passa automaticamente a NUOVI + scroll sull'ordine
7. **Da Cassa**: la modifica è locale (edit mode), NON cambia lo stato Firebase

### 📦 Flusso Esauriti (Blocco 5)
1. Da carrello (🛒), da anteprima ordine (🛒) o da catalogo (🛒) → scegli fornitore → popup Qty/Nota.
2. L'articolo appare con "📦 ESAURITO" e bordo colorato (se da carrello).
3. Nella modale Esauriti, selezioni il fornitore → **Invia & Archivia**.
4. Salva in `esauritiArchivio/`, scollega dal carrello. Storico ultimi 5 con Stampa A4 e CSV.

### 💰 Consultazione Listini Fornitori (nuovo 12/10/2026)
1. Da **banco** premi tab **💰** oppure da **ufficio** premi **💰 Fornitori** nell'header
2. Si apre **modale a schermo intero** con tasti grandi per ogni fornitore
3. Click su **USAG** → si apre la sua app dentro la modale (iframe)
4. Cerchi per codice gestionale → vedi descrizione, codice fornitore, prezzo di vendita ivato
5. **Tasto 📋 Incolla** per copiare velocemente il codice dagli appunti (attivo su PC e mobile, con popup "Consenti" su Safari/iOS)
6. **← Indietro** per tornare alla lista fornitori, **✕** per chiudere tutto
7. ⚠️ **Non è integrata con il carrello** — il prezzo va ricopiato manualmente

### 🌙 Reset mezzanotte
- **Contatore ordini** (`counters/orderNumber`) → si resetta al primo ordine del nuovo giorno
- **Contatore fattura** (`counters/invoiceNumber`) → **NON si resetta** (progressivo perpetuo)
- **Tendina banco** → si "pulisce" da sola con il filtro `isVisibleInDropdown` (ordini vecchi visibili solo se `modifica`/`bozza`)
- **⚠️ Reset "carrelli modifica → nuovo"**: mai implementato. Con il nuovo filtro giorni, non è più prioritario

### 🗑 Cestino (aggiornato 06/10/2026)
- **Cestino condiviso** tra banco e ufficio (`trash/carts/`)
- Ordini eliminati da **Carrello** o **Ordini** → cestino
- Azioni: **Ripristina** / **Elimina definitivamente**
- **Banco, stato `modifica`** → cestina
- **Banco, altri stati** → NON cestina, solo nuovo carrello
- **Ufficio** → cestina sempre
- **Svuotamento automatico al boot**:
  - Cestino banco → 1 volta al giorno
  - Cestino ufficio → la domenica

### 📅 Barra giorni settimanale (aggiornata 19-20/10/2026)
- Sotto i tab `NUOVI / FATTI / TUTTI / PRONTO`
- **7 giorni fissi**: `Lun. · Mar. · Mer. · Gio. · Ven. · Sab. · D.`
- **Click su un giorno** → filtra gli ordini di quel giorno
- **Doppio click** (o doppio tocco veloce) → apre la tendina delle settimane scorse (`Questa sett.`, `S. Lun`, `2° Mar`, fino a `4°`).
- **Contatori dinamici** in base al tab attivo (Nuovi, Fatti, Tutti).
- **Permessi**: solo `papa`/`mati`/`massi` vedono i totali (click sul giorno attivo).

### 🗂 Vista completa tendina banco (aggiornata 19-20/10/2026)
- Nella modale tendina, il titolo è un pulsante cliccabile:
  - `📋 ORDINI DI OGGI` → vista normale (oggi + vecchi aperti)
  - Click → `📋 TUTTI GLI ORDINI` → mostra tutti gli ordini raggruppati per giorno.
- Include la **barra settimanale navigabile** (Lun-Dom) con tendina per le settimane passate.

---

## 5. Architettura Tecnica

### Pattern
UI (View + Component) → Controller → Domain Service → Data Repository → Firebase / IndexedDB

### Regole d'oro
1. UI non chiama mai Firebase direttamente
2. Ogni repository è l'unico punto di contatto con un nodo
3. **Scritture sempre atomiche** su path specifici
4. Mai riscrivere l'intero carrello
5. Transazioni per read-modify-write (`runTransaction` per numerazione fatture e invio ordini)
6. **Cache Locale (Stale-While-Revalidate)**: IndexedDB mostra i dati istantaneamente, poi Firebase aggiorna in background.

---

## 6. Modello Dati Firebase

```text
ferr-app-5e277-default-rtdb/
│
├── users/{userId}/ (name, role, color, postazione)
│
├── clients/{nome_legacyId}/ (name, address, city, province, legacyId, discountPct)
│
├── meta/clients/, meta/articles/, meta/lastArchiveDate (data ultima auto-archiviazione)
│
├── articles/{articleKey}/
│   ├── code, codeNorm, type, group, hasSpecial
│   ├── description, descriptionLower, unit, stock, inventoried
│   ├── basePrice, totU, mtRot, kgPerUm, priceVerified, priceLastChangedAt
│   ├── supplier, supplierCode, category, marca, position, specs
│   ├── priceHistory/{0..4}, scaglioni[], correlati[], searchTokens[]
│   └── updatedAt
│
├── activeCarts/{cartId}/
│   ├── meta/
│   │   ├── clientId, clientName, status
│   │   ├── createdBy, createdByName, createdAt (serverTimestamp), updatedAt
│   │   ├── sentAt (serverTimestamp — ora di invio, vedi sezione 14)
│   │   ├── lineCount, totals { subtotal, discount, grandTotal }, note
│   │   ├── seenBy { userId: timestamp }
│   │   ├── isLocked, wasModified
│   │   ├── orderNumber, orderCode
│   │   ├── invoiceNumber, invoiceDate
│   └── lines/{lineId}/
│       ├── articleId, code, description, unit, qty, basePrice, unitPrice
│       ├── discountPct, discountAmount, lineTotal
│       ├── totU, mtRot, kgPerUm, kgTotal, mtTotal, h, l
│       ├── forbiciState, scampoloPct, scaglioneApplied
│       ├── isRemnant, isReturn, originalOrderId, isOrdered, supplier, supplierColor
│       ├── note, addedBy, addedByName, addedAt, updatedAt
│       ├── esauritoFornitore { id, nome, colore }, esauritoQty, esauritoNote
│
├── trash/carts/{cartId}/ (meta, lines, trashedAt, trashedBy, source)
│
├── archivedCarts/{cartId}/ (meta, lines — ordini `fatto` > 35 giorni spostati da activeCarts, vedi 8.17)
│
├── esauriti/{autoId}/ (Da catalogo)
│   ├── fornitoreId, fornitoreNome, fornitoreColore
│   ├── articleId, code, supplierCode, description, unit, price
│   └── qty, note, addedAt, addedBy { id, name }
│
├── esauritiArchivio/{archiveId}/
│   ├── fornitoreId, fornitoreNome, fornitoreColore
│   ├── dataArchiviazione, note, archiviatoDa { id, name }, articoliCount
│   └── articoli/{autoId}/ { code, supplierCode, description, note, qty, unit, price }
│
├── config/fornitori/{fornitoreId}/ (nome, colore)
├── config/impostazioni/stampaSenzaNumero (bool)
│
└── counters/
    ├── orderNumber, lastResetDate
    ├── invoiceNumber (progressivo perpetuo, parte da 2000)
    ├── lastMidnightReset, lastTrashBancoReset, lastTrashUfficioReset
7. Sincronizzazione e Concorrenza
Regola d'oro
Mai riscrivere l'intero carrello o l'intera riga. Sempre scritture atomiche su path specifici.

Azione	Path	Tipo
Banco aggiunge riga	lines/{nuovoId}	set()
Ufficio modifica prezzo	lines/{id}/unitPrice	update()
Magazzino modifica qty	lines/{id}/qty	update() o runTransaction()
Cambio sconto	lines/{id}/discountPct	update()
Cambio stato	meta/status	update()
Blocco/sblocco	meta/isLocked	update() via updateLineLock
Marca "modificato"	meta/wasModified	update() via markCartAsModified
Codice ordine	meta/orderNumber + meta/orderCode	update() via generateOrderCode
Numero fattura	meta/invoiceNumber	update() via saveInvoiceToCart
Contatore fatture	counters/invoiceNumber	runTransaction()
Cestinamento	trash/carts/{id} + remove	set() + remove()
Ripristino	activeCarts/{id} + remove	set() + remove()
Archiviazione automatica	archivedCarts/{id} + remove activeCarts/{id}	set() a blocchi da 500 + remove()
Data ultima archiviazione	meta/lastArchiveDate	set() (max 1 volta al giorno)
Occhio 👁️	meta/seenBy/{userId}	update() via writeSeenBy
Totali	meta/totals	update() con delta

🛡️ Sicurezza Invio Ordini (Aggiornato 28/10/2026)
- **Causa del Bug "Ordine Sparito":** L'app usava `createdAt` (creazione carrello) per filtrare gli ordini. I carrelli aperti da giorni facevano sparire gli ordini nuovi.
- **Soluzione Definitiva:** Introdotto `sentAt` (ora di invio) e la funzione `getOrderTimestamp(meta)` per filtrare e ordinare ovunque. Il fix è attivo su Banco, Ufficio e Cassa.
- **Falsi allarmi scartati:** I problemi di DNS/WebSocket (ERR_NAME_NOT_RESOLVED) erano errori innocui degli iframe. Non c'è bisogno di forzare long-polling.
- **Timestamp:** Usiamo `serverTimestamp()` per `updatedAt` e `sentAt`. `safeTs` rimane come rete di sicurezza per i dati vecchi.

🎫 Numerazione fatture atomica
generateInvoiceNumber() usa runTransaction → zero duplicati.

Se annulli prima di confermare, il numero non si "brucia".

👁️ Eye Emoji (Blocco 4)
writeSeenBy(cartId, userId) in cart-repository.js.

Scritto solo dall'ufficio. Mostrato a tutti.

Tooltip: "Visto da PAPA · 22:45".

🛡️ Guardie anti-loop
scheduleTotalsSync() usa _lastSyncedKey per non riscrivere totali identici.

🔔 Notifiche (Blocco 4)
Modale centrale, colori per stato, beep, notifica nativa.

---

## 8. Funzionalità Dettagliate

### 8.1 Tab Carrello (Magazzino)

#### Ricerca articoli (aggiornata 12/10/2026)
- Cache locale (~19.348 articoli) caricata istantaneamente da IndexedDB.
- **2 tasti modalità** in alto: `🔢 CODICE` (giallo) e `🔤 NOME` (nero)
- **Modalità CODICE**:
  - Tastierino numerico inline, **fisso in basso** (`position: fixed; bottom: 0`)
  - Risultati live **sopra** al tastierino
  - Match esatto su 1 codice → aggiunge diretto
  - Tap fuori → chiude tutta la ricerca
- **Modalità NOME**:
  - Barra di ricerca + **tastiera iPhone/Android automatica**
  - Focus sincrono (necessario per iOS)
  - Risultati live con debounce 150ms
- **Tap fuori dal tastierino** (solo in modalità CODICE) → chiude ricerca
- **In modalità nome**: la barra resta aperta, dopo aggiunta articolo si svuota e il focus torna per ricerca multipla veloce
- Max 20 risultati

#### Riga carrello (aggiornata 12/10/2026)
- **Colori righe stabili** — 10 sfondi trasparenti (`clr-0`..`clr-9`) assegnati con **hash dell'ID riga** (non cambiano quando aggiungi altri articoli)
- Ordine in banco: articolo nuovo va **in cima** (`addedAt` desc); modifica qty NON lo fa risalire
- **Codice articolo cliccabile** (`cart-line-code-toggle`) → mostra/nasconde tasti azione
- **Tasti azione nascosti di default** (`[hidden]`)
- **Stato tasti aperto persistente** (`_openActionsLines` Set) → non si chiudono al re-render
- **Nome articolo cliccabile** → apre **Scheda Prodotto**
- **Pallino stato prezzo** accanto al prezzo
- **Per articoli PZ**: 1 riquadro `PREZZO`
- **Per articoli KG/MT**: qty + select unità + prezzo inline + totale · `PREZZO BASE [€]`
- **Per articoli MQ**: come KG/MT + riga `H [__] × L [__]` → calcola automaticamente `qty = H × L`
- **Con sconto attivo**: prezzo e totale a **3 righe** (pieno barrato / nuovo giallo / sconto rosso)
- Sconto % manuale (pulsante `%`)
- **Ciclo forbici**: neutro → scampolo → rotolo → scaglionato → neutro
  - **SCAMPOLO**: applica automaticamente sconto **30%** (`scampoloPct`); il tasto `%` diventa un pulsante con il valore 30 + simbolo `%` + importo sconto rosso
  - **ROTOLO**: rimuove lo sconto e mette solo flag visivo
  - **SCAGLIONATO**: solo stato visivo (auto-apply in Blocco 10)
  - **NEUTRO**: rimuove tutti gli sconti
- Note riga (modale nativa con `prompt()`)
- Ordina da fornitore (dropdown — Blocco 5) → ora apre la tendina fornitori in linea
- **Esauriti**: Se l'articolo è stato marcato come esaurito, mostra un bordo colorato del fornitore + la scritta `📦 ESAURITO · nomefornitore` sotto il codice.
- Elimina riga

#### Nota ordine in banco (aggiornata 12/10/2026)
- **Nota vuota** → textarea con placeholder
- **INVIO** → salva e diventa **div giallo** (non corsivo)
- **Shift+Invio** → va a capo senza salvare
- **Click sul div giallo** → torna textarea, cursore alla fine
- **🆕 Anti-falso-blur (12/10)**: cattura `noteState` (value + selection) **sempre se `_orderNoteEditMode`**, anche se il focus è perso per 1 frame (es. re-render Firebase). Ripristina cursore **solo se `wasFocused`** era `true`.

#### Calcolatore taglio/peso (FIX 04/10/2026)
- Formula: `kg = metri * (totU / mtRot)`, `prezzo = kg * basePrice`
- Apre modale con input metri, output prezzo+peso live
- "Applica" salva:
  - `qty = result.kg` (peso)
  - `unitPrice = line.basePrice` (invariato, €/kg)
  - `mtTotal = result.meters` (annotazione)
  - `kgTotal = result.kg` (annotazione)
- Legge `totU`/`mtRot` dalla **cache articolo**

#### Scaglioni
- Salvati nella **scheda prodotto**: `[{ qty, pct }, ...]`
- **Auto-apply** quando la qty raggiunge lo scaglione (Blocco 10, da fare)
- Visibile come **badge sconto** sulla riga

#### Cliente
- **Cliente picker** con ~3.651 clienti reali importati
- Ricerca intelligente con debounce (vedi 8.15): ignora maiuscole/accenti, cerca in nome, città, indirizzo e codice cliente, per parole separate
- Creazione al volo
- "Cliente 1" generico
- Salva su `meta.clientId` + `meta.clientName`
- Tasto 👤 CAMBIA nell'header ordine: visibile solo dopo la creazione della fattura (vedi 8.13)

#### Riepilogo ordine v2 (08-09/10/2026)
- Modale stile vecchia app
- **Header**: `Cliente 1` + counter `N/M` giallo + X
- **Box TOTALE ORDINE** grande in alto (giallo)
- **Righe**: codice giallo + nome + `€ 10,00 x 1 pz = € 10,00` a destra
- **Verde scuro** quando spuntata
- **Footer**: `↺ Reset spunte` (bordo giallo) + `Chiudi` (giallo pieno)
- **Chiudi** → conferma solo se hai spuntato **tutto**, altrimenti chiude e basta
- **Memoria spunte** (`savedCheckedByLineId`): chiudendo e riaprendo, le spunte restano
- Reset spunte → pulisce anche la memoria
- **File**: `js/ui/components/summary-modal.js`

#### Confronta Articoli (Blocco 2B.4)
- Modale isolata, 2 slot
- Pesca dal carrello o catalogo
- Non tocca il carrello

#### Azioni finali (barra in basso)
- **BOL.** → crea fattura / Stampa DDT (se già fatturato). Ora apre sempre il client picker.
- **RIEP.** → riepilogo ordine
- **UFF.** → bozza all'ufficio (genera codice ordine se prima volta)
- **CONFERMA** → chiude carrello (genera codice ordine **anche senza bozza**)
- **🗑** → cestina carrello corrente (solo se `modifica`)
- **Layout**: bottoni con icona sopra + label sotto, tutto in **una riga fissa senza scroll**
- **Colori**: BOL viola · RIEP giallo · UFF blu · CONFERMA verde · cestino rosso
- **File**: `banco.html`, `banco.css` (`.bb-btn`, `.bb-bol`, `.bb-riep`, `.bb-uff`, `.bb-conf`, `.bb-trash`)

#### Tasto "+ NUOVO" in alto a sinistra (07/10/2026)
- Click → conferma → il carrello attuale **resta in sospeso** con stato `modifica`
- Viene creato un nuovo carrello vuoto
- Il vecchio è visibile nella tendina 📋 ORDINI
- Se carrello vuoto → toast informativo

#### Cestino banco (Blocco 8)
- Tab **🗑** in alto con contatore
- Modale con lista ordini cestinati
- **♻️ Ripristina** + **❌ Elimina**

#### Tendina Ordini (aggiornata 19-20/10/2026)
- Pulsante **📋 ORDINI** nell'header con contatore
- **Vista normale** (default): ordini di oggi + ordini vecchi con `modifica`/`bozza`
- **Vista completa**: click sul pulsante toggle nella modale → `📋 TUTTI GLI ORDINI` (giallo)
  - Mostra **tutti** gli ordini (tutti gli utenti, tutti gli stati)
  - Raggruppati per giorno: OGGI · IERI · dd-mm-yyyy
  - Header giorno in giallo con sfondo
- **Ogni riga** mostra:
  - Icona stato (✏️ 🔵 ✅ 🟣 🔓)
  - Nome cliente / `Ordine #N - L` / `Fattura N · NOME`
  - **Anteprima articoli** (max 2 descrizioni, poi `, +N`)
  - **👁️** accanto al nome se qualcuno ha visto l'ordine
  - Ora · N art.
  - Totale
- **Filtro visibilità** (`isVisibleInDropdown`):
  - Carrelli vuoti → **NON mostrati**
  - Ordini di oggi → sempre visibili
  - Ordini vecchi → solo se `modifica` o `bozza`
- Chiude: click sfondo scuro o Esc

#### Vista dettaglio ordine in banco (Blocco 3.5-bis — aggiornata 19-20/10/2026)
- Modale con banner colorato, righe readonly, totale, azioni
- Pulsanti: **🔓 Sblocca e modifica** · **📋 Ordini** · **🗑** · **🖨 Stampa DDT**
- **🖨 Stampa DDT**:
  - Se l'ordine **è fatturato** → usa **nuovo template DDT definitivo** (`printDDT`)
  - Se l'ordine **non è fatturato** → vecchia stampa lista ordini (`printOrders`)
- **👁️ Occhio condizionale**: nel banner appare **solo se qualcuno l'ha visto** (con tooltip)
- **🛒 Tasto Esaurito**: accanto a ogni articolo c'è il tasto 🛒 che apre la tendina fornitori + popup Qty/Nota per aggiungere l'articolo agli esauriti senza sbloccare l'ordine.
- 🗑 → cestina solo se `modifica`

#### Tasto F (header banco)
- Piccolo pulsante **📄 F** accanto a "🏢 Ufficio"
- Click → apre popup per numero bolla + checkbox "Stampa senza numero".

#### Icona stato cliente
- ✏️ se `status === "modifica"` **oppure** `wasModified === true`
- 🔵 se `status === "bozza"`

#### Tab bar (aggiornata 19-20/10/2026)
- **Niente scroll orizzontale** → `overflow: hidden`, `gap: 4px`
- **5 tab**: `+ NUOVO | 📦 ESAUR. | 💰 | 📋 ORDINI N | 🗑 N`
- Font 0.68rem, padding 6px 4px, badge count 0.6rem

---

### 8.2 Tab Ordini (Ufficio)

#### Filtri
- Tab: **🟡 NUOVI** / **🟢 FATTI** / **📋 TUTTI** / **🟣 PRONTO** / **🗑 N**
- **Barra giorni settimanale**: Lun-Dom. 
  - Click su un giorno → filtra gli ordini di quel giorno.
  - Click di nuovo sul giorno attivo → mostra il riassunto `N ordini € X · N fatture € Y`.
  - Doppio click/long press → apre tendina delle 4 settimane precedenti (`S. Lun`, `2° Mar`, ecc.).
  - Contatori dinamici in base al tab.
- Ricerca globale: cerca anche **dentro gli articoli** (codice + descrizione), note, ecc.

#### Vista ordine
- Righe con prezzi modificabili (se non bloccato)
- **Codice articolo giallo** monospace, cliccabile per **copiare negli appunti**
- **Nota riga articolo** sotto il codice, in **arancione** con contorno nero attorno alle lettere
- Pulsanti principali: **✅ Fatto** · **📋 Pronto** · **🗑 Elimina**
- Pulsanti secondari: **🖨 Stampa** (esclude le fatture) · **📋 Pronto** · **🗑 Elimina**
- Pulsante **📄 BOL.** (sparisce se già fatturato)
- **Nota ordine** con stessa logica del banco: placeholder `📝 Nota` compatto quando vuota → textarea → div giallo (INVIO o click fuori salva)
  - **Allineata a destra**
  - **Anti-falso-blur**: `_pendingRefresh` blocca refresh durante edit mode; refresh al close
- **🖨 Stampa DDT** → usa **nuovo template definitivo**

#### Azioni sblocco (Blocco 3.5-bis)
- Click **🔓 Sblocca e modifica** → stato `sbloccato` + `isLocked: false`
- **Cambio automatico tab a NUOVI** + scroll all'ordine

#### Modifica righe
- Click su **prezzo** → **input inline** (no tastierino) → Invio/blur salva, Esc annulla
- Click su **qty** → tastierino → salva
- Click su **badge sconto** → tastierino % → salva
- Click sul **nome articolo** → **Scheda Prodotto**
- Dopo ogni modifica: `markCartAsModified(orderId)` (scrive solo se `sbloccato`)

#### Tasto BOL in ufficio (Blocco 7)
- Click → client picker → conferma nativa → crea fattura
- Il tasto diventa **🖨 Stampa DDT**

#### Tasto F in ufficio
- Apre popup numero bolla + checkbox "Stampa senza numero".

#### Sync prezzi al "Fatto" (Blocco 2B.7)
- `syncOrderPricesToArticles(orderId)` prima di aggiornare stato a `fatto`
- Aggiorna `basePrice`, `priceLastChangedAt`, `priceVerified` se diverso

#### Notifiche in ufficio (Blocco 4)
- **Modale centrale** con sfondo scuro
- **Colori**: giallo/blu/rosso
- **Beep** + **notifica nativa PC**
- Click **Vai agli Ordini** → scroll + flash + scrive `seenBy`

#### Cestino ufficio (Blocco 8)
- **Pulsante 🗑 nei tab** (dopo 🟣 PRONTO)
- **Stretto** (`flex: 0 0 42px`, font count 0.55rem)
- Apre modale con lista ordini cestinati

#### Tasto 💰 Fornitori
- Nell'**header** (`💰 Fornitori`)
- Click → apre modale fornitori (`openFornitoriModal()`)

---

### 8.3 Scheda Prodotto (Modale) — COMPLETATA (04/10/2026)

#### Come si apre (2 modi)
1. Click sul **nome articolo** nel carrello (banco)
2. Click sul **nome articolo** nell'ordine (ufficio)

#### Contenuto
- DESCRIZIONE, COD. FORN., MIO COD. (readonly)
- PREZZO + pallino verifica
- PRZ. VECCHIO (5 prezzi FIFO: data + sorgente)
- ACQ., SPECIFICHE TECNICHE
- QUANTITÀ, UNITÀ (PZ/KG/MT/MQ), SCORTA MIN.
- TOT.U, MT.ROT, PESO PER UNITÀ (solo KG/MT/MQ)
- CORRELATI, SCAGLIONI (tendine)
- Pulsanti: **❌ Annulla** · **💾 Salva**

#### Regole dinamiche
- TOT.U / MT.ROT / PESO visibili **solo** per KG/MT/MQ
- Se TOT.U o MT.ROT cambiano → ricalcola `kgPerUm = totU / mtRot`

#### Salvataggio
- Se cambia prezzo → vecchio in storico (max 5) + `priceLastChangedAt = now` + `priceVerified = true`
- Aggiorna cache locale con `updateArticleInCache`
- Se aperta su ordine in `modifica`/`sbloccato` → aggiorna riga carrello
- Se aperta su ordine inviato → **NON** aggiorna la riga

#### File
- `assets/css/product-card.css`
- `js/ui/components/product-card.js`

---

### 8.4 Barra Ricerca Generica (nel Logo) — FUTURA (Blocco 2B.8)

> ⚠️ **NOTA**: Attualmente il click sul logo apre la **Cassa**. La ricerca generica è prevista nel Blocco 2B.8.

#### 3 Tab
1. **ARTICOLI**: cerca → click → scheda prodotto
2. **CLIENTI**: cerca → click → ordine cliente
3. **ORDINI**: cerca → click → ordine

---

### 8.5 Import Dati (Pagina con Tab)

#### Tab ARTICOLI
- File `.txt` pipe-delimited
- Formato: `|indice|tipo|codice|gruppo|spec|descrizione|UM|giacenza|inv|`
- Blocchi da 500, progress bar
- Se l'articolo esiste già aggiorna SOLO codice/descrizione/token di ricerca: prezzi e giacenze non vengono toccati (vedi 8.14)

#### Tab CLIENTI (Blocco 5A)
- File `.txt` `chiave='valore'#chiave='valore'`
- Parser: `parseClientsFile(text)` in `file-parser.js`
- Importati: **~3.651 clienti**
- L'import svuota prima il nodo `clients`; chiave cliente = `nome_legacyId`; nome = `RagioneSociale` (vedi 8.14)

---

### 8.6 Pallini Stato Prezzo (Blocco 2B.7)

| Pallino | Colore | Significato |
|---|---|---|
| ⚪ | Grigio | Prezzo mai verificato |
| 🟢 | Verde | Verificato 0-1 mese |
| 🟡 | Giallo | 1-3 mesi |
| 🟠 | Arancione | 3-6 mesi |
| 🔴 | Rosso | 6-12 mesi |
| 🟣 | Viola | 12+ mesi |

Le soglie sono calcolate in periodi di 30 giorni: verde 0–29 giorni, giallo 30–89, arancione 90–179, rosso 180–359, viola da 360 giorni.
Il conteggio usa `priceLastChangedAt` e riparte quando viene modificato il prezzo dell'articolo; una vendita allo stesso prezzo non lo azzera. Il grigio resta finché mancano la verifica (`priceVerified`) o una data valida.

Dal 29/11/2026 il tooltip mostra i giorni interi trascorsi e la data e ora dell'ultima modifica, per esempio: `Ultima modifica prezzo: 17 giorni fa (12/11/2026, 10:35) — verificato di recente`. Sotto le 24 ore mostra `meno di un giorno fa`. La scheda prodotto usa la stessa logica condivisa di banco, ufficio e cassa.

#### Dove
- Carrello banco
- Righe ordine ufficio
- Righe dettaglio cassa
- Scheda prodotto

---

### 8.7 Template DDT ✅ DEFINITIVO (dal 12/10/2026)

> ✅ **AGGIORNATO 12/10/2026**: Il template DDT è ora **definitivo**. È il file HTML compilabile fornito dall'utente, identico all'originale cartaceo.

#### File
- **Template HTML**: `templates/ddt-template.html` (immagine scansita del DDT cartaceo + input posizionati in %)
- **Modulo logica**: `js/ui/components/print-ddt.js`
- **Vecchio template** (`print-invoice.js` + `invoice.css`): **rimasto come fallback** ma **non usato dal flusso principale**

#### API pubblica
```js
import { printDDT } from '../components/print-ddt.js';

printDDT({
  cart: { meta, lines },       // obbligatorio
  invoiceNumber: 1234,          // opzionale (default: meta.invoiceNumber)
  client: { name, address, city, province }  // opzionale (se manca, scarica da Firebase via meta.clientId)
});
Come riempie il template
Header: doc_numero (= numero DDT), doc_data (data oggi), ditta (nome cliente), residenza (= "CITTÀ (PV) VIA CIVICO"), data_inizio (data), ora_inizio (ora), cb_vendita (spuntato), cb_cessionario (spuntato, dal 09/11/2026)

Stampa senza numero: Se il flag in config/impostazioni/stampaSenzaNumero è true, il campo doc_numero viene lasciato vuoto.

Luogo di destinazione: VUOTO (comune/via/n.)

Footer: annotazioni = meta.note

Righe articoli: 23 righe rN_*, ordinate per addedAt DESC

rN_codici = codice

rN_descrizione = descrizione

rN_extra = prezzo unitario (unitPrice ?? basePrice). Se il prezzo è 0,00, il campo viene lasciato vuoto.

rN_um = unità (maiuscola)

rN_quantita = qty formattata

rN_prezzo = VUOTO (lo compila un altro programma)

Auto-fit font
Misura con span invisibile (dipende dal font di sistema)

Riduce il font di 0.5px alla volta finché il testo sta nel riquadro

Margine di sicurezza 8% (min 10px) → compatibile Windows 8/10/11

Esprime il font risultante in cqw

Stampa
Iframe isolato con srcdoc — mai pagina bianca

Doppia copia (09/11/2026): il documento HTML viene duplicato con page-break-before: always → con Copie: 1 escono due fogli (cedente + cessionario)

iframe.contentWindow.print() dopo 400ms

CSS @media print agisce solo dentro l'iframe

8.8 Gestione Esauriti (Blocco 5 — Sessione 14-15/10)
Tasto 📦 ESAUR. in banco
Aggiunto in alto, grande quanto + NUOVO

Apre la modale Esauriti a tutto schermo.

Tendina fornitori dal carrello / anteprima
Il tasto 🛒 apre una tendina fornitori sotto al tasto premuto.

7 fornitori di default: usag, as, vm, EuroBit, Maestri, AirCom, sabart.

Popup Qty + Nota
Dopo aver scelto il fornitore, si apre un popup con Quantità e Nota (opzionali).

Conferma → l'articolo resta nel carrello, mostra scritta "📦 ESAURITO" + bordo colorato.

Dalla modale Catalogo, l'articolo va nel nodo esauriti/ (non tocca il carrello).

Modale Esauriti
Switch: 📦 Cerca negli Esauriti / 🔍 Cerca nel Catalogo.

Lista raggruppata per data (Oggi, Ieri, dd mese).

Click item → espande. Doppio click → menu Modifica/Elimina.

Due fonti: Da carrello (riga) e da catalogo (nodo esauriti/).

Invia & Archivia: Salva in esauritiArchivio/, scollega dal carrello. Storico ultimi 5. Stampa A4 + CSV.

Gestione Fornitori: Dinamici su Firebase, con aggiungi/modifica/elimina.

Ricerca estesa: Cerca anche negli archivi completi.

Data/Ora/Autore: Su ogni riga esaurito.

8.9 Cassa (Scontrino) — aggiornato 07/10/2026
Vista LISTA
Card piccole: cliente / Ordine #N - L · stato + codice · N° articoli + data · totale giallo

Border-left colorato per stato

Vista DETTAGLIO
Pulsante ← per tornare alla lista

Header cliente + #xxxxxx · data · N articoli

Righe: n° riga + descrizione · codice articolo giallo più grande e no a capo · BADGE QTY GIALLO · prezzo · pallino · totale

Totale grande in basso

Pulsante 🔓 Sblocca e modifica + ✅ FATTO

Modalità EDIT
Default sola lettura

🔓 Sblocca e modifica → edit mode locale (NON cambia stato Firebase):

Pulsante diventa 🔒 Blocca modifiche (giallo)

Badge qty e prezzo cliccabili → tastierino → salvataggio automatico

Refresh live + ricalcolo totale automatico

⚠️ IMPORTANTE: l'edit mode è locale, NON cambia lo stato Firebase

File
cassa.html, js/ui/controllers/cassa-controller.js, js/ui/views/cassa-view.js, assets/css/cassa.css

8.10 Consultazione Listini Fornitori (nuovo 12/10/2026)
Cosa fa
Modale a schermo intero con tasti grandi per ogni fornitore

Click su un fornitore → si apre la sua app dentro la modale (iframe)

Pulsante ← Indietro per tornare alla lista

File
Modulo: js/ui/components/fornitori-modal.js

App USAG: fornitori/usag.html (file di terzi, 716 articoli)

App USAG
716 articoli in costante DATA (codice gestionale → [descrizione, prezzo ivato, affidabilità, codice fornitore])

Barra ricerca codice + tasto 📋 Incolla (legge navigator.clipboard)

Mostra: descrizione, codice fornitore, prezzo di vendita ivato

Tasto 📋 attivo su PC e mobile (su Safari/iOS chiede "Consenti" al primo utilizzo)

Dove si apre
Banco: tab 💰 nella tab bar

Ufficio: pulsante 💰 Fornitori nell'header

⚠️ Attenzione: L'app USAG contiene prezzi di vendita ivati e codici fornitore → NON pubblicare su GitHub Pages pubblico. Uso interno (Live Server / rete locale).

### 8.11 Gestione Resi (Sessione 28/10/2026)
- **Tasto "R" (Toggle):** In banco, accanto al ciclo forbici.
- **Comportamento:** Se attivato, il prezzo diventa negativo, il colore diventa rosso e appare il badge "RESO".
- **Note:** Le note dell'articolo appaiono affiancate al badge RESO.
- **Logica matematica:** Gestita in `computeLine` e `computeTotals` (cart-service.js) con `Math.abs` per evitare doppi meno visivi.
- **Stampa:** La stampa ordini mostra il reso (segno meno e testo rosso). Il DDT ignora il reso.
- **File toccati:** `cart-service.js`, `banco-controller.js`, `banco.css`, `ufficio-view.js`, `cassa-view.js`, `print-orders-modal.js`.

### 8.12 Note Articoli in Stampa Ordini (Sessione 28/10/2026)
- Le note delle righe articolo (es. "Reso - Rotto") ora appaiono nella stampa multi-ordine sotto il codice articolo, in arancione corsivo.
- File toccato: `print-orders-modal.js` e `print.css`.

### 8.13 Anteprima Ordine ridisegnata e Migliorie UI Banco (Sessioni 28/10 e 02/11/2026)

#### Migliorie 28/10/2026
- **Nomi articoli lunghi:** cliccando sul nome nell'anteprima ordine (Banco) il testo va a capo invece di essere tagliato.
- **Codice articolo:** reso più grande (13px), in grassetto e giallo per una lettura più rapida.

#### Nuova Anteprima Ordini (tendina Banco) — 02/11/2026
La modale che si apre cliccando su un ordine nella tendina del Banco è stata completamente ridisegnata:
- **Dimensioni:** occupa il 90% dello schermo per dare più spazio agli articoli.
- **Banner in alto:** mostra lo stato dell'ordine (pallino colorato 🟡 NUOVI / 🟢 FATTI / 🟣 PRONTI) e il nome di chi lo ha creato.
- **Frecce di navigazione (⬅️ ➡️):** passano all'ordine precedente o successivo senza chiudere la modale. Scorrono la lista esattamente come la si vede nella tendina.
- **Tasti rapidi in basso:**
  - `🟢 Fatto / 🟡 Riapri`: tasto dinamico. Se l'ordine è nei nuovi diventa "Fatto" (verde); se è nei fatti diventa "Riapri" (giallo) per riportarlo nei nuovi.
  - `🟣 Pronto`: sposta l'ordine nei pronti.
  - `🖨 Stampa`, `🗑 Elimina`, `🔓 Sblocca` e `📋 Ordini`.
- **Sicurezza:** i tasti di cambio stato chiedono un popup di conferma. Se l'ordine è in stato `modifica` (non ancora inviato all'ufficio), i tasti Fatto/Pronto mostrano un alert: "Prima invia l'ordine all'ufficio (UFF. o CONFERMA)".

#### Tasto 👤 CAMBIA cliente — 02/11/2026
- In `banco-controller.js` (`updateClientBar`) il tasto "CAMBIA" è nascosto: appare solo dopo che viene creata una fattura (quando `meta.invoiceNumber` esiste).
- Per cambiare cliente prima della fattura si passa dal tasto BOL (selettore clienti).

### 8.14 Importazioni Intelligenti e Sicure (Sessioni 02/11, 06/11 e 09/11/2026)

#### Importazione Articoli (`article-repository.js`)
- Se un articolo **esiste già**, aggiorna SOLO `code`, `codeNorm`, `description`, `descriptionLower`, `searchTokens` e `updatedAt`. I prezzi e le giacenze non vengono toccati.
- Se è **nuovo**, inserisce tutti i dati dal file.

#### Importazione Clienti (`client-repository.js`, `file-parser.js`)
- **Pulizia:** `importClients` svuota completamente il nodo `clients` su Firebase (`remove`) prima di inserire i nuovi. Elimina doppioni, "fantasmi" e vecchi clienti con il punto.
- **Chiave cliente:** `nome + "_" + legacyId` (IdAnagrafica). Nessun cliente ne sovrascrive un altro, nemmeno con nomi troncati a 20 caratteri (problema risolto il 06/11).
- **Apostrofi (06/11):** il file originale usa `&#x27;` per l'apostrofo (es. `SOCIETA' CONSORT`). Il `#` dell'entità spezzava la riga e il cliente veniva scartato. Ora `decodeHtmlEntities` viene chiamata **PRIMA** di dividere la riga per `#` in `file-parser.js`.
- **Nome cliente (09/11):** `parseClientLine` usa come nome principale il campo `RagioneSociale` (es. "SOCIETÀ AGRICOLA SAN MARTINO"); se manca, ripiega su `VecchioCodice` (file più vecchi). I doppi spazi nei nomi vengono puliti (es. "AVOGADRO  ARL" → "AVOGADRO ARL").

### 8.15 Ricerca Clienti Super Intelligente (`client-service.js`) — 02/11/2026, aggiornata 06/11
- Ignora maiuscole, minuscole e accenti (es. "citta" trova "Città").
- Cerca contemporaneamente in: Nome, Città, Indirizzo e Codice Cliente (`legacyId`).
- Ricerca per "token" (parole separate): scrivendo "mario milano" trova "Mario Rossi" di Milano.
- Sistema a punteggio: match esatto sul nome (1000), inizio nome (500), parola contenuta (200).
- **06/11:** `normalizeStr` decodifica anche i codici HTML e ignora la punteggiatura varia (es. "san martino", "consort").

### 8.16 DDT: spunta automatica e doppia copia (Sessioni 04/11 e 09/11/2026)
- **Spunta automatica:** nella sezione "Tipologia" del template DDT la casella **Vendita** è spuntata in automatico. Il 04/11 era stata aggiunta anche **Cedente** (`cb_cedente`); il 09/11 è stata corretta: ora viene spuntata la casella **Cessionario** al posto di "Cedente".
- **Stampa doppia copia:** `printDDT` duplica il documento HTML con un salto pagina (`page-break-before: always`). Cliccando "Stampa" (con Copie: 1) la stampante emette **due fogli**: una copia per il cedente e una per il cessionario.
- **File modificato:** `js/ui/components/print-ddt.js`.

### 8.17 Archivio Ordini e Menu Long Press (Sessione 04/11/2026)
- **Auto-archiviazione (`js/data/archive-repository.js`):** all'avvio dell'app (Banco o Ufficio) controlla se ci sono ordini con stato `"fatto"` più vecchi di 35 giorni. Se ci sono, li sposta nel nodo `archivedCarts` a blocchi da 500 (per non sovraccaricare Firebase) e li elimina da `activeCarts`. Salva la data dell'ultima esecuzione in `meta/lastArchiveDate` per non ripetere l'operazione più di una volta al giorno.
- **Pagina Archivio (`archivio.html` e `archivio-controller.js`):** pagina in sola lettura raggiungibile tramite routing (`app.js`). Mostra gli ordini archiviati con una barra di ricerca intelligente (per cliente, numero ordine o data). Include un tasto "Stampa" che genera il foglio esattamente come il Banco.
- **Menu Long Press:** per non affollare l'header, il link all'Archivio è nascosto in un menu a tendina. Tenendo premuto per mezzo secondo sul tasto "Ufficio" (nel Banco) o "Banco" (nell'Ufficio) appare un menu con la voce "🗄 Archivio Ordini". Fix CSS (`-webkit-touch-callout`) e JS (`contextmenu`) per evitare che il menu nativo del browser su mobile copra la tendina.

9. UI/UX
Temi
Elemento	Dark	Light
Sfondo	#0a0a0a	#f5f5f5
Card	#1a1a1a	#ffffff
Primario	#facc15	#dc2626
Testo	#ffffff	#111111
Successo	#22c55e	#16a34a
Pericolo	#ef4444	#dc2626
Layout Banco (aggiornato 19-20/10/2026)
text
┌────────────────────────────────────────────────┐
│ ⚙ RATTAZZI CARTELLINI [📄 F] [🏢 Ufficio] [🚪] │
├────────────────────────────────────────────────┤
│ [+ NUOVO] [📦 ESAUR.] [💰] [📋 ORDINI N] [🗑 N]│
├────────────────────────────────────────────────┤
│  [🔢 CODICE]              [🔤 NOME]            │
├────────────────────────────────────────────────┤
│  (in modalità: input ricerca + risultati)      │
│  (in modalità CODICE: tastierino fisso sotto)  │
├────────────────────────────────────────────────┤
│ Ordine #N - L 🔵 • N art. 👁️ [👤 CAMBIA]      │
├────────────────────────────────────────────────┤
│ PRODOTTO              Q.TÀ    PREZZO    TOT    │
│ ...righe carrello...                           │
├────────────────────────────────────────────────┤
│ [📝 Nota ordine]                               │
├────────────────────────────────────────────────┤
│ TOTALE € 0,00                                  │
│ [BOL.] [RIEP.] [UFF.] [CONFERMA] [🗑]          │
└────────────────────────────────────────────────┘
Nota: il tasto 👤 CAMBIA compare solo dopo la creazione della fattura (`meta.invoiceNumber`).

Loader: Overlay a schermo intero con cerchio animato ("Caricamento...", "Invio...").

Tab bar: Compatta, senza scroll.

Barra in basso: Icona sopra, label sotto. BOL viola, RIEP giallo, UFF blu, CONFERMA verde, cestino rosso.

Layout Ufficio (aggiornato 19-20/10/2026)
text
┌────────────────────────────────────────────┐
│ ⚙ RATTAZZI [📄 F] [💰 Fornitori] [🏭 Banco] [🚪] │
├────────────────────────────────────────────┤
│ [🟡 NUOVI] [🟢 FATTI] [📋 TUTTI] [🟣 PRONTO] [🗑 N] │
├────────────────────────────────────────────┤
│ [Lun.] [Mar.] [Mer.] [Gio.] [Ven.] [Sab.] [D.] │
├────────────────────────────────────────────┤
│ 🔍 Cerca… [📖]                             │
├────────────────────────────────────────────┤
│ [card ordine espansa]                      │
│ banner colorato per stato + 👁️ condizionale │
│ PRODOTTO | Q.TÀ | PREZZO | TOT             │
│ codice giallo copiabile + nota arancione   │
│ [✅ Fatto]                                 │
│ [🖨 Stampa] [📋 Pronto] [🗑 Elimina]        │
│ [📄 BOL.] ← solo se non fatturato           │
└────────────────────────────────────────────┘
Tab bar ufficio: 5 tab su una riga. Cestino stretto (42px).

Barra giorni settimanale: Lun-Dom con tendina per settimane passate.

Modale Esauriti
95% schermo. Switch in alto, ricerca, tasti fornitori, lista raggruppata per data. In fondo: Archivio ultimi 5 con Stampa/CSV.

Elementi UI
Banner colorati per stati ordine

Badge per stati e conteggi

Toast per notifiche temporanee

Modale centrale per notifiche ufficio

Modali per input e conferme

Tastierino numerico custom

Tastierino inline ricerca codice fisso in basso

2 tasti modalità ricerca banco (CODICE/NOME)

Modale fornitori (overlay + iframe)

Pallini stato prezzo

Scheda prodotto con tendine espandibili

Dialoghi nativi (confirm, prompt, alert)

Icona ✏️ accanto al nome cliente

Icona 👁️ quando qualcuno ha visto l'ordine

Input inline per modifica prezzo (ufficio)

Colori alternati righe (banco)

Barra giorni (ufficio)

Placeholder nota compatto quando vuota, div giallo quando piena

Loader di caricamento (overlay)

Menu long press (tenere premuto ~0,5 s su 🏢 Ufficio / 🏭 Banco) → 🗄 Archivio Ordini

Modale Esauriti

Rimosso dall'app attuale
Tasto % nell'header

Tab Inventario, Fatture, Cartellini, Altro

Partita IVA obbligatoria alla creazione cliente

Pulsante "CASSA" verde dal login

Tastierino per modifica prezzo in ufficio (sostituito da input inline)

Fascia header colonne .cart-cols-header

Doppio/triplo <link> a invoice.css in banco.html

Vecchia barra ricerca fissa in banco

Tab 👥 CLIENTI in banco

Pulsante 🗑 nell'header ufficio (spostato nei tab)

Occhio fisso nel banner anteprima banco (ora condizionale)

## 10. Struttura File Completa

```text
ferr_app definitiva/
├── index.html ✅
├── banco.html ✅
├── ufficio.html ✅
├── cassa.html ✅
├── import.html ✅
├── archivio.html ← 🆕 (04/11/2026, sola lettura)
├── .gitignore ← 🆕 (esclude .tmp.driveupload)
├── PROGETTO.md ✅ (v2.21)
├── templates/                      ← 🆕 (12/10/2026)
│   └── ddt-template.html           ← 🆕
├── fornitori/                      ← 🆕 (12/10/2026)
│   └── usag.html                   ← 🆕
├── assets/
│   └── css/
│       ├── base.css ✅
│       ├── components.css ✅
│       ├── theme-dark.css ✅
│       ├── theme-light.css ✅
│       ├── banco.css ✅ (+ .clv2-, .clr-, .bb-, .smv2-, .order-note-display, .fornitori-*, .search-mode-btn, .inline-keypad, .app-loader)
│       ├── ufficio.css ✅ (+ .uff-inline-price-input, .uff-line-note, .uff-days, .uff-day, .uff-order-note-*, tab compressi, cestino stretto, .uff-week-picker)
│       ├── cassa.css ✅
│       ├── print.css ✅
│       ├── product-card.css ✅
│       ├── price-dot.css ✅
│       ├── invoice.css ✅
│       └── esauriti.css            ← 🆕 (14/10/2026)
└── js/
    ├── app.js ✅ (+ routing archivio)
    ├── core/
    │   ├── firebase-config.js ✅
    │   ├── firebase-init.js ✅ (esporta runTransaction, serverTimestamp)
    │   ├── auth.js ✅ (poli → paul)
    │   ├── file-parser.js ✅ (parseClientLine: RagioneSociale; decodeHtmlEntities prima dello split)
    │   ├── notify.js ✅ (Blocco 4)
    │   └── utils.js ❌ (mai creato)
    ├── data/
    │   ├── article-repository.js ✅ (+ IndexedDB cache, download queue)
    │   ├── cart-repository.js ✅ (+ writeSeenBy, syncOrderPricesToArticles, generateOrderCode, updateLineLock, markCartAsModified, serverTimestamp)
    │   ├── client-repository.js ✅ (import: svuota nodo clients, chiave nome_legacyId)
    │   ├── invoice-repository.js ✅ (Blocco 7)
    │   ├── trash-repository.js ✅ (Blocco 8)
    │   ├── esauriti-repository.js             ← 🆕 (14/10/2026)
    │   ├── esauriti-archivio-repository.js    ← 🆕 (14/10/2026)
    │   ├── fornitori-repository.js            ← 🆕 (15/10/2026)
    │   ├── impostazioni-repository.js         ← 🆕 (19/10/2026)
    │   ├── archive-repository.js              ← 🆕 (04/11/2026)
    │   ├── order-repository.js ❌
    │   └── supplier-repository.js ❌
    ├── domain/
    │   ├── article-service.js ✅
    │   ├── cart-service.js ✅
    │   ├── client-service.js ✅
    │   └── ...altri ❌
    └── ui/
        ├── components/
        │   ├── search-bar.js ✅ (riscritto 12/10/2026: 2 modalità + tastierino inline)
        │   ├── keypad.js ✅
        │   ├── cut-calculator.js ✅
        │   ├── modal.js ✅
        │   ├── client-picker.js ✅
        │   ├── summary-modal.js ✅ (v2 stile vecchia app)
        │   ├── compare-articles.js ✅
        │   ├── cart-line.js ✅
        │   ├── product-card.js ✅
        │   ├── print-orders-modal.js ✅ (+ print-area fix)
        │   ├── price-dot.js ✅
        │   ├── invoice-modal.js ✅ (creato, non usato)
        │   ├── invoice-number-modal.js ✅ (popup Tasto F con "stampa senza numero")
        │   ├── print-invoice.js ✅ (fallback vecchio DDT)
        │   ├── print-ddt.js              ← 🆕 (12/10/2026; + Cessionario e doppia copia 09/11)
        │   ├── fornitori-modal.js         ← 🆕 (12/10/2026)
        │   ├── esauriti-fornitori.js      ← 🆕 (14/10/2026)
        │   ├── esauriti-helpers.js        ← 🆕 (14/10/2026)
        │   ├── esauriti-modal.js          ← 🆕 (14/10/2026)
        │   └── ...altri ❌
        ├── controllers/
        │   ├── banco-controller.js ✅ (~2000 righe, da rifattorizzare)
        │   ├── ufficio-controller.js ✅
        │   ├── archivio-controller.js ← 🆕 (04/11/2026)
        │   └── cassa-controller.js ✅
        └── views/
            ├── login-view.js ✅
            ├── import-view.js ✅
            ├── banco-view.js ✅
            ├── ufficio-view.js ✅
            └── cassa-view.js ✅
11. Ambiente di Sviluppo
Setup
Editor: Cursor

Estensione: Live Server (Ritwick Dey)

Server: http://127.0.0.1:5500

Browser: Chrome/Edge con DevTools

Sistema: Windows

Deploy: GitHub Pages → https://maxiz333.github.io/FERR_APP/

Regole operative
Sempre Ctrl + S prima di testare

Ctrl + Shift + R per ricaricare forzato

Aprire SEMPRE con Live Server

Mai usare la preview interna di Cursor

Controllare sempre la Console

Se vedi "pagina bianca": chiudi tutte le tab + riapri + Ctrl+Shift+R

Firebase
Progetto: ferr-app-5e277

Regione: europe-west1

Regole attuali: .read: true, .write: true (sviluppo)

SDK: Firebase v10 via CDN

runTransaction, serverTimestamp: esportati da firebase-init.js

GitHub
Repo: https://github.com/maxiz333/FERR_APP

Sito online: https://maxiz333.github.io/FERR_APP/

Deploy: automatico al push su main

.gitignore: esclude la cartella .tmp.driveupload per non caricare su GitHub i file temporanei di Drive

⚠️ Attenzione: l'app USAG contiene prezzi di vendita ivati — NON pubblicare su GitHub Pages pubblico

12. Roadmap Completa
✅ COMPLETATI
Blocchi 1-9 (v1.0 → v2.8):

✅ BLOCCO 1 — Login

✅ BLOCCO 2A — Import articoli

✅ BLOCCO 2B.1 — Layout Banco + Ricerca

✅ BLOCCO 2B.2 — Carrello base

✅ BLOCCO 2B.3.1 — Tastierino + Sconti

✅ BLOCCO 2B.3.2 — Ciclo forbici

✅ BLOCCO 2B.3.3 — Calcolatore taglio/peso

✅ BLOCCO 2B.3.4a — Note riga + note ordine

✅ BLOCCO 2B.3.4b — Cliente Picker

✅ BLOCCO 2B.4 — Riepilogo → v2 08-09/10

✅ BLOCCO 2B.5 — Bozza / Conferma / Invio / Trash

✅ BLOCCO 2B.6 — Scheda Prodotto

✅ BLOCCO 2B.7 — Pallini Stato Prezzo

✅ BLOCCO 3.1 — Layout Ufficio

✅ BLOCCO 3.2 — Collegamento Firebase

✅ BLOCCO 3.3 — Contatori + tendina ordini giorno

✅ BLOCCO 3.4 — Vista dettaglio ordine

✅ BLOCCO 3.5 — Azioni ordine

✅ BLOCCO 3.5-bis — Sblocco ordine

✅ BLOCCO 3.7 (parte 1) — Codice Ordine Ordine #N - L

✅ BLOCCO 3.8 — Stampa Multi-Ordine

✅ BLOCCO 3B — Pagina Cassa

✅ BLOCCO 3B-bis — Cassa stile COMPATTO

✅ BLOCCO 4 — Occhio + Notifiche

✅ BLOCCO 5A — Import Clienti (~3.651)

✅ BLOCCO 6 — Anagrafica Clienti

✅ BLOCCO 7 — Fatturazione DDT

✅ BLOCCO 8 — Cestino condiviso

✅ LAVORO A — Ordinamento articoli banco

✅ LAVORO B — 10 colori righe

✅ LAVORO C — Layout MQ (H×L + PREZZO BASE)

✅ LAVORO D — Tasti azione nascosti + codice cliccabile

✅ Barra giorni ufficio

✅ Vista completa tendina banco

✅ Pulizia carrelli vuoti

✅ Fix stampe print-area

✅ Nota ordine banco + ufficio

✅ Nota riga articolo in ufficio arancione

✅ Codice articolo copiabile in ufficio

✅ Rinomina poli → paul

✅ Barra in basso banco (icona + label, no scroll)

✅ Modale riepilogo v2

✅ Colori righe stabili

Sessione 12/10/2026 (v2.9):

✅ DDT definitivo — template HTML compilabile + auto-fit font

✅ DDT collegato a banco (BOL ristampa, anteprima ordine)

✅ DDT collegato a ufficio (bottone Stampa DDT su fatture)

✅ Modale fornitori + USAG integrata (tasto 📋 Incolla)

✅ Tasti 💰 banco/ufficio

✅ Ricerca banco 2 modalità (CODICE/NOME)

✅ Tastierino inline fisso in basso (CODICE)

✅ Tastiera iPhone automatica (NOME)

✅ Tap fuori tastierino → chiude

✅ Anti-falso-blur note ufficio (_pendingRefresh)

✅ Anti-falso-blur note banco (noteState in edit mode)

✅ Nota ordine ufficio allineata a destra

✅ Occhio condizionale in anteprima banco

✅ Tab banco/ufficio compatti (no scroll)

✅ Cestino ufficio nei tab (stretto)

Sessione 13/10/2026 (v2.10):

✅ Barra giorni settimanale (Lun-Dom) + tendina settimane scorse

✅ Ricerca ufficio dentro gli articoli

Sessione 14-15/10/2026 (v2.11):

✅ Blocco Esauriti (Tendina, Catalogo, Archivio, Stampa A4, CSV, Fornitori dinamici)

Sessione 19-20/10/2026 (v2.12-2.15):

✅ Cache IndexedDB (Stale-While-Revalidate, caricamento istantaneo)

✅ Sicurezza Ordini (runTransaction, safeTs, Coda Download)

✅ Loader Animato (overlay di caricamento)

✅ Tasto F (popup con "Stampa senza numero" e nascita prezzi 0,00)

✅ BOL apre sempre client picker

✅ Navigazione Settimane in banco e ufficio (con tendina)

✅ Tasto 🛒 in Anteprima Ordine

Sessioni 23/10 → 09/11/2026 (v2.16 → v2.21):

✅ Fix definitivo "Ordine perso" (sentAt + getOrderTimestamp) — 23/10

✅ Tasto Reso (R), Note articoli in stampa ordini, Migliorie UI Anteprima — 28/10

✅ Ricerca Clienti intelligente, Importazioni sicure (articoli senza sovrascrittura prezzi/giacenze), Nuova Anteprima Ordine, Tasto CAMBIA nascosto — 02/11

✅ Archivio Ordini (auto-archiviazione 35 giorni, archivio.html, menu long press) + spunta DDT — 04/11

✅ Fix import clienti (apostrofi, doppioni, pulizia nodo) + fix ricerca clienti — 06/11

✅ Import clienti da RagioneSociale, DDT spunta Cessionario + stampa doppia copia — 09/11

📋 DA FARE (in ordine di priorità)
#	Blocco	Cosa	Complessità
Prossimo	Ricerca Vocale (Microfono)	Pulsante microfono nella tab Banco per cercare a voce codici e nomi articolo	—
1	Pulizia debito tecnico	banco-controller.js (2000+ righe) → spezzare; banco.css regole duplicate; utils.js mai creato	🟠 Alta
2	2B.8 — Barra Ricerca Generica (nel logo)	3 tab: articoli/clienti/ordini	🟡 Media
3	12 — Regole Firebase + Deploy produzione	Sicurezza in produzione	🟠 Alta
4	10 — Scaglioni (auto-apply + UI)		🟡 Media
5	11 — Tema Light + Selettore		🟡 Media
6	Test Firefox DDT	Se necessario, refactor auto-fit	🟡 Media
7	Estensione fornitori	Aggiungere AS, VM, EuroBit, ecc. alla modale	🟡 Media
8	3.7 p2 — Anti-truffa		🟠 Rinviato
📌 RINVIATI
Reset mezzanotte "carrelli modifica → nuovo" — mai implementato, forse non più necessario con filtro giorni

BLOCCO 13 — Tasti avanti/indietro

BLOCCO 14 — Categorie/Sottocategorie

FUTURO — Integrazione registratore di cassa fiscale

FUTURO — Fattura fiscale (la fa il commercialista)

FUTURO — Cruscotto Finanziario e Previsione di Cassa (vedi 12.1)

Codice fornitore f. XXX — Serve import (Blocco 5)

Cartellini — Funzione vecchia app, non si farà

### 12.1 📊 Progetto Futuro: Cruscotto Finanziario e Previsione di Cassa

**Obiettivo:** integrare un modulo di Business Intelligence per visualizzare guadagni, gestire le spese manuali (passate e future) e ricevere consigli finanziari basati sui dati storici e sulle regole di cassa, con l'ausilio di un'IA.

**Fase 1: La Raccolta Dati (Il Quaderno)**
- Creazione di una nuova pagina `finanze.html`.
- Modulo per inserire manualmente le spese (es. "Pago 1000€ tra 30 giorni per stufe"). I dati verranno salvati su Firebase (es. `gestione_finanziaria/spese`).
- Modulo per caricare i dati storici dei 3 anni precedenti (tramite file CSV/JSON o inserimento manuale) per stabilire una baseline.

**Fase 2: La Visualizzazione (I Grafici)**
- Integrazione della libreria gratuita **Chart.js** (nessun bundler richiesto).
- Grafico a barre/linee che mostra:
  - Incassi reali (letti in automatico dalle fatture/scontrini dell'app).
  - Spese manuali (passate e future).
  - Saldo di cassa previsto.

**Fase 3: Le Regole (Il Poliziotto)**
- Implementazione di un algoritmo di previsione di cassa (Cash Flow Forecast) basato su regole matematiche.
- Incrocio dati: `Saldo attuale + Incassi previsti (storico) - Spese inserite - Spese fisse`.
- Soglie di allarme (es. alert rosso se il saldo previsto va in negativo).

**Fase 4: L'Intelligenza Artificiale (Il Consulente)**
- Integrazione di un LLM (es. ChatGPT/Claude) tramite Firebase Cloud Functions (per nascondere le API Key e non esporle nel codice frontend).
- L'IA analizzerà i dati storici, l'andamento attuale e le spese future. Darà consigli "di testa sua" (es. valutare l'acquisto di stufe a 6000€ considerando i picchi di vendita di Dicembre).
- L'IA terrà conto di variabili complesse come soglie per trasporto gratuito o sconti volume.

13. Stato Avanzamento Attuale
Blocco	Descrizione	Stato
1	Login	✅
2A	Import articoli	✅
2B.1	Layout Banco + Ricerca	✅
2B.2	Carrello base	✅
2B.3.1	Tastierino + Sconti	✅
2B.3.2	Ciclo forbici	✅
2B.3.3	Calcolatore taglio/peso	✅
2B.3.4a	Note riga + ordine	✅
2B.3.4b	Cliente Picker	✅
2B.4	Riepilogo + Confronto	✅ (v2 09/10)
2B.5	Bozza/Conferma/Invio	✅
2B.6	Scheda Prodotto	✅
2B.7	Pallini Stato Prezzo	✅
2B.8	Barra Ricerca Generica	⏳
3.1	Layout Ufficio	✅
3.2	Ordini reali da Firebase	✅
3.3	Contatori + Tendina ordini	✅
3.4	Vista dettaglio ordine	✅
3.5	Azioni ordine	✅
3.5-bis	Sblocco ordine	✅
3.6	Fattura fiscale	❌ (non si fa)
3.7 p1	Codice Ordine #N - L	✅
3.7 p2	Anti-truffa	⏳ rinviato
3.8	Stampa Multi-Ordine	✅
3B	Pagina Cassa	✅
3B-bis	Cassa stile COMPATTO	✅
4	Occhio + Notifiche	✅
DDT definitivo	Template HTML + auto-fit	✅ (12/10)
Modale Fornitori USAG	Tab 💰 banco/ufficio	✅ (12/10)
Ricerca banco 2 modalità	CODICE/NOME + tastierino inline	✅ (12/10)
5	Esauriti (Tendina, Catalogo, Archivio, CSV)	✅ (15/10)
5A	Import Clienti	✅
6	Anagrafica Clienti	✅
7	Fatturazione DDT	✅ (template definitivo 12/10)
8	Cestino + Reset	✅ (manca reset mezzanotte)
9	Storico prezzi	✅
Performance	Cache IndexedDB, Stale-While-Revalidate	✅ (19-20/10)
Sicurezza Ordini	runTransaction, safeTs, Download Queue	✅ (19-20/10)
UI Extra	Loader di caricamento, Tasto Esaurito in Anteprima	✅ (19-20/10)
Fix Ordine perso	sentAt + getOrderTimestamp	✅ (23/10)
Gestione Resi	Tasto R, prezzi negativi, stampa con meno rosso	✅ (28/10)
Note articoli in stampa	print-orders-modal.js, print.css	✅ (28/10)
Ricerca Clienti intelligente	Token, accenti, punteggio	✅ (02/11, aggiornata 06/11)
Importazioni sicure	Articoli senza toccare prezzi/giacenze; clienti con pulizia nodo e chiave nome_legacyId	✅ (02/11 → 09/11)
Nuova Anteprima Ordine	90% schermo, frecce, tasti rapidi, Cambia nascosto	✅ (02/11)
Archivio Ordini	Auto-archiviazione 35 gg, archivio.html, menu long press	✅ (04/11)
DDT Cessionario + doppia copia	print-ddt.js	✅ (09/11)
Ricerca Vocale (Microfono)	Pulsante microfono in tab Banco	⏳ prossimo
10	Scaglioni	⏳
11	Tema Light	⏳
12	Regole + Deploy	⏳
Prossimo passo immediato: Ricerca Vocale (Microfono) / Pulizia debito tecnico / Blocco 2B.8 / Regole Firebase.

14. Note Tecniche Importanti
🛡️ Fix "Ordine Perso" (Sessione 19-20/10)

**Causa vera del bug (risolta il 23/10/2026):** filtri, contatori e ordinamenti usavano `createdAt` (quando il carrello è stato creato). Un carrello creato il giorno prima e inviato oggi finiva nel giorno sbagliato, con ora sbagliata o in mezzo alla lista. Non era un problema di DNS o WebSocket.

**Soluzione:**
- `sentAt` = orario di invio dell'ordine. Lo scrive `updateStatus(cartId, status, currentMeta)` in `cart-repository.js` solo al primo invio (bozza / nuovo / in_arrivo) o dopo uno sblocco, e non lo sovrascrive alla conferma successiva.
- `getOrderTimestamp(meta)` in `cart-repository.js` restituisce la data giusta dell'ordine (sentAt, con ripiego su createdAt/updatedAt se non valido).
- REGOLA: per filtrare, raggruppare, ordinare o mostrare l'ora di un ordine usare SEMPRE `getOrderTimestamp(meta)`, mai `createdAt`.
- Applicata in: banco-controller.js (tendina, vista completa, barra settimanale, ora), ufficio-controller.js (mapping ordini), cassa-controller.js (mapping ordini).
- Test fatto: carrello creato prima di mezzanotte e confermato dopo, compare in Ufficio nel giorno e all'ora giusti, in cima.

Le misure sotto (safeTs, runTransaction, Coda di Download) restano nel codice come protezioni, ma NON erano la causa del bug.

🗄 Archivio Ordini (04/11/2026)
archive-repository.js parte all'avvio di Banco e Ufficio, al massimo una volta al giorno (meta/lastArchiveDate). Sposta in archivedCarts, a blocchi da 500, gli ordini in stato fatto più vecchi di 35 giorni e li elimina da activeCarts. La pagina archivio.html è in sola lettura.

📥 Import Clienti — punti di attenzione (06-09/11/2026)
Il file clienti contiene entità HTML (es. &#x27; per l'apostrofo): il # dell'entità spezza la riga, quindi decodeHtmlEntities va chiamata PRIMA dello split per #.

Nome cliente = RagioneSociale (ripiego su VecchioCodice), doppi spazi puliti.

Chiave in clients = nome_legacyId. L'import svuota prima l'intero nodo clients: l'operazione è distruttiva, usarla solo con il file completo.

📥 Cache Locale (IndexedDB)
article-repository.js usa openDB(). All'avvio legge da IndexedDB e avvia downloadAndCacheArticles() in background.

Se importArticles() importa nuovi articoli, la cache viene svuotata (clearArticlesCache).

🎨 Loader Globale
Overlay #appLoader in banco.html. Funzioni showLoader(msg) / hideLoader().

🖨️ Tasto F (Numero Bolla)
Popup invoice-number-modal.js. Salva config/impostazioni/stampaSenzaNumero.

Se attivo, doc_numero vuoto e prezzi 0,00 nascosti (rN_extra vuoto).

Struttura cartelle CRITICA
search-bar.js in js/ui/components/

banco-controller.js in js/ui/controllers/

Se sposti un file, aggiorna gli import

Salvataggio file
Cursor non ha autosave. Sempre Ctrl + S.

Ricarica forzata
Ctrl + Shift + R

Errori innocui (IGNORALI)
favicon.ico 404

DevTools is now available in Italian

[Violation] Permissions policy violation: unload is not allowed

WebSocket connection to 'wss://srcdoc/...' failed: ERR_NAME_NOT_RESOLVED ← iframes con srcdoc

WebSocket ... BFCache

[Violation] Avoid using document.write()

Eventuali warning CORS in sviluppo

🛡️ Guardia anti-loop scheduleTotalsSync
In banco-controller.js c'è scheduleTotalsSync() con debounce 400ms e guardia _lastSyncedKey. NON rimuoverla.

🔒 updateLineLock
In ufficio-controller.js è locale. In cart-repository.js è esportata.

🔒 saveOrderNote
In banco-controller.js è locale, usa updateNote da cart-repository.js.

🔒 markOrderAsModified vs markCartAsModified
markOrderAsModified() in banco-controller.js: chiamata in banco dopo modifiche, scrive solo se stato sbloccato

markCartAsModified(cartId) in cart-repository.js: esportata, chiamata da ufficio

🎫 generateOrderCode(cartId) — Blocco 3.7
Esportata in cart-repository.js

Genera Ordine #N - L con alfabeto alternato A-Z-B-Y-C-X...

Incrementa counters/orderNumber, salva meta/orderNumber + meta/orderCode

Reset automatico a mezzanotte

Chiamata in sendDraftToOffice() e confirmOrder() — solo se il carrello non ha già un codice

🎯 switchToCart(cartId) — Blocco 3.5-bis
In banco-controller.js: stacca listener, imposta nuovo _cartId, carica carrello, riattacca

Usata da 🔓 Sblocca e modifica

📝 wasModified
Salvato in meta/wasModified (bool)

Settato solo se sbloccato, resta true per sempre

Visibile come ✏️ accanto al nome cliente

Numerazione fatture — Blocco 7
generateInvoiceNumber() in invoice-repository.js usa runTransaction

Parte da 2000, salvato in counters/invoiceNumber

NON si resetta

peekNextInvoiceNumber() mostra il prossimo senza assegnarlo

setNextInvoiceNumber(n) modifica manuale (tasto F)

saveInvoiceToCart(cartId, num) salva meta/invoiceNumber + meta/invoiceDate

🖨️ Stampa senza pagina bianca
Regola d'oro: MAI window.print() sulla pagina principale

Soluzione: iframe nascosto con srcdoc + iframe.contentWindow.print()

CSS @media print agisce solo dentro l'iframe

NON usare window.open()

NON usare document.write() direttamente

print-orders-modal.js: il contenuto degli ordini DEVE essere dentro <div class="print-area"> — altrimenti body > *:not(.print-area) { display: none } nasconde tutto

Dialoghi nativi per BOL e F
BOL in banco → openClientPicker() + confirm()

BOL in ufficio → openClientPicker() + confirm()

Tasto F → invoice-number-modal.js

Cache locale articoli
updateArticleInCache(key, fields) in article-service.js

Usato da: product-card.js, ufficio-controller.js, cassa-controller.js, banco-controller.js

ensureArticlesLoaded().then(() => refresh()) in ufficio/cassa

Sync prezzi ordine → articoli
syncOrderPricesToArticles(orderId) in cart-repository.js

Chiamato quando ordine va in fatto

Calcolatore taglio/peso
qty = result.kg, unitPrice = basePrice (invariato), mtTotal, kgTotal

NON cambia mai basePrice dell'articolo

🆕 Cestino condiviso — Blocco 8
trashCart(cartId, source, user) in trash-repository.js

Copia in trash/carts/{id} + rimuove da activeCarts

Aggiunge trashedAt, trashedBy, source

restoreCart(cartId): rimette in activeCarts con status: "modifica" + isLocked: false

runScheduledCleanup(): chiamata al boot

Cestino banco → 1 volta al giorno

Cestino ufficio → la domenica

🆕 Occhio 👁️ — Blocco 4
writeSeenBy(cartId, userId) in cart-repository.js

Scrive meta/seenBy/{userId} = Date.now()

Idempotente: skip se già scritto negli ultimi 60s

Chiamata solo da ufficio: editLinePrice, editLineQty, editLineDiscount, click notifica

NON chiamata dal banco

In banco: mostrato vicino a CAMBIA

In ufficio: nel banner

In tendina banco: accanto al nome (solo vista normale)

Nell'anteprima banco: renderEyeBanner(seenBy) — appare solo se qualcuno l'ha visto

🆕 Notifiche — Blocco 4
showOfficeToast({status, clientName, body, time, onClick}) in js/core/notify.js

Modale centrale, una alla volta (_currentNotifOverlay)

Colori: ferapp-notif-bozza/nuovo/in_arrivo

CSS in <style> dentro ufficio.html

playBeep(): 880Hz + 1320Hz

requestNotificationPermission(): al primo click

showNativeNotification(): notifica nativa PC

🆕 Ordinamento articoli in banco
In renderCart, lines.sort((a,b) => (b.addedAt||0) - (a.addedAt||0))

Anche in printDDT: le righe del DDT ordinate per addedAt DESC

🆕 Colori righe carrello
Classe clr-{hashLineId(line.id) % 10} in renderCart

hashLineId(id) in banco-controller.js → hash stabile dell'ID

Colori trasparenti rgba con opacità 9-11%:

clr-0 giallo · clr-1 grigio · clr-2 verde · clr-3 blu · clr-4 rosso · clr-5 viola · clr-6 arancio · clr-7 turchese · clr-8 rosa · clr-9 marrone

CSS in banco.css

🆕 Layout riga articolo MQ (LAVORO C)
HTML: .cart-line-grid (4 colonne: prod | qty-col | price | tot)

Colonna qty (.clv2-col-qty): qty stepper + select unità + H×L (MQ) + PREZZO BASE

H×L: input data-field="h" e data-field="l" → onHlChange() calcola qty = h * l

PREZZO BASE: label data-action="edit-price-base" → calcolatore · riquadro data-action="edit-price" → tastierino

CSS mobile in banco.css con @media (max-width: 640px) e (max-width: 420px)

🆕 Tasti azione nascosti + codice cliccabile (LAVORO D)
<div class="cart-line-actions" hidden> di default

<button class="cart-line-code-toggle" data-action="toggle-actions"> sul codice

Handler in onLineAction: toggle hidden + aggiorna _openActionsLines Set

Stato persistente: _openActionsLines mantiene i lineId con tasti aperti → al re-render i tasti restano aperti

Reset al cambio carrello (switchToNewCart, switchToCart)

🆕 Modifica prezzo inline in ufficio
editLinePrice NON usa tastierino

Crea <input> inline dentro il bottone prezzo

Invio o blur salva, Esc annulla

🆕 Tasto "+ NUOVO" in banco
wireNewCartTab() in banco-controller.js

Click → conferma → switchToNewCart()

🆕 Cassa — testi più grandi (07/10)
.cas-det-name 15px · .cas-det-code 14px (no a capo) · .cas-det-qty-badge 14px · .cas-det-price e .cas-det-linetotal 16px · .cas-det-client 18px

🆕 localStorage — chiavi usate
ferapp_session, ferapp_current_cart_id, firebase:host:*

⚠️ Se su maxiz333.github.io il localStorage si riempie di chiavi cp4_* (vecchia app): cancellarle con

js
Object.keys(localStorage).filter(k => k.startsWith("cp4_")).forEach(k => localStorage.removeItem(k))
🆕 Nota ordine (banco + ufficio) — comportamento unificato
Vuota → textarea con placeholder

INVIO o click fuori → salva e passa a div giallo

Shift+Invio → va a capo

Click sul div giallo → torna textarea, cursore alla fine

Memoria stato: _orderNoteEditMode (banco), _editingNoteCarts Set (ufficio)

Ufficio: Display e textarea allineati a destra. Anti-falso-blur: _pendingRefresh blocca refresh durante edit mode. Guardia aggiuntiva in blur: if (!document.body.contains(ta)) return;

Banco: Cattura noteState (value + selection) sempre se _orderNoteEditMode (non solo se ha focus). Ripristina cursore solo se wasFocused

🆕 Nota riga articolo in ufficio
Visibile sotto il codice articolo con ✏️

Stile: arancione (#fb923c), font-size: 1rem, font-weight: 700

Contorno nero sottile attorno alle lettere (-webkit-text-stroke: 0.4px #000 + text-shadow 4 direzioni)

Solo se line.note esiste

🆕 Codice articolo copiabile in ufficio
Giallo brillante (var(--primary, #facc15)), font-size: 0.95rem, font-weight: 900, monospace

Click → copia negli appunti + toast

Fallback execCommand('copy') per browser vecchi

🆕 Barra giorni ufficio
HTML: <nav class="uff-days" id="uffDays"></nav> dopo i tab

JS: renderDaysBar() in ufficio-controller.js

Variabili: _activeDay, _dayDetailOpen, _currentWeekOffset

Totali visibili solo a papa/mati/massi

Ordini e fatture separati: invoiceNumber presente → fattura

🆕 Vista completa tendina banco
Variabile _ordersFullView

Pulsante toggle #ordersViewToggle in banco.html

Click in wireOrdersViewToggle() → toggle + renderOrdersDropdown()

Vista completa: raggruppata per giorno via groupCartsByDay(carts)

🆕 Pulizia carrelli vuoti all'avvio
cleanupEmptyModificaCarts() in banco-controller.js

Cancella da activeCarts i carrelli vuoti dell'utente corrente in stato modifica, tranne quello attivo

🆕 Barra in basso banco
Bottoni con icona sopra + label sotto: .bb-btn

Classi colore: .bb-bol (viola), .bb-riep (giallo), .bb-uff (blu), .bb-conf (verde, flex 1.25)

.bb-trash (flex 0 0 40px, rosso)

Niente scroll orizzontale → overflow: hidden su .bottom-actions

Bug fix: updateBolButton() aggiorna solo .bb-icon e .bb-label, non textContent

🆕 Modale riepilogo v2 (08-09/10)
Classi CSS: .smv2-* in banco.css

Header: cliente + counter N/M giallo + X

Box TOTALE ORDINE grande

Righe: € prezzo x qty unità = € totale a destra

Verde scuro quando spuntata

Footer: Reset spunte (bordo giallo) + Chiudi (giallo pieno)

Chiudi conferma solo se tutto spuntato

Memoria spunte savedCheckedByLineId fuori dallo state → sopravvive a close()

🆕 Hash lineId per colore stabile
hashLineId(id) in banco-controller.js

Restituisce numero 0-9 (modulo 10)

Usato in renderCart per classe colore

🆕 Rinomina poli → paul
In auth.js: id: "poli", name: "paul"

Ordini esistenti con createdBy: "poli" continuano a funzionare

🆕 Ricerca banco (2 modalità) — 12/10/2026
File: js/ui/components/search-bar.js (riscritto)

HTML: .search-mode-bar (2 tasti) + .search-input-wrapper.is-hidden + .search-results + .inline-keypad.is-hidden

Apertura CODICE: inputmode="none" + readonly + tastierino fisso in basso

Apertura NOME: rimuove inputmode/readonly, focus sincrono, tastiera iOS

Ricerca live: debounce 150ms → searchArticles()

In CODICE: filtro per codice, match esatto su 1 → aggiunge diretto

Tap fuori dal tastierino (solo in CODICE): closeSearchMode()

🆕 Template DDT definitivo — 12/10/2026
File template: templates/ddt-template.html

File modulo: js/ui/components/print-ddt.js

Riempimento input: el.value = ... + el.setAttribute('value', ...)

Checkbox: el.checked = true + el.setAttribute('checked', 'checked')

Auto-fit font: misura span invisibile, riduce di 0.5px finché il testo sta, converte in cqw

Margine sicurezza: 8% (min 10px)

Iframe: width: 900px; height: 1300px; opacity: 0; pointer-events: none; z-index: -1

Doppio requestAnimationFrame + delay 150ms prima dell'auto-fit

Print dopo 400ms

🆕 Modale Fornitori — 12/10/2026
File: js/ui/components/fornitori-modal.js

API: openFornitoriModal(), closeFornitoriModal()

Array FORNITORI con id, nome, colore, path

Apertura banco: wireFornitoriButton() in banco-controller.js

Apertura ufficio: listener in initUfficioController

CSS in banco.css: .fornitori-overlay, .fornitori-modal, .fornitori-btn, .fornitori-iframe-*

App USAG: fornitori/usag.html con tasto 📋 pasteBtn (usa navigator.clipboard.readText())

15. Come Riprendere il Lavoro
In una NUOVA chat
Allega PROGETTO.md e scrivi:

"Leggi PROGETTO.md del mio progetto FerApp e riprendiamo dal prossimo blocco."

In una SESSIONE normale
Apri Cursor su ferr_app definitiva

Verifica Live Server attivo su http://127.0.0.1:5500

Apri index.html → login "papa"

Controlla console (F12)

Riprendi dal blocco in corso

Checklist pre-sessione
□ Live Server attivo
□ Firebase raggiungibile
□ Cache articoli carica (istantaneo da IndexedDB)
□ Cache clienti carica (~3.651)
□ Login funziona
□ Nessun errore rosso in console (a parte srcdoc e unload)
Se vedi "pagina bianca"
Chiudi tutte le tab

Riapri con Ctrl + Shift + R

F12 → Network → Disable cache → ricarica

Se ancora: F12 → Application → Clear site data

Comandi git frequenti
bash
git add .
git commit -m "descrizione"
git push

# se dà errore "rejected non-fast-forward":
git pull --rebase origin main
git push
📌 Riferimenti Rapidi
Cosa	Dove
Login	http://127.0.0.1:5500/index.html
Banco	http://127.0.0.1:5500/banco.html
Ufficio	http://127.0.0.1:5500/ufficio.html
Cassa	http://127.0.0.1:5500/cassa.html
Import	http://127.0.0.1:5500/import.html
Archivio	http://127.0.0.1:5500/archivio.html
Firebase Console	https://console.firebase.google.com/project/ferr-app-5e277
GitHub Repo	https://github.com/maxiz333/FERR_APP
GitHub Pages	https://maxiz333.github.io/FERR_APP/
Live Server	porta 5500

16.1 🔤 BLOCCO 3.7 — Codice Ordine + Anti-Truffa
✅ PARTE 1 — COMPLETATA (30/09/2026)

Formato: Ordine #N - L

N = numero progressivo (1, 2, 3, ...)

L = lettera alfabeto alternato: A, Z, B, Y, C, X, D, W, E, V, F, U, G, T, H, S, I, R, J, Q, K, P, L, O, M, N

Reset giornaliero: numero e lettera si azzerano a mezzanotte

Salvataggio: activeCarts/{cartId}/meta/orderNumber, meta/orderCode, counters/orderNumber, counters/lastResetDate

Implementazione: generateOrderCode(cartId) in cart-repository.js

Chiamata in: sendDraftToOffice() (bozza) + confirmOrder() (ordine diretto)

Aggiornamento 09/10: anche in confirmOrder() (ordine diretto senza bozza)

⏳ PARTE 2 — ANTI-TRUFFA (da fare)

Doppia protezione se stesso cliente fa più ordini

Nota utente: "non metteremo più il timer, ci limitiamo ad usare il numero dal progetto"

16.2 🔓 BLOCCO 3.5-bis — Sblocco Ordine
✅ COMPLETATO (30/09/2026)

Ordine fatto di default bloccato (sola lettura)

Pulsante 🔓 Sblocca e modifica in Ufficio/Banco/Cassa

Stato → sbloccato, isLocked: false

Se modificato → wasModified: true → icona ✏️ permanente

Per richiudere: Fatto → isLocked: true

16.3 💰 BLOCCO 3B-bis — Cassa stile COMPATTO
✅ COMPLETATO (30/09/2026)

LISTA: card piccole con cliente/codice/stato/N art./data/totale

DETTAGLIO: righe con badge qty giallo + prezzo + pallino + totale

EDIT MODE: locale, no Firebase, refresh live

16.4 🖨️ BLOCCO 3.8 — Stampa Multi-Ordine
✅ COMPLETATO (01/10/2026) — fix print-area 09/10

Ufficio: 🖨 Stampa → modale multi-selezione → anteprima

Banco: 🖨 Stampa DDT nel dettaglio → stampa singolo ordine

Bug fix 09/10: il contenuto degli ordini deve essere dentro <div class="print-area"> in print-orders-modal.js

Aggiornamento 09/10: la stampa ordini esclude le fatture

16.5 📦 BLOCCO 2B.6 — Scheda Prodotto
✅ COMPLETATO (04/10/2026)

Vedi sezione 8.3

16.6 🎯 BLOCCO 2B.7 — Pallini Stato Prezzo
✅ COMPLETATO (04/10/2026)

Vedi sezione 8.6

16.7 📥 BLOCCO 5A — Import Clienti
✅ COMPLETATO (04/10/2026)

Vedi sezione 8.5

16.8 👥 BLOCCO 6 — Anagrafica Clienti
✅ COMPLETATO (04/10/2026)

Client picker da Firebase clients/

Accesso da banco (👤 CAMBIA, visibile solo dopo la fattura; prima tramite BOL) e ufficio (popup BOL)

16.9 📄 BLOCCO 7 — Fatturazione DDT
✅ COMPLETATO (05/10/2026)

Vedi sezioni 4 (Flusso Fatturazione) e 8.7 (Template DDT)

File creati: invoice-repository.js, print-invoice.js, invoice.css, invoice-modal.js (non usato), invoice-number-modal.js (ora usato per Tasto F)

16.10 🗑 BLOCCO 8 — Cestino Condiviso
✅ COMPLETATO (06/10/2026)

File: js/data/trash-repository.js

Funzioni: trashCart, listenTrashCarts, restoreCart, deleteCartPermanently, emptyTrashBySource, runScheduledCleanup

Comportamento:

Cestino condiviso trash/carts/

Banco modifica → cestina

Banco altri stati → nuovo carrello, non cestina

Ufficio → cestina sempre

Svuotamento automatico al boot

16.11 👁️ BLOCCO 4 — Occhio + Notifiche
✅ COMPLETATO (06-07/10/2026)

File: js/core/notify.js

Occhio: writeSeenBy da ufficio su edit reali + click notifica

Notifiche: modale centrale colorata + beep + nativa PC

16.12 🎨 LAVORO A/B/C/D
✅ COMPLETATI (07-08/10/2026)

LAVORO A: ordinamento articoli banco (nuovo in cima)

LAVORO B: 10 colori righe vicine (fissi per ID riga dal 09/10)

LAVORO C: layout MQ (H×L + PREZZO BASE)

LAVORO D: tasti azione nascosti + codice cliccabile

16.13 🗂 SESSIONE 08/10/2026 — Note, scampolo, ordine senza bozza
✅ COMPLETATO (08/10/2026)

Tasti azione logica — forbici/nota/ordina/cestino funzionanti, stato persistente

SCAMPOLO — sconto 30% automatico + tasto % editabile + importo sconto rosso

ROTOLO — rimuove sconto

SCAGLIONATO — solo stato visivo

Prezzo/totale a 3 righe con sconto

Nota riga in banco

Codice articolo ufficio

Ordine diretto senza bozza

16.14 🗂 SESSIONE 09/10/2026 — Barra giorni, vista completa tendina, fix
✅ COMPLETATO (09/10/2026)

Pomeriggio:

Fix stampa ordini — print-area mancante

Nota banco — fix cursore + div giallo

Nota ufficio — nuova con placeholder compatto

Codice articolo ufficio — copia + fix colore

Nota riga in ufficio — arancione + contorno nero lettere

Codice ordine anche su CONFERMA

Sera:

Pulizia carrelli vuoti — cleanupEmptyModificaCarts()

Filtro tendina stretto — vecchi visibili solo se modifica/bozza

Vista completa tendina — pulsante toggle + raggruppamento per giorno

Anteprima articoli + occhio in tendina

Fix _orderNoteEditMode — variabile mancante

Fix updateOrdersTabStyle duplicata

Barra giorni ufficio

Rinomina poli → paul

Modale riepilogo v2

Barra in basso banco

Colori righe stabili

16.15 📄 SESSIONE 12/10/2026 — DDT definitivo + Fornitori + Ricerca
✅ COMPLETATO (12/10/2026)

DDT definitivo:

Template HTML compilabile (templates/ddt-template.html) — 23 righe articoli + header + footer

Modulo print-ddt.js con auto-fit font (margine 8%, min 10px)

Riempie: numero DDT, data, ditta, residenza, data+ora inizio trasporto, ☒ Vendita spuntato, annotazioni

Righe articoli ordinate come banco (addedAt DESC)

Colonne: codice, descrizione, prezzo unitario, UM, quantità. Colonna "prezzo" VUOTA

Collegato a: Banco (pulsante BOL, anteprima ordine), Ufficio (pulsante Stampa DDT)

Vecchio print-invoice.js rimasto come fallback

Modale Fornitori:

fornitori-modal.js + fornitori/usag.html

Array FORNITORI (attualmente solo USAG rosso)

Tasto 💰 in banco e ufficio

App USAG in iframe + tasto 📋 Incolla

Ricerca banco:

2 tasti CODICE/NOME

Tastierino inline in basso (modalità CODICE) — fisso, non si muove

Tastiera iPhone automatica (modalità NOME)

Tap fuori dal tastierino → chiude

Match esatto codice → aggiunge diretto

Fix note ordine:

Ufficio: Display e textarea allineati a destra. Anti-falso-blur: _pendingRefresh blocca refresh. Guardia document.body.contains(ta) nel blur.

Banco: noteState catturato sempre se _orderNoteEditMode. Ripristina cursore solo se wasFocused.

UI:

Tab bar banco: rimosso 👥 CLIENTI, aggiunto 💰, overflow: hidden, tab compressi

Tab bar ufficio: aggiunto 🗑 (stretto, 42px), 5 tab su una riga

Header ufficio: rimosso 🗑, aggiunto 💰 Fornitori

Occhio condizionale nell'anteprima ordine banco

16.16 📦 SESSIONE 14-15/10/2026 — Blocco Esauriti
✅ COMPLETATO (15/10/2026)

Tasto 📦 ESAUR. in banco (grande quanto + NUOVO)

Tendina fornitori sotto al tasto 🛒 (7 fornitori di default)

Popup Qty + Nota (opzionali)

Modale Esauriti (95% schermo): Switch Catalogo/Esauriti, Barra ricerca, Tasti fornitori, Lista raggruppata per data

Click espande, Doppio click per Modifica/Elimina

Due fonti: da carrello (riga) e da catalogo (nodo esauriti/)

Invia & Archivia: salva in esauritiArchivio/, scollega dal carrello, storico ultimi 5, Stampa A4 + CSV

Gestione Fornitori: dinamici su Firebase, con aggiungi/modifica/elimina

Ricerca estesa agli archivi (sezione "DALL'ARCHIVIO")

Data/Ora/Autore su ogni riga esaurito

16.17 🚀 SESSIONE 19-20/10/2026 — Performance & Fix
✅ COMPLETATO (20/10/2026)

Cache IndexedDB: article-repository.js usa openDB(). Caricamento istantaneo. Background sync.

Sicurezza Ordini: runTransaction per conferma server. safeTs per timestamp. waitForArticlesDownload per coda download. _isSending per anti-doppio click.

Tasto F: Popup invoice-number-modal.js. Flag "Stampa senza numero". Prezzi 0,00 nascosti in DDT.

BOL: apre sempre client picker in banco e ufficio.

Loader: Overlay #appLoader in banco.html. showLoader(msg) / hideLoader().

Navigazione Settimane: Barra Lun-Dom in banco e ufficio con tendina per settimane passate.

Tasto 🛒 in Anteprima Ordine: aggiunge esaurito senza sbloccare l'ordine.

16.18 🗂 SESSIONI 23/10 → 09/11/2026 — Ordine perso, Reso, Anteprima, Archivio, Import clienti, DDT
✅ COMPLETATO (09/11/2026)

23/10 — Fix definitivo "Ordine perso": sentAt + getOrderTimestamp (vedi sezione 14)

28/10 — Tasto Reso (8.11), Note articoli in stampa (8.12), Migliorie UI Anteprima (8.13)

02/11 — Ricerca Clienti intelligente (8.15), Importazioni sicure (8.14), Nuova Anteprima Ordine e Cambia nascosto (8.13)

04/11 — Archivio Ordini + menu long press (8.17), spunta DDT (8.16)

06/11 — Fix import clienti (apostrofi, doppioni, pulizia nodo) e fix ricerca (8.14, 8.15)

09/11 — Import clienti da RagioneSociale (8.14), DDT Cessionario + doppia copia (8.16)



17. Cronologia Modifiche

| Data | Modifica |
|---|---|
| 22/09/2026 | Creazione v1.0 |
| 23/09/2026 | v2.0 — Aggiunte: Clienti, Scheda Prodotto, Barra Ricerca, Pallini Prezzo, Scaglioni, Template DDT |
| 24/09/2026 | v2.1 — 2B.3.4b (Cliente Picker), 2B.4 (Riepilogo), 2B.5 |
| 24/09/2026 | v2.2 — Blocco 3.1 (Layout Ufficio), distinzione UFFICIO/CASSA |
| 25/09/2026 | v2.3 — 3.2, 3.4, 3.5, 3B. Fix header |
| 28/09/2026 | v2.4 — Fix loop Sync totali, wireBottomButtons, saveOrderNote, isLocked |
| 29-30/09/2026 | v2.5 — 3.3, 3.5-bis, 3B-bis, 3.7 p1. Vari bug fix |
| 01/10/2026 | v2.6 (1) — 3.8, 2B.6, 2B.7. Fix vari |
| 04/10/2026 | v2.6 (2) — Fix calcolatore taglio/peso, cassa refresh live |
| 05/10/2026 | v2.6 (3) — 5A, 6, 7. Fix pagina bianca. Nuovi componenti |
| 06/10/2026 | v2.7 (1) — Blocco 8 (Cestino), Blocco 4 (Occhio + Notifiche). Fix localStorage cp4_*. GitHub Pages |
| 07/10/2026 | v2.7 (2) — LAVORO A/B/C/D. Fix tasto +NUOVO, cassa testi, ufficio prezzo inline |
| 08/10/2026 | v2.7 (3) — LAVORO D logica (forbici/scampolo/rotolo), nota banco fix cursore + div giallo, codice ufficio copia, ordine senza bozza genera codice, card carrello non annidate |
| 09/10/2026 | v2.8 — Fix stampa ordini (print-area), nota ufficio (placeholder/div giallo), barra giorni ufficio, vista completa tendina banco, pulizia carrelli vuoti, filtro tendina più stretto, rinomina poli → paul, barra in basso ristrutturata, modale riepilogo v2, colori righe stabili, nota riga articolo arancione. Fix _orderNoteEditMode, updateOrdersTabStyle duplicata, updateBolButton. Rimossi invoice.css duplicati in banco.html |
| 12/10/2026 | v2.9 — DDT definitivo (template HTML + auto-fit font 8%), modale fornitori + USAG integrata, 2 tasti CODICE/NOME in banco con tastierino inline in basso, tastiera iOS auto su NOME, anti-falso-blur note ufficio + banco, occhio condizionale in anteprima ordine banco, stampa DDT in anteprima banco, tab banco/ufficio compatti, cestino ufficio nei tab, nota ordine ufficio allineata a destra, rimossi CLIENTI da banco / cestino da header ufficio |
| 13/10/2026 | v2.10 — Barra giorni settimanale (Lun-Dom) + tendina settimane scorse in ufficio, ricerca ufficio dentro gli articoli (codice + descrizione) |
| 14-15/10/2026 | v2.11 — Blocco Esauriti (Tasto 📦 ESAUR., Tendina fornitori, Popup Qty+Nota, Modale 95%, Catalogo, Archivio, Stampa A4, CSV, Gestione fornitori dinamica, Ricerca estesa) |
| 19/10/2026 | v2.12 — Tasto F (popup numero bolla + "Stampa senza numero"), Stampa DDT con prezzi 0,00 nascosti, BOL apre client picker in banco, fix pagina bianca tasto F |
| 19-20/10/2026 | v2.13-2.15 — Cache IndexedDB (Stale-While-Revalidate), runTransaction per invio ordini, safeTs per timestamp, Coda Download, Loader di caricamento, Navigazione Settimane in banco, Tasto Esaurito in Anteprima Ordine |
| 23/10/2026 | v2.16 — Fix definitivo "ordine perso": sentAt + getOrderTimestamp in cart-repository, banco, ufficio, cassa |
| 28/10/2026 | v2.17 — Tasto Reso (prezzi negativi/rossi), Note articoli in stampa ordini, Migliorie UI Anteprima, pulizia .gitignore |
| 02/11/2026 | v2.18 — Ricerca Clienti intelligente, Importazioni sicure (no sovrascrittura prezzi/giacenze), Nuova Anteprima Ordine (tasti rapidi, frecce, layout 90%), Tasto CAMBIA nascosto |
| 04/11/2026 | v2.20 — Archivio automatico ordini vecchi (35 giorni), pagina archivio.html con ricerca/stampa, menu long press, spunta DDT "Cedente" |
| 06/11/2026 | v2.20.1 — Fix import clienti (apostrofi `&#x27;`, doppioni, pulizia nodo clients) e fix ricerca clienti (normalizeStr) |
| 09/11/2026 | v2.21 — Import clienti da RagioneSociale, spunta DDT su "Cessionario" (al posto di "Cedente"), stampa DDT in doppia copia |

Ultima sessione: 09/11/2026
Versione attuale: v2.21




---

## 16.19 🗂 SESSIONE 13/11/2026 — Barra Azioni in Ufficio (stile Banco)

✅ **COMPLETATO (13/11/2026)**

**Obiettivo:** Portare la "Barra Azioni" del Banco anche nell'interfaccia Ufficio, per permettere di modificare le singole righe (Sconto, Reso, Note, ecc.) senza dover passare dal Banco.

**Caratteristiche:**
- **Trigger:** Click sul numero dell'articolo (es. "1.", "2.") nella riga dell'ordine in Ufficio. La barra si apre/chiude a scomparsa.
- **Tasti inclusi (identici al Banco):**
  - ➕ **Aggiungi Articolo:** Apre la modale di ricerca per aggiungere un nuovo articolo all'ordine direttamente dall'Ufficio.
  - ✂️ **Forbici/Scampolo:** Ciclo neutro → scampolo (sconto 30%) → rotolo → scaglionato.
  - **% Sconto:** Apre il tastierino per modificare lo sconto percentuale.
  - **R (Reso):** Trasforma l'articolo in reso (prezzo negativo, colore rosso, badge "RESO"). Funziona esattamente come nel Banco.
  - **📄 Nota:** Apre un `prompt()` nativo per inserire/modificare la nota della riga (visibile in arancione con contorno nero).
  - **🛒 Ordina:** Apre la tendina fornitori per segnare l'articolo come "Esaurito".
  - **🗑 Elimina:** Rimuove la riga dall'ordine (con conferma).
- **Blocco di Sicurezza:** Se l'ordine è in stato `fatto` (bloccato), la barra si apre ugualmente ma **tutti i tasti sono disabilitati** (grigi, opachi e non cliccabili).
- **Codice Articolo:** Il click sul codice giallo continua a copiare il codice negli appunti senza interferire con la barra azioni.
- **Sincronizzazione:** Ogni modifica alla riga chiama `markCartAsModified(cartId)` (scrive solo se l'ordine è `sbloccato`) per far apparire la matitina ✏️ permanente.

**Note Tecniche e Bug Fix (Sessione 13/11):**
- **Fix Tasto Prezzo (Controller):** Durante l'inserimento della nuova barra, un blocco di codice duplicato aveva spezzato la catena `if/else if` in `wireOrderActions`, lasciando un `edit-price` vuoto che bloccava il click sul prezzo. Il controller è stato completamente ripulito.
- **Fix CSS (Grid):** Per evitare conflitti con la griglia esistente, è stata rimossa la classe `.uff-line-main` (che creava una griglia annidata) e si è usata la regola `grid-column: 1 / -1` su `.uff-line-actions`. Questo permette alla barra di andare a capo e occupare tutta la larghezza sotto la riga, senza rompere il layout a 4 colonne.
- **File modificati:** `js/ui/views/ufficio-view.js`, `js/ui/controllers/ufficio-controller.js`, `assets/css/ufficio.css`.

---| 13/11/2026 | v2.22 — Aggiunta Barra Azioni in Ufficio (stile Banco): trigger sul numero articolo, tasti Forbici/Scampolo, Sconto %, Reso, Nota, Ordina, Elimina e Aggiungi Articolo. Tasti disabilitati per ordini "fatto". Fix del tasto prezzo (rimozione codice duplicato nel controller) e pulizia CSS (grid-column: 1 / -1 per evitare griglie annidate). |


## 16.20 🗓 SESSIONE 14/11/2026 — Calendario Ufficio e Archivio Espandibile

✅ **COMPLETATO (14/11/2026)**

**Obiettivo:** Fornire un sistema rapido per saltare a una data specifica dall'Ufficio, integrandolo con l'Archivio Ordini per le date più vecchie. Rendere l'Archivio più interattivo (espansione righe) e completo (stampa DDT per le fatture).

### 📅 Calendario in Ufficio
- **Tasto nell'Header:** Aggiunto un pulsante 📅 a destra del logo RATTAZZI in `ufficio.html`.
- **Modale Calendario (stile Windows):** Si apre al centro dello schermo. Sfondo nero/giallo, frecce ◀ ▶ per cambiare mese, tasto ✕ rosso per chiudere. Chiusura anche cliccando fuori o sul tasto "Chiudi" in basso.
- **Logica di Navigazione (5 settimane):**
  - Se clicchi un giorno **da oggi fino a 5 settimane fa** (inclusa la settimana corrente), il calendario si chiude e la vista Ufficio si sposta automaticamente su quel giorno (aggiornando anche la barra settimanale in alto).
  - Se clicchi un giorno **più vecchio di 5 settimane**, il calendario reindirizza automaticamente a `archivio.html?date=YYYY-MM-DD`.

### 🗄 Archivio Ordini (Migliorie)
- **Filtro Automatico da URL:** `archivio-controller.js` ora legge il parametro `?date=` dall'URL. Se presente, compila in automatico la barra di ricerca e filtra gli ordini per quel giorno.
- **Auto-Espansione:** Se si arriva dal calendario (`?date=`), tutti gli ordini di quel giorno si aprono automaticamente per mostrare gli articoli.
- **Accordion (Fisarmonica):** Cliccando sull'intestazione di un ordine nell'archivio, questo si espande mostrando le righe degli articoli (codice, descrizione, qty, prezzo, totale). L'icona cambia da ▶ a ▼.
- **Ricerca Fatture:** La barra di ricerca dell'archivio ora trova anche per numero di fattura (es. "fattura 2015").
- **Stampa Intelligente:** Il tasto di stampa cambia in base al tipo di ordine:
  - Se l'ordine **non è fatturato** → mostra `🖨 Stampa` e usa `printOrders`.
  - Se l'ordine **è fatturato** → mostra `🖨 Stampa DDT` e usa `printDDT` (con recupero dati cliente).
- **File creati/modificati:** `assets/css/archivio.css` (nuovo), `archivio.html`, `js/ui/controllers/archivio-controller.js`, `js/ui/controllers/ufficio-controller.js`, `ufficio.html`, `ufficio.css`.

---| 14/11/2026 | v2.23 — Calendario Ufficio (modale stile Windows, logica 5 settimane, redirect all'archivio per date vecchie). Archivio Ordini: filtro automatico da URL, auto-espansione, accordion articoli, ricerca per fattura, stampa DDT per fatture. Nuovo file `archivio.css`. |



## 16.21 🗂 SESSIONE 16/11/2026 — Fix Tastiera Note, Prezzo nelle Ricerche e Ricerca Fuzzy

✅ **COMPLETATO (16/11/2026)**

**Obiettivo:** Risolvere i capricci della tastiera durante la scrittura delle note in Banco, mostrare il prezzo direttamente nei risultati di ricerca (Banco e Ufficio) e rendere la ricerca degli articoli tollerante agli errori di battitura e ai plurali/singolari.

### 📝 Fix Tastiera Note (Banco)
- **Problema:** Mentre si scriveva una nota, il listener di Firebase aggiornava i dati e faceva ripartire `renderCart()`. Questo distruggeva la textarea, facendo perdere il focus e resettando la tastiera del telefono (passando da numeri a lettere).
- **Soluzione:** 
  - Aggiunta la protezione `if (_orderNoteEditMode) return;` nel listener `_unsubCart` per bloccare i re-render di Firebase mentre si scrive.
  - Aggiunto l'evento `blur` (con `setTimeout` di 150ms per evitare click accidentali) che salva la nota e la trasforma in div giallo quando si clicca fuori.
  - Ripristinato il listener sul div giallo per poter riaprire la nota in modifica.
- **File modificato:** `js/ui/controllers/banco-controller.js`.

### 💰 Prezzo nelle Ricerche
- **Banco:** Nella barra di ricerca (`search-bar.js`), il prezzo (`basePrice`) è ora visibile in giallo accanto al codice articolo.
- **Ufficio:** Nelle modali "Aggiungi Articolo" e "Nuovo Ordine", il prezzo è visibile in giallo a destra del codice.
- **File modificati:** `js/ui/components/search-bar.js`, `js/ui/controllers/ufficio-controller.js`.

### 🔍 Ricerca Intelligente (Fuzzy Search)
- **Problema:** La ricerca era rigida (sottostringa esatta). Un errore di battitura o un plurale non trovavano l'articolo.
- **Soluzione:** Implementato un "Piano B" in `article-service.js` che scatta **solo se** la ricerca esatta restituisce 0 risultati.
  - **Stemming (Plurali/Singolari):** Funzione `stemWord()` che taglia l'ultima vocale (es. `VITI` → `VIT`, `VITE` → `VIT`).
  - **Tolleranza errori (Levenshtein):** Funzione `levenshtein()` con uscita anticipata. Tolleranza 0 per parole <= 3 caratteri, 1 per <= 7, 2 per parole più lunghe.
- **File modificato:** `js/domain/article-service.js`.

---| 16/11/2026 | v2.24 — Fix Tastiera Note in Banco (blocco re-render Firebase + salvataggio su blur). Aggiunto prezzo nelle ricerche (Banco e Ufficio). Implementata Ricerca Fuzzy in `article-service.js` (Piano B con stemming e Levenshtein per tollerare errori e plurali/singolari). |
