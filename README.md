# CRM Fondazione Ampioraggio — Documentazione di Continuità del Progetto

> **Questo documento è la fonte di verità per la continuità del progetto.**  
> Deve essere aggiornato a ogni fase di sviluppo. Qualsiasi nuovo assistente deve leggerlo per intero prima di intervenire.

---

## 1. Finalità e Obiettivi del CRM Fondazione Ampioraggio

### 1.1 Problema Organizzativo
La Fondazione Ampioraggio accumula da anni relazioni, contatti, soci, eventi (in particolare Jazz'Inn), progetti, bandi e risultati. Queste informazioni sono sparse tra email, fogli Excel, cartelle condivise e memoria delle persone. Il CRM deve diventare **il punto di riferimento unico** per:
- Non perdere il patrimonio relazionale quando qualcuno lascia la Fondazione
- Ricostruire la storia di un rapporto (chi ha incontrato chi, quando, cosa ne è nato)
- Distinguere chi paga le quote (regolarità amministrativa) da chi partecipa davvero (attività, contributi, risultati)
- Seguire il filo: **evento → relazione → opportunità → progetto → risultato**
- Produrre il report per l'assemblea annuale senza ricerche manuali

### 1.2 Obiettivi Funzionali (dalla richiesta originale — **verificati nel codice**)
| # | Obiettivo | Stato Attuale | Note |
|---|-----------|---------------|------|
| 1 | Anagrafica unica persone/organizzazioni con ruoli nel tempo | ✅ **Operativo** | `contacts` + `affiliations` |
| 2 | Gestione soci: stato, tipologie, quote, versamenti, deleghe, partecipazione | ✅ **Operativo** | `members` + `payments` |
| 3 | Attività e relazioni: incontri, telefonate, email, decisioni, follow-up | ✅ **Operativo** | `activities` (entità centrale) |
| 4 | Opportunità: pipeline da "Nuova" a "Trasformata in progetto"/"Conclusa"/"Archiviata" | ✅ **Operativo** | `opportunities` |
| 5 | Bandi e finanziamenti: 7 stati, scadenze, importi, partner, referenti | ✅ **Operativo** | `calls` |
| 6 | Progetti e collaborazioni: obiettivi, avanzamento %, responsabilità, risultati | ✅ **Operativo** | `projects` |
| 7 | Eventi e Jazz'Inn: edizioni, partecipanti, case giver, facilitatori, **cosa nasce dopo** | ✅ **Operativo** | `events` (campi narrativi post-evento) |
| 8 | Risultati e impatto: attribuzione (Generato/Facilitato/Segnalato), 6 ambiti, ricaduta € | ✅ **Operativo** | `results` |
| 9 | Archivio documentale: collegamenti a schede, accessi differenziati | ✅ **Operativo** | `documents` + `links` |
| 10 | Dashboard e 9 report esportabili CSV/PDF, incluso riepilogo assemblea | ✅ **Operativo** | `REPORTS` in `ui.js` |
| 11 | Utenti e permessi: 3 ruoli, audit log, campi sensibili protetti | ✅ **Operativo** | `users` + permessi in `store.js` |
| 12 | Semplicità: browser, niente installazioni, tablet-friendly, dati persistenti | ✅ **Operativo** | `localStorage`, vanilla JS |

### 1.3 Non Obiettivi (espliciti nella richiesta)
- Sostituire la posta elettronica
- Automazioni AI (promemoria, segnalazioni, analisi) — **fase futura, non implementate**
- Integrazioni esterne non richieste

---

## 2. Architettura e Tecnologie Effettivamente Utilizzate

| Componente | Tecnologia | Verificato in | Note |
|------------|------------|---------------|------|
| **Frontend** | HTML5, CSS3, JavaScript ES6 (vanilla) | `index.html`, `js/*.js` | Nessun framework, bundler, dipendenze npm |
| **Routing** | Hash-based (`location.hash`) | `ui.js:parseHash()` | `#/list/contacts`, `#/item/contacts/c1`, `#/reports/soci` |
| **Persistenza** | `localStorage` (synchronous) | `store.js:KEY`, `save()`, `load()` | Chiave `ampioraggio_crm_v1`; backup/ripristino JSON |
| **Allegati** | Base64 dentro `localStorage` | `ui.js:onChange`, `schema.js:documents` | Limite ~900 KB/file (hardcoded in `ui.js:onChange`) |
| **Autenticazione** | Hash FNV-1a custom | `store.js:hashPassword()`, `login()` | Solo protezione uso locale; **non** sostituisce auth server-side |
| **Permessi** | Role-based (Direttore, Segreteria, Collaboratore) | `store.js:canFinance`, `canEdit`, `canAdmin`, `canViewField`, `canSee` | Campi `sensitive` nascosti ai Collaboratori |
| **Verifica** | Node.js + Puppeteer/Chrome headless | `main.js`, `main.py` | Screenshot, self-test (7 step) |
| **Build** | Nessuno (file statici) | `main.py` wrapper | `main.py` lancia solo `node main.js` per verifica |

### 2.1 Punto Critico Architetturale — **VERIFICATO**
**Tutti i dati risiedono nel `localStorage` di un singolo browser su un singolo computer.**  
Non esiste sincronizzazione, database centrale, né API. Due computer diversi = due silos di dati isolati.  
Questo impedisce l'uso reale da parte di Segreteria e Direzione su due postazioni diverse.

---

## 3. Struttura delle Cartelle e dei File Principali

```
crm-far/                          ← Root del progetto
├── README.md                     ← QUESTO FILE (documentazione continuità)
├── app/                          ← Applicazione CRM (deliverable)
│   ├── index.html                ← Entry point (carica CSS, schema, store, ui, main)
│   ├── css/styles.css            ← Stile completo (login, shell, sidebar, card, tabelle, modali, stampa, responsive)
│   ├── js/
│   │   ├── schema.js             ← Definizione entità (SCHEMA), opzioni (OPTIONS), gruppi navigazione (navGroups)
│   │   ├── store.js              ← Stato, persistenza, CRUD, permessi, calcoli (quoteStatus, related, searchAll), audit, import/export
│   │   ├── ui.js                 ← Rendering: login, shell, dashboard, liste, dettagli, form, report, audit, settings, eventi
│   │   └── main.js               ← Bootstrap: event listeners, hashchange → render()
│   ├── main.py                   ← Wrapper per node main.js (verifica, non serve per usare il CRM)
│   ├── mechanics.json            ← 37 valori misurati (17 da programma originale decompilato + 20 regole CRM)
│   ├── MECHANICS.md              ← Documentazione valori reali (Parte A: 11 funzioni decompilate) + regole CRM (Parte B)
│   ├── README.md                 ← Guida utente (da preservare)
│   ├── CREDITS.md                ← Dichiarazione origine contenuti
│   ├── shots/                    ← Screenshot e self-test di riferimento
│   └── __pycache__/              ← Cache Python
├── craft.json                    ← Metadati processo Craft Anything (NON parte del CRM)
├── investigation.cany/           ← Evidenze decompilazione chrome_proxy.exe (NON parte del CRM)
├── checks/                       ← Output verifiche automatiche (NON parte del CRM)
├── build-activity.log            ← Log build (NON parte del CRM)
├── feed.json                     ← Log attività (NON parte del CRM)
├── usage.json                    ← Statistiche uso (NON parte del CRM)
├── inbox/                        ← File temporanei (NON parte del CRM)
├── pinned/                       ← File temporanei (NON parte del CRM)
└── reference/                    ← Cartella vuota (NON parte del CRM)
```

> **Regola**: Solo la cartella `app/` è il CRM. Tutto il resto è materiale di costruzione/verifica e non contiene regole funzionali dell'applicazione.

---

## 4. Descrizione delle Sezioni e delle Funzionalità

### Legenda Stati
- ✅ **Operativo e verificato** — Funzionalità presente nel codice, testata nel self-test o verificata leggendo il codice
- ⚠️ **Parziale / Con limiti noti** — Funziona ma ha limitazioni documentate
- ❌ **Mancante / Non implementato** — Dichiarato nella richiesta ma non presente nel codice

### 4.1 Cruscotto (Dashboard) — ✅ **Operativo e verificato**
- 8 card indicator: contatti persone, organizzazioni, soci attivi, scadenze (in arrivo/in ritardo), opportunità aperte, bandi aperti, progetti in corso, prossimi eventi
- Tabella scadenze/follow-up (finestra 30 giorni): quote, bandi, opportunità, attività
- Attività recenti (ultime 6), opportunità aperte (max 6), progetti in corso (max 6)
- Link diretti alle sezioni correlate
- **Verificato in**: `ui.js:renderDashboard()`, `deadlineRows()`, self-test step "hud"

### 4.2 Anagrafica — ✅ **Operativa e verificata**
| Sotto-sezione | Campi Principali | Stato | Verificato in |
|---------------|------------------|-------|---------------|
| **Contatti** (13 campi) | Tipo (Persona/Org), nome, email, telefono, indirizzo, sito, ruolo, tag, descrizione, note, attendibilità | ✅ CRUD completo, ricerca, export CSV | `schema.js:contacts`, `ui.js:renderList/Detail` |
| **Ruoli nel tempo** (7 campi) | Persona (ref), Organizzazione (ref), ruolo, data inizio/fine, attendibilità, note | ✅ Storico senza duplicazione persone | `schema.js:affiliations` |

### 4.3 Vita Associativa — ✅ **Operativa e verificata**
| Sotto-sezione | Campi Principali | Stato | Note |
|---------------|------------------|-------|------|
| **Soci** (8 campi) | Contatto (ref), tipologia (6 opzioni configurabili in Impostazioni), adesione, stato (Attivo/Non rinnovato/Cessato/Da verificare), deleghe, partecipazione (textarea), attendibilità, note | ✅ | Separazione regolarità amministrativa vs partecipazione attiva |
| **Quote e pagamenti** (10 campi, tutti `sensitive`) | Socio (ref), anno, tipo (Ordinaria/Straordinaria), dovuto, versato, scadenza, data versamento, ricevuta, attendibilità, note | ✅ | Versamenti parziali/multipli per stessa quota; calcolo automatico saldo, rate aperte, in ritardo, in scadenza 30gg (`store.js:quoteStatus`) |

### 4.4 Relazioni — ✅ **Operativa e verificata**
| Sotto-sezione | Campi Principali | Stato | Note |
|---------------|------------------|-------|------|
| **Attività e relazioni** (14 campi) | Data, tipo (7 valori), titolo, descrizione, persone (multi-ref), org (multi-ref), soci (multi-ref), opportunità, bando, progetto, evento, prossimo passo, scadenza follow-up, note | ✅ | Entità centrale di raccordo; storico per contatto nel dettaglio scheda (`store.js:activitiesFor`) |

### 4.5 Sviluppo — ✅ **Operative e verificate** (con note)
| Sotto-sezione | Campi Principali | Stato | Limitazioni Note |
|---------------|------------------|-------|------------------|
| **Opportunità** (15 campi) | Titolo, descrizione, origine, evento origine, persone/org, referente, stato (6 valori), priorità (3), scadenza, prossimo passo/data, esito, progetto derivato, bando collegato, attendibilità | ✅ Pipeline completa | Manca auto-creazione progetto da "Trasformata in progetto" (manuale) |
| **Bandi e finanziamenti** (12 campi) | Titolo, ente promotore, descrizione, beneficiari, requisiti, scadenza, importo, link, stato (7 valori), referente, partner (multi-ref org), note | ✅ | |
| **Progetti e collaborazioni** (16 campi) | Titolo, descrizione, obiettivi, soggetti (multi-ref), attività, responsabilità, avanzamento %, stato (5 valori), date, risultati, opportunità/bando/evento origine, referente, note | ✅ | |

### 4.6 Eventi e Jazz'Inn — ✅ **Operativa e verificata**
| Sotto-sezione | Campi Principali | Stato | Punti di Forza |
|---------------|------------------|-------|----------------|
| **Eventi e Jazz'Inn** (18 campi) | Titolo, tipo (Jazz'Inn/Convegno/Seminario/Incontro/Assemblea/Altro), edizione, date, luogo, descrizione, partecipanti/org/soci/partner/case giver/facilitatori (multi-ref), tavoli, relazioni, proposte, sviluppi successivi, note | ✅ | Campi testuali liberi per "cosa nasce dopo l'evento" (proposte, relazioni, sviluppi) |

### 4.7 Risultati e Impatto — ✅ **Operativa e verificata**
| Sotto-sezione | Campi Principali | Stato | Note |
|---------------|------------------|-------|------|
| **Risultati e impatto** (13 campi) | Titolo, descrizione, attribuzione (Generato direttamente / Facilitato dalla Fondazione / Segnalato dai partecipanti), ambito (6 valori: Economico/Sociale/Territoriale/Istituzionale/Relazionale/Culturale), periodo, beneficiari, collaborazioni, nuove relazioni, opportunità, progetti, ricaduta economica (sensitive), evidenze (multi-ref documenti), note | ✅ | Distinzione tripartita attribuzione; evidenze collegate a documenti |

### 4.8 Archivio e Gestione — ✅ **Operative e verificate** (con limiti)
| Sotto-sezione | Campi Principali | Stato | Limiti Noti |
|---------------|------------------|-------|-------------|
| **Documenti** (10 campi) | Nome, tipo (9 valori), linkedType (select), linkedId (ref-dynamic), accesso (Tutti/Segreteria/Direzione), data, fileData (base64), fileName, note | ✅ | Un file per scheda; limite 900KB; no anteprima; no versioning; no ricerca contenuto |
| **Collegamenti** (5 campi) | fromType, fromId, toType, toId, nota | ✅ | Grafo libero tra qualsiasi due entità |
| **Report** (9 report) | Vedi sezione 11 | ✅ | CSV (Excel) + stampa PDF |
| **Utenti** (6 campi) | Nome, email, ruolo (3 valori), attivo, password (hash), passwordHash (hidden) | ✅ | Solo Direttore gestisce; auth solo locale |
| **Registro attività** | Timestamp, utente, azione, tipo entità, label, summary (max 600 voci FIFO) | ✅ | Export CSV |
| **Impostazioni** | Categorie soci personalizzabili, backup/ripristino JSON, rimuovi dati demo, reset completo | ✅ | |

### 4.9 Funzionalità Dichiarate ma NON Implementate (sez. 13 richiesta originale) — ❌ **Mancanti**
- Promemoria automatici scadenze/attività
- Segnalazioni opportunità da seguire
- Supporto preparazione report (oltre export manuale)
- Individuazione relazioni/collegamenti automatici
- Analisi engagement soci (oltre presenze eventi)

---

## 5. Modello dei Dati e Collegamenti tra le Sezioni

### 5.1 Entità Principali (13 tipi in `store.js:TYPES`)
```
contacts         ← Anagrafica (Persone + Organizzazioni)
affiliations     ← Ruoli nel tempo (Persona ↔ Organizzazione)
members          ← Soci (collegati a contacts)
payments         ← Quote/Pagamenti (collegati a members)
activities       ← Attività/Relazioni (collegano tutto)
opportunities    ← Opportunità (collegate a events, projects, calls)
calls            ← Bandi/Finanziamenti (collegati a projects, opportunities)
projects         ← Progetti/Collaborazioni (collegati a opportunities, calls, events)
events           ← Eventi/Jazz'Inn (collegati a results, opportunities, projects)
results          ← Risultati/Impatto (collegati a documents, projects, events)
documents        ← Archivio documentale (collegati a qualsiasi entità via linkedType/linkedId)
links            ← Collegamenti liberi (fromType/fromId → toType/toId)
users            ← Utenti e accessi
```

### 5.2 Relazioni Chiave (verificate in `schema.js` e `store.js:related()`)

| Da | Verso | Tipo Relazione | Campi Coinvolti |
|----|-------|----------------|-----------------|
| `contacts` (Persona) | `affiliations` | 1:N | `affiliations.personId` → `contacts.id` (filter: Persona) |
| `contacts` (Organizzazione) | `affiliations` | 1:N | `affiliations.orgId` → `contacts.id` (filter: Organizzazione) |
| `contacts` | `members` | 1:1 | `members.contactId` → `contacts.id` |
| `members` | `payments` | 1:N | `payments.memberId` → `members.id` |
| `activities` | `contacts` (persone) | N:M | `activities.people[]` → `contacts.id` (filter: Persona) |
| `activities` | `contacts` (org) | N:M | `activities.orgs[]` → `contacts.id` (filter: Organizzazione) |
| `activities` | `members` | N:M | `activities.members[]` → `members.id` |
| `activities` | `opportunities` | N:1 | `activities.opportunityId` → `opportunities.id` |
| `activities` | `calls` | N:1 | `activities.callId` → `calls.id` |
| `activities` | `projects` | N:1 | `activities.projectId` → `projects.id` |
| `activities` | `events` | N:1 | `activities.eventId` → `events.id` |
| `opportunities` | `events` | N:1 | `opportunities.eventId` → `events.id` (origine) |
| `opportunities` | `projects` | N:1 | `opportunities.projectId` → `projects.id` (derivato) |
| `opportunities` | `calls` | N:1 | `opportunities.callId` → `calls.id` |
| `projects` | `opportunities` | N:1 | `projects.opportunityId` → `opportunities.id` |
| `projects` | `calls` | N:1 | `projects.callId` → `calls.id` |
| `projects` | `events` | N:1 | `projects.eventId` → `events.id` |
| `projects` | `contacts` | N:M | `projects.subjects[]` → `contacts.id` |
| `events` | `contacts` (partecipanti) | N:M | `events.participants[]` → `contacts.id` (filter: Persona) |
| `events` | `contacts` (org) | N:M | `events.orgs[]` → `contacts.id` (filter: Organizzazione) |
| `events` | `members` | N:M | `events.members[]` → `members.id` |
| `results` | `documents` | N:M | `results.evidence[]` → `documents.id` |
| `documents` | *qualsiasi* | N:1 | `documents.linkedType` + `documents.linkedId` (dinamico) |
| `links` | *qualsiasi → qualsiasi* | N:M | `links.fromType/fromId` → `links.toType/toId` |

### 5.3 Pattern "Evento → Relazione → Opportunità → Progetto → Risultato"
Il CRM supporta esplicitamente questo flusso attraverso:
1. **Eventi** (`events`) → campi narrativi: `proposalsText`, `relationshipsText`, `outcomesText`
2. **Collegamenti** (`links`) → tracciano esplicitamente: `evento → opportunità → progetto → risultato`
3. **Attività** (`activities`) → documentano i passaggi intermedi con date e prossimi passi
4. **Risultati** (`results`) → campi `opportunitiesText`, `projectsText`, `collaborationsText`, `newRelationshipsText` + `evidence` (documenti)

---

## 6. Gestione dei Soci, Quote e Pagamenti

### 6.1 Soci (`members`) — ✅ **Operativo**
| Campo | Tipo | Note |
|-------|------|------|
| `contactId` | ref → contacts | Obbligatorio, persona o organizzazione |
| `memberType` | select | 6 opzioni base, configurabili in Impostazioni |
| `joinDate` | date | Data adesione |
| `status` | select | Attivo / Non rinnovato / Cessato / Da verificare |
| `internalRole` | text | Deleghe e incarichi (testo libero) |
| `participation` | textarea | Partecipazione alla vita della Fondazione (qualitativo) |
| `certainty` | select | Documentato / Ricostruito / Da verificare |
| `notes` | textarea | Note libere |

**Separazione chiave (verificata nel codice)**: La **regolarità amministrativa** (stato + quote) è distinta dalla **partecipazione attiva** (campo `participation` + attività collegate via `activities.members`).

### 6.2 Quote e Pagamenti (`payments`) — ✅ **Operativo con calcoli automatici**
| Campo | Tipo | Note |
|-------|------|------|
| `memberId` | ref → members | Obbligatorio, `sensitive: true` |
| `year` | number | Anno competenza, `sensitive` |
| `type` | select | Ordinaria / Straordinaria, `sensitive` |
| `amountDue` | currency | Importo dovuto, `sensitive` |
| `amountPaid` | currency | Importo versato **in questa riga**, `sensitive` |
| `dueDate` | date | Scadenza, `sensitive` |
| `paidDate` | date | Data versamento, `sensitive` |
| `receipt` | text | Ricevuta/riferimento, `sensitive` |
| `certainty` | select | Documentato / Ricostruito / Da verificare, `sensitive` |
| `notes` | textarea | Note, `sensitive` |

**Logica implementata in `store.js:quoteStatus(memberId)`**:
- Calcola totale dovuto, totale versato, saldo per socio
- Identifica rate aperte (saldo > 0.001)
- Classifica rate in ritardo (`daysUntil < 0`) e in scadenza 30gg (`0 <= daysUntil <= 30`)
- **Supporta versamenti parziali/multipli**: una riga per ogni versamento

**Limite**: Nessuna generazione automatica quote per nuovo anno (inserimento manuale).

### 6.3 Permessi su Dati Economici — ✅ **Verificato**
- Campi `sensitive: true` → visibili solo se `canFinance()` = Direttore o Segreteria
- Collaboratori vedono le schede ma **non** gli importi
- Report "Soci" e "Quote" accessibili solo a Direttore/Segreteria

---

## 7. Gestione di Attività, Relazioni, Opportunità e Progetti

### 7.1 Attività e Relazioni (`activities`) — ✅ **Operativo (Entità Centrale)**
- 7 tipi: Incontro, Telefonata, Email, Partecipazione a evento, Collaborazione, Decisione, Attività svolta, Follow-up
- Multi-riferimento a: persone, organizzazioni, soci, opportunità, bandi, progetti, eventi
- **Prossimo passo** + **scadenza follow-up** per gestione task
- Storico per contatto via `store.js:activitiesFor(type, id)` — usato nel dettaglio scheda

### 7.2 Opportunità (`opportunities`) — ✅ **Operativo**
**Stati pipeline** (ordinati): Nuova → In valutazione → In corso → Trasformata in progetto → Conclusa / Archiviata
**Priorità**: Alta / Media / Bassa
**Collegamenti**: evento origine, progetto derivato, bando collegato, persone/org coinvolte, referente interno
**Limite**: Trasformazione in progetto è manuale (nessuna automazione)

### 7.3 Bandi e Finanziamenti (`calls`) — ✅ **Operativo**
**7 stati**: Da valutare → Di interesse → Candidatura in preparazione → Presentata → Finanziata / Non finanziata / Scaduta
**Partner**: multi-ref a organizzazioni
**Collegamenti**: a progetti, opportunità, documenti

### 7.4 Progetti e Collaborazioni (`projects`) — ✅ **Operativo**
**Stati**: In idea → In avvio → In corso → Concluso / Sospeso
**Avanzamento**: percentuale (0-100%)
**Responsabilità**: campo testo libero (ruoli, compiti)
**Risultati**: `resultsSummary` + collegamento a `results` via `links` e `evidence`
**Soggetti coinvolti**: multi-ref a `contacts`

---

## 8. Gestione di Eventi e Jazz'Inn

### 8.1 Eventi (`events`) — ✅ **Operativo con Focus Jazz'Inn**
| Categoria Campi | Campi |
|-----------------|-------|
| **Identificazione** | title, type (Jazz'Inn/Convegno/Seminario/Incontro/Assemblea/Altro), edition |
| **Date/Luogo** | dateStart, dateEnd, place |
| **Descrizione** | description (textarea) |
| **Partecipanti** | participants (persone), orgs (organizzazioni), members (soci), partners (org), caseGivers (persone), facilitators (persone) — tutti multi-ref |
| **Contenuto Evento** | tablesText (tavoli/attività), relationshipsText (incontri/relazioni sviluppate) |
| **Post-Evento** | proposalsText (proposte/collaborazioni nate), outcomesText (risultati/sviluppi successivi) |
| **Note** | notes |

**Punto di forza verificato**: I 4 campi testuali post-evento (`tablesText`, `relationshipsText`, `proposalsText`, `outcomesText`) permettono di documentare **cosa nasce dopo l'evento** senza forzare una struttura rigida. Sono ricercabili via `searchAll()`.

### 8.2 Collegamenti Post-Evento
- `links` da `events` → `opportunities` (es. "Opportunità nata durante l'evento")
- `links` da `opportunities` → `projects` (es. "Trasformata in progetto")
- `links` da `events` → `results` (es. "Risultato sviluppato dopo l'evento")
- `links` da `projects` → `results` (es. "Impatto del progetto")

---

## 9. Risultati e Impatto

### 9.1 Risultati (`results`) — ✅ **Operativo**
| Campo | Tipo | Valori/Note |
|-------|------|-------------|
| `attribution` | select | **Generato direttamente** / **Facilitato dalla Fondazione** / **Segnalato dai partecipanti** |
| `category` | select | Economico / Sociale / Territoriale / Istituzionale / Relazionale / Culturale |
| `periodStart` / `periodEnd` | date | Periodo di riferimento |
| `beneficiariesText` | text | Beneficiari coinvolti |
| `collaborationsText` | textarea | Collaborazioni attivate |
| `newRelationshipsText` | textarea | Nuove relazioni sviluppate |
| `opportunitiesText` | textarea | Opportunità generate |
| `projectsText` | textarea | Progetti avviati |
| `economicImpact` | currency | `sensitive: true` — solo Direttore/Segreteria |
| `evidence` | multi-ref → documents | Evidenze documentali |

**Logica**: La distinzione tripartita sull'attribuzione è **centrale** per il report assembleare e l'accountability.

---

## 10. Documenti e Archivio

### 10.1 Documenti (`documents`) — ✅ **Operativo con Limiti Noti**
| Campo | Tipo | Note |
|-------|------|------|
| `name` | text | Obbligatorio |
| `type` | select | 9 valori: Ricevuta, Verbale, Convenzione, Presentazione, Candidatura, Rendicontazione, Documentazione evento, Report, Altro |
| `linkedType` | select | Sezione collegata (da `entityTypes`: 11 valori) |
| `linkedId` | ref-dynamic | Scheda collegata (opzioni cambiano in base a `linkedType`) |
| `access` | select | **Tutti** / **Segreteria** / **Direzione** — filtra visibilità |
| `uploadDate` | date | Data caricamento |
| `fileData` | hidden (base64) | Contenuto file — **limite 900.000 byte** |
| `fileName` | file | Input file + nome compilato automaticamente |
| `notes` | textarea | Note |

### 10.2 Limiti Verificati nel Codice
| Limite | Causa | Impatto |
|--------|-------|---------|
| **1 file per scheda** | `input type="file"` singolo (no `multiple`) | Per allegare N file servono N schede documento |
| **900 KB/file** | `ui.js:onChange` → `if (file.size > 900000)` | Hardcoded; PDF verbali/presentazioni pesanti non allegabili |
| **Base64 in localStorage** | `FileReader.readAsDataURL()` | Occupa ~33% in più spazio; limite totale localStorage ~5-10MB |
| **No anteprima** | Solo link `<a href="data:...">` con `download` | Utente deve scaricare per vedere contenuto |
| **No ricerca contenuto** | `fileData` escluso da `store.js:searchAll()` | Testo dentro PDF/Word non ricercabile |
| **No versioning** | Sovrascrittura manuale = nuova scheda | Storico versioni non gestito |

### 10.3 Collegamenti (`links`) — ✅ **Operativo**
Grafo libero bidirezionale tra qualsiasi due entità con nota descrittiva. Usato per tracciare il flusso evento → opportunità → progetto → risultato.

---

## 11. Report e Analisi dell'Engagement

### 11.1 Report Disponibili (9) — ✅ **Operativi e Verificati**
Tutti con export CSV (separatore `;`, BOM UTF-8 per Excel) e stampa PDF (`window.print()`):

| ID | Titolo | Accesso | Righe | Colonne Chiave |
|----|--------|---------|-------|----------------|
| `soci` | Situazione associativa | Dir/Seg | 1 per socio | Tipologia, adesione, stato, deleghe, dovuto, versato, saldo, attendibilità |
| `quote` | Quote, scadenze e pagamenti | Dir/Seg | 1 per versamento | Socio, anno, tipo, scadenza, dovuto, versato, saldo, data vers., ricevuta, note |
| `opportunita` | Opportunità aperte e follow-up | Tutti | Opp. non conclusive | Titolo, origine, org, referente, stato, priorità, scadenza, prossimo passo |
| `bandi` | Bandi e finanziamenti | Tutti | Tutti i bandi | Titolo, ente, scadenza, finanziamento, stato, referente, partner |
| `progetti` | Progetti e collaborazioni | Tutti | Tutti i progetti | Titolo, stato, avanzamento %, date, referente, soggetti, risultati |
| `attivita` | Attività e relazioni | Tutti | Storico completo | Data, tipo, titolo, persone, org, descrizione, prossimo passo, scadenza |
| `eventi` | Eventi e Jazz'Inn | Tutti | Tutti gli eventi | Titolo, tipo, edizione, date, luogo, partecipanti, org, proposte, sviluppi |
| `impatto` | Risultati e impatto | Tutti | Tutti i risultati | Titolo, contributo, ambito, periodo, collaborazioni, nuove relazioni, progetti, ricaduta € |
| `assemblea` | Riepilogo per l'assemblea annuale | Tutti | 11 KPI fissi | Persone, org, soci totali/attivi, attività, eventi, opportunità, bandi, progetti, risultati, impatto € |

### 11.2 Analisi Engagement Soci — **STATO ATTUALE**
| Dimensione | Raccolta Attuale | Sufficiente per Report Assembleare? |
|------------|------------------|--------------------------------------|
| **Regolarità amministrativa** | ✅ Completa (stato, quote, pagamenti) | Sì |
| **Presenze eventi** | ⚠️ Parziale (elenco partecipanti per evento, no conteggio per socio) | No — serve query aggregata |
| **Attività/relazioni** | ✅ Completa (collegate via `activities.members`) | Sì per dettaglio, no per sintesi |
| **Ruoli/incarichi** | ⚠️ Solo campo testo libero `internalRole` (no storico) | No |
| **Contributi economici** | ⚠️ Solo quote + `economicImpact` in risultati (no donazioni/sponsor) | Parziale |
| **Risultati attribuibili** | ✅ Via `results` collegati a progetti/eventi | Sì per dettaglio |
| **Network relazionale** | ⚠️ Tracciabile via `links` ma non aggregato | No |

**Conclusione**: I dati grezzi ci sono, ma **mancano viste aggregate/query SQL** per produrre un'analisi engagement per socio (presenze, ore, ruoli, contributi, risultati) senza elaborazione manuale. Questo richiede database centrale (vedi sviluppi futuri).

---

## 12. Utenti, Permessi e Sicurezza

### 12.1 Modello Utenti (`users`) — ✅ **Operativo**
| Campo | Tipo | Note |
|-------|------|------|
| `name` | text | Obbligatorio |
| `email` | email | |
| `role` | select | **Direttore** / **Segreteria** / **Collaboratore** |
| `active` | checkbox | Account attivo |
| `password` | password | Input nuova password (non salvata) |
| `passwordHash` | hidden | Hash FNV-1a con salt `"crm-ampioraggio::"` |

### 12.2 Matrice Permessi — ✅ **Verificata in `store.js`**

| Azione | Direttore | Segreteria | Collaboratore |
|--------|-----------|------------|---------------|
| Vede tutto | ✅ | ✅ | ✅ (solo lettura) |
| Crea/modifica/elimina schede | ✅ | ✅ | ❌ |
| Gestisce utenti | ✅ | ❌ | ❌ |
| Vede registro attività | ✅ | ❌ | ❌ |
| Vede impostazioni | ✅ | ❌ | ❌ |
| Vede dati economici (`sensitive`) | ✅ | ✅ | ❌ (nascosti via `canViewField`) |
| Report "Soci" e "Quote" | ✅ | ✅ | ❌ |
| Export/Import backup | ✅ | ❌ | ❌ (solo in Impostazioni, admin) |

### 12.3 Criticità Sicurezza — **NON RISOLTE** (verificate nel codice)
| Problema | Gravità | Note |
|----------|---------|------|
| Hash FNV-1a client-side (non bcrypt/scrypt/PBKDF2) | Alta | Hash visibile in DevTools; non resistente a brute-force |
| Nessun logout automatico per inattività | Media | Sessione persiste finché `currentUserId` in localStorage |
| Nessun reset password (serve Direttore) | Media | Nessun flusso email/recovery |
| Nessun 2FA | Media | Non implementabile senza backend |
| `localStorage` accessibile da qualsiasi script stessa origine | Alta | XSS = furto dati completi |
| Nessun rate limiting login | Media | Brute-force possibile lato client |

### 12.4 First Run
Se `users.length === 0` → form creazione primo account (ruolo Direttore forced). Account di esempio: "Direzione (esempio)" / password `admin` (da cambiare subito).

---

## 13. Backup e Ripristino

### 13.1 Funzionalità Implementate — ✅ **Operative**
| Funzione | Implementazione | Verificata in |
|----------|-----------------|---------------|
| **Scarica copia di sicurezza** | `Store.exportAll()` → JSON completo (state + users + audit + settings) | `ui.js:export-json`, self-test "persistence" |
| **Ripristina da file** | `Store.importData(text)` → parse JSON, valida `version:1`, sostituisce state, `currentUserId=null` | `ui.js:import-json`, `store.js:importData()` |
| **Rimuovi dati di esempio** | `Store.clearDemoRecords()` → svuota tutte le entità tranne `users`, azzera audit, `demo=false` | `ui.js:clear-demo`, `store.js:clearDemoRecords()` |
| **Reset completo** | `Store.resetAll()` → `seed()` fresco, `demo=false` | `ui.js:reset-all`, `store.js:resetAll()` |

### 13.2 Limiti — ⚠️ **Parziali**
| Limite | Conseguenza |
|--------|-------------|
| Backup solo manuale | Utente deve ricordarsi; rischio perdita se browser pulito |
| Nessun auto-backup periodico | Non implementato (richiederebbe service worker / IndexedDB) |
| Ripristino = sovrascrittura totale | Nessun merge selettivo; rilogin obbligatorio |
| Nessuna verifica integrità file | `importData` fa solo `JSON.parse` + check `version:1` |
| Backup include allegati (base64) | File JSON può diventare grande (>5MB) |

---

## 14. Test Eseguiti e Verifiche Mancanti

### 14.1 Verifiche Eseguite (da `craft.json` e `checks/round-0/self-test.json`) — ✅ **Completate**

| Test | Eseguito | Risultato | Dettaglio |
|------|----------|-----------|-----------|
| Build (compileall) | ✅ | Passed | Python syntax check |
| Screenshot app | ✅ | Passed | 1422×804, Chrome headless |
| Self-test gioco (7 step) | ✅ | Passed | login, mechanics-original, hud, move (12/12 sezioni, 36 schede), act (crea contatto 6→7), persistence (modifica salvata dopo reload), reports (assemblea 11 righe) |
| Mechanics (valori decompilati) | ✅ | Passed | 37 valori in `mechanics.json`, 17 da originale con indirizzi funzione, 20 regole CRM |
| Credits | ✅ | Passed | README + CREDITS.md presenti |

### 14.2 Verifiche NON Eseguite — ❌ **Mancanti**
| Area | Test Mancanti |
|------|---------------|
| **Unit test `store.js`** | `quoteStatus`, `related`, `searchAll`, permessi (`canFinance`, `canViewField`, `canAdmin`), `hashPassword`, import/export |
| **Edge case** | File >900KB, import JSON corrotto/malformato, localStorage quota exceeded, multi-tab concorrenza |
| **Accessibilità** | Screen reader, navigazione solo tastiera, contrasto colori, label form |
| **Stampa PDF** | Solo verifica generazione HTML (`printReport`); non testata stampa reale su OS diversi |
| **Cross-browser** | Solo Chrome headless; non testato Safari, Firefox, Edge |
| **Sicurezza** | Penetration test, XSS, CSRF, brute-force login, audit trail immodificabilità |
| **Performance** | Caricamento con 1000+ record, ricerca full-text, export grandi moli dati |
| **Migrazione dati** | Test import/export round-trip con dati reali, compatibilità versioni future |

---

## 15. Criticità Tecniche Conosciute

| # | Componente | Problema | Conseguenza Pratica | Soluzione Ipotizzabile |
|---|------------|----------|---------------------|------------------------|
| 1 | **Architettura dati** | `localStorage` solo locale, nessun DB centrale | **Impossibile uso condiviso 2 PC** senza sync manuale backup/ripristino | Backend (Supabase, PocketBase, Firebase) + API REST/Realtime |
| 2 | **Allegati** | Limite 900KB/file, base64 in localStorage | Non si allegano PDF verbali completi, presentazioni pesanti, rendicontazioni | Object storage esterno (S3, Supabase Storage, Cloudflare R2) |
| 3 | **Autenticazione** | Hash FNV-1a client-side, niente sessioni server, niente 2FA | Sicurezza debole; hash visibile in DevTools; no reset password | Auth server-side (JWT, bcrypt, refresh token, email recovery) |
| 4 | **Concorrenza** | Nessun locking, ultimo salva vince | Se 2 utenti aprono stessa scheda, modifiche perse | Optimistic locking (version/timestamp) o backend con transazioni |
| 5 | **Quote annuali** | Nessuna generazione automatica | Inserimento manuale ripetitivo, rischio dimenticanze | Job scheduler (cron) o funzione "Genera quote anno successivo" |
| 6 | **Ricerca documenti** | `fileData` (base64) escluso da `searchAll` | Contenuto PDF/Word non ricercabile | Estrazione testo lato client (pdf.js) o server-side (OCR) |
| 7 | **Report assemblea** | Solo 11 KPI fissi, no drill-down, no grafici | Limitato per presentazione assemblea | Report builder configurabile + chart.js / viste materializzate DB |
| 8 | **Engagement soci** | Nessun indicatore calcolato (presenze, ore, contributi) | Analisi manuale, non sistematica | Viste aggregate / query SQL su DB centrale |
| 9 | **Backup** | Solo manuale | Rischio perdita dati se browser pulito | Auto-backup periodico (IndexedDB + service worker) o backend |
| 10 | **Tablet UX** | Sidebar → scroll orizzontale, gruppi nascosti | Navigazione meno intuitiva su tablet | Hamburger menu + drawer laterale su mobile |
| 11 | **Validazione import** | `importData` fa parse JSON ma validazione minima | File corrotti o versione diversa possono rompere stato | Schema validation (Zod/JSON Schema) + migrazione versioni |
| 12 | **Audit log** | Solo 600 voci FIFO, non queryabile per entità | Storico parziale, difficile tracciare vita di una scheda | Tabella audit separata con indici, retention configurabile |

---

## 16. STATO DEL PROGETTO E SVILUPPI CONCORDATI

### 16.1 Fase Attuale
**FASE 1 — ANALISI COMPLETA E VERIFICA COMPRENSIONE** ✅ **COMPLETATA** (18 dicembre 2026)

### 16.2 Sviluppi Futuri Concordati (da realizzare nelle fasi successive)
> **Stato**: **Decisione ancora da prendere** su architettura backend. Nessuno autorizzato all'implementazione.

| Obiettivo | Descrizione | Prerequisito | Decisione Richiesta |
|-----------|-------------|--------------|---------------------|
| **1. Miglioramento della sidebar e della navigazione** | Hamburger menu su mobile, drawer laterale, gruppi visibili su tablet, active state persistente | Nessuno (solo CSS/JS) | Sì/No — può partire indipendente |
| **2. Pubblicazione su GitHub con repository privato** | Push codice `app/` su repository privato | Nessuno | Sì/No |
| **3. Pubblicazione online tramite Netlify, previa verifica di compatibilità** | Hosting statico + HTTPS + CDN + custom domain | **Solo se + backend** (altrimenti localStorage non condiviso) | Sì/No (vincolato a backend) |
| **4. Utilizzo condiviso da parte di Segreteria e Direzione su due PC Windows** | Accesso simultaneo da due postazioni con dati sincronizzati | **Database centralizzato + auth reale** (prerequisito assoluto) | **Obiettivo primario — richiede backend** |
| **5. Account personali e autenticazione reale** | JWT, bcrypt, sessioni, reset password email, 2FA opzionale | Backend auth | Vincolato a #4 |
| **6. Database centralizzato e sincronizzazione dei dati** | PostgreSQL/SQLite + sync realtime, dati condivisi | **Scelta backend** (Supabase / PocketBase / Firebase / Self-hosted) | **Prerequisito per #4, #5, #7, #8, #9, #10** |
| **7. Possibilità di installazione del CRM sui due PC, mantenendo anche l'accesso tramite browser** | PWA (manifest + service worker) o Tauri/Electron + accesso browser | Backend + PWA | Vincolato a #6 |
| **8. Archivio documentale persistente, con gestione di più documenti e senza limiti artificiali nell'applicazione** | Storage esterno, upload multipli, anteprima PDF, versioning, ricerca contenuto | Backend + Object Storage | Vincolato a #6 |
| **9. Riepilogo assembleare più completo** | Drill-down per socio, grafici trend anno su anno, export PDF impaginato | DB per query aggregate (o migliorabile in locale con JS) | Parzialmente indipendente |
| **10. Analisi dell'engagement e delle attività dei soci** | Presenze, attività, ruoli, contributi, risultati per socio — oltre eventi | DB per query SQL aggregate / viste materializzate | Vincolato a #6 |

### 16.3 Alternative Backend da Valutare (per obiettivo #6)

| Soluzione | Pro | Contro | Sforzo Stimato | Note |
|-----------|-----|--------|----------------|------|
| **Supabase** (PostgreSQL + Auth + Storage + Realtime) | Open source, self-hostable, tier free generoso, DX ottima, PostgREST auto-API | Vendor lock-in parziale | 2-4 settimane | Migrazione `store.js` → `store-api.js` incrementale |
| **PocketBase** (SQLite + Auth + Admin UI + Realtime) | Single binary, molto leggero, ideale team piccolo, gratis, admin UI inclusa | SQLite (meno concorrenza di PG) | 1-3 settimane | Più semplice per team 2-5 persone |
| **Firebase** (Firestore + Auth + Storage) | Managed, realtime nativo, SDK maturi | Vendor lock-in forte, costi a scalare | 2-3 settimane | Meno controllo su dati |
| **Self-hosted VPS + PostgreSQL + API custom** | Controllo totale, nessun lock-in, GDPR facile (EU) | Manutenzione server, backup, SSL, costi hosting | 4-8 settimane | Massima sovranità |

**Raccomandazione tecnica (da validare)**: L'architettura `Store` (singleton con API ben definite: `list`, `find`, `create`, `update`, `remove`, `quoteStatus`, `related`, `searchAll`, `exportAll`, `importData`) permette migrazione **incrementale** sostituendo solo `store.js` con `store-api.js` che chiama API REST/Realtime, mantenendo `ui.js` e `schema.js` intatti.

### 16.4 Problemi Aperti Bloccanti
1. **Nessuna decisione su backend** — Bloccante per obiettivi #4, #5, #6, #7, #8, #10
2. **Budget/risorse non definiti** — Influisce su scelta Supabase (managed) vs PocketBase (self-hosted)
3. **Tempistica non definita** — Influisce su scope per fase 2
4. **Requisiti GDPR/privacy non specificati** — Influisce su scelta hosting (EU vs US)

---

## 17. REGOLE PER LE SUCCESSIVE MODIFICHE

> **Vincolanti per ogni fase di sviluppo futura. Ogni assistente deve rispettarle.**

1. **NON riscrivere il CRM da zero.** L'architettura `Schema` → `Store` → `UI` è solida e funzionale. Si interviene per moduli.

2. **NON eliminare funzionalità esistenti senza autorizzazione esplicita.** La conservazione delle funzionalità già realizzate è priorità assoluta.

3. **NON cambiare tecnologia o architettura senza motivazione documentata e approvazione.** Qualsiasi migrazione (es. localStorage → API) deve essere motivata, pianificata e approvata prima di iniziare.

4. **Procedere per interventi circoscritti e progressivi.** Un modulo/sezione alla volta (es. prima `users` + auth, poi `contacts`, poi `documents` + storage). Niente "big bang".

5. **Prima di ogni intervento rilevante proteggere il progetto con un backup.** Scaricare copia JSON da Impostazioni → "Scarica copia di sicurezza" e verificare che sia leggibile. Documentare nel README (STATO DEI LAVORI).

6. **Verificare ogni modifica prima di passare alla successiva.** Eseguire self-test (`node main.js --self-test`) + verifica manuale della sezione modificata. Non dichiarare completato senza verifica.

7. **NON dichiarare una funzionalità completata senza averla verificata.** Distinguere sempre: "codice scritto" vs "testato e funzionante".

8. **NON effettuare operazioni distruttive sui dati senza autorizzazione.** Cancellazione dati, migrazione irreversibile, reset richiedono: backup JSON verificato + approvazione esplicita utente.

9. **Aggiornare la documentazione al termine di ogni fase.** Questo README (sezioni STATO DEI LAVORI, eventuali nuove criticità, decisioni prese) deve riflettere lo stato reale del progetto.

---

## 18. Istruzioni di Avvio e Utilizzo (Riferimento Rapido)

### 18.1 Avvio Locale
```bash
# Opzione 1: Doppio clic su app/index.html (consigliato)
# Opzione 2: Server locale (evita restrizioni file://)
cd app && python -m http.server 8080
# Apri http://localhost:8080
```

### 18.2 Primo Accesso
- Utente: **Direzione (esempio)**
- Password: **`admin`**
- **Subito dopo**: Cambia password da Impostazioni → Utenti o crea nuovo account Direttore

### 18.3 Operazioni Quotidiane Sicure
1. **Backup frequente**: Impostazioni → "Scarica copia di sicurezza" (file JSON)
2. **Ripristino**: Impostazioni → "Ripristina da file" (sovrascrive tutto, rilogin)
3. **Rimuovi dati demo**: Impostazioni → "Rimuovi i dati di esempio" (mantiene utenti)
4. **Reset completo**: Impostazioni → "Ricomincia da zero" (irreversibile)

### 18.4 Self-Test (Richiede Node.js + Chrome)
```bash
cd app
python main.py --self-test test.json
# Oppure: node main.js --self-test test.json
```

---

## 19. Informazioni NON Verificate Direttamente in Questa Sessione

| Informazione | Fonte | Stato |
|--------------|-------|-------|
| Login effettivo con `admin` / "Direzione (esempio)" | `app/README.md`, `store.js:seed()` | ⚠️ Dichiarato, non testato |
| Rendering esatto 12 sezioni in UI | `self-test.json` ("12/12 sezioni, 36 schede") | ⚠️ Solo output test |
| Apertura CSV in Excel (separatore `;`, BOM UTF-8) | `ui.js:downloadCSV` | ⚠️ Codice corretto, non testato apertura reale |
| Stampa PDF via `window.print()` | `ui.js:printReport` | ⚠️ HTML generato verificato, stampa non testata |
| Comportamento su Safari/Firefox/Edge | `app/README.md` dichiara "consigliato Chrome/Edge" | ⚠️ Non testato |
| Limite `localStorage` ~5-10MB per origin | Conoscenza generale browser | ⚠️ Non misurato su questo progetto |
| Decompilazione 11 funzioni `chrome_proxy.exe` | `MECHANICS.md`, `investigation.cany/` | ⚠️ Processo documentato, non rieseguito |
| Assenza stringhe CRM nel target | `MECHANICS.md` evidence IDs | ⚠️ Ricerche documentate, non rieseguito |
| Funzionamento `main.py --self-test` | `craft.json`, `checks/round-0/` | ⚠️ Output verificati nei log, non rilanciato |
| Dati demo esatti (nomi, email, importi) | `store.js:seed()` | ⚠️ Struttura verificata, contenuto non testato in UI |

> **Regola**: Queste informazioni sono riportate per completezza ma **non devono essere considerate verificate** fino a test diretto.

---

## 20. Changelog README

| Data | Versione | Modifiche |
|------|----------|-----------|
| 2026-12-18 | 1.0 | Creazione iniziale documento di continuità basato su analisi completa FASE 1 |
| 2026-12-18 | 2.0 | **Aggiornamento completo per allineamento a requisiti**: aggiunte sezioni 5 (Modello dati), 6-10 (dettaglio per area funzionale), 11 (Engagement), 16 (Stato progetto e sviluppi concordati con 10 obiettivi), 17 (Regole modifiche 9 punti), 19 (Info non verificate). Migliorata distinzione stato verificato/parziale/mancante/futuro/da decidere. |

---

*Fine del documento. Questo README deve essere aggiornato a ogni fase completata.*

## Aggiornamento — 19 dicembre 2026

### Report per l'assemblea annuale
- Il riepilogo assembleare mantiene gli indicatori numerici e aggiunge una panoramica grafica delle principali aree.
- Sono disponibili elenchi analitici per soci, interazioni e attività, eventi/Jazz'Inn, sviluppi, bandi e finanziamenti, progetti e collaborazioni, risultati e impatto.
- Le tabelle riportano, dove disponibili, date, titoli, proponenti, partecipanti, partner, soggetti coinvolti, stati e descrizioni.
- L'esportazione CSV include anche righe di dettaglio per le principali sezioni; la stampa del report comprende le nuove sezioni.
- I conteggi e gli elenchi usano esclusivamente le date e i collegamenti presenti nelle schede. Le anagrafiche dei soci sono indicate come fotografia attuale, non come ricostruzione storica.

### Profili dei soci — contributi condivisi
- Nelle schede di Interazioni e attività è possibile indicare il socio che ha segnalato o proposto l'attività e il tipo di contributo (ad esempio segnalazione di opportunità, presentazione di un contatto o proposta progettuale).
- Nel profilo del socio compare una sezione dedicata ai contributi e alle opportunità condivise, con collegamento alla relativa attività e indicazione degli altri soggetti coinvolti.
- La partecipazione ordinaria e il contributo originato dal socio restano distinti.

### Limiti e cautele
- I nuovi campi sono facoltativi: le schede precedenti restano valide e non vengono riscritte.
- I dati mancanti non vengono dedotti automaticamente. Un socio è indicato come proponente solo se selezionato esplicitamente.
- Il report non attribuisce automaticamente al singolo socio i risultati di un'organizzazione alla quale è collegato.
- Le modifiche sono state controllate a livello di sintassi JavaScript; non è stato eseguito un collaudo completo in browser né un test su dati reali.

## Engagement soci — struttura dei dati (19 dicembre 2026)

- Il modello approvato prevede tre indicatori distinti: partecipazione, contributo ed engagement complessivo, con peso 50% / 50% per i primi due.
- Il calcolo è annuale e conserva la consultazione degli anni precedenti; per ogni socio il periodo utile decorre dalla data di adesione.
- Per evitare classificazioni ambigue, le schede di Interazioni e attività, Eventi e Progetti e collaborazioni distinguono ora i soci partecipanti dai soci che hanno contribuito. Resta disponibile il campo generico preesistente per non perdere compatibilità con le schede già compilate.
- Il socio proponente/segnalante e il tipo di contributo restano campi espliciti nell'attività.
- Il livello dati espone una funzione che raccoglie, per socio e anno, partecipazioni, contributi e collegamenti preesistenti non ancora classificati.
- Le registrazioni generiche pregresse non vengono automaticamente considerate partecipazione o contributo: sono restituite come non classificate, per evitare attribuzioni arbitrarie.
- Le percentuali non sono ancora calcolate: prima occorre approvare una scala/obiettivo annuale e i punteggi per tipologia di attività. Il solo rapporto tra conteggi non rappresenterebbe una percentuale di engagement equa e significativa.


## Aggiornamento 19 dicembre 2026 – primo calcolo engagement annuale

È stato introdotto un primo indicatore interno di engagement dei soci, separato dalla regolarità associativa:

- partecipazione: attività esplicitamente registrate nei campi “Soci partecipanti” (5 punti per interazione/attività ordinaria; 10 per partecipazione a evento o progetto; 15 per partecipazione a evento in base alla tipologia registrata);
- contributo: attività esplicitamente registrate nei campi “Soci che hanno dato un contributo”, “Socio proponente/segnalante”, “Soci che hanno contribuito all'organizzazione” o “Soci che contribuiscono al progetto” (5–20 punti secondo la tipologia);
- target iniziale: 50 punti per ciascuna componente; ogni componente è convertita in percentuale e limitata a 100; engagement complessivo = media delle due percentuali, quindi 50% partecipazione + 50% contributo;
- il conteggio annuale decorre dalla data di adesione del socio;
- i collegamenti generici preesistenti non vengono classificati automaticamente e restano esclusi dal punteggio, con evidenza dei record da verificare.

I punteggi sono parametri iniziali operativi, non una valutazione del valore del socio né una graduatoria. Devono essere validati dalla Fondazione prima di essere usati per confronti o comunicazioni ufficiali. Il profilo socio mostra il dettaglio dei record e dei punti; il report assembleare mostra l'engagement per socio quando è selezionato un anno solare. Nei periodi personalizzati il riepilogo engagement non viene calcolato.

**Limiti e verifiche:** la persistenza resta quella locale già prevista dal progetto (localStorage); il calcolo usa solo campi strutturati espliciti e le date presenti. Sono stati eseguiti i controlli di sintassi JavaScript (`node --check`) su `schema.js`, `store.js` e `ui.js`; non è stato eseguito un collaudo browser end-to-end.


### 19 dicembre 2026 – Navigazione contestuale in finestre sovrapposte
- Esteso il comportamento delle finestre sovrapposte a tutti i collegamenti interni alle sezioni del CRM che aprono una lista, una scheda o un report: non soltanto ai collegamenti del report assembleare.
- I collegamenti di approfondimento dentro una finestra possono aprire un ulteriore livello; la chiusura torna al dettaglio precedente e, chiudendo l'ultima finestra, si ritrova la schermata iniziale con filtri, pannelli e posizione conservati.
- La navigazione principale della sidebar resta invece una navigazione tra pagine, come concordato.
- Le finestre mostrano il contenuto completo della destinazione, inclusi titolo, azioni e collegamenti, con scorrimento indipendente.
- Verifiche eseguite: `node --check` su `ui.js` e controllo integrità ZIP. Non è stato eseguito un collaudo browser end-to-end; la gestione di tutti i flussi va quindi verificata nell'interfaccia.

## Aggiornamento report annuale engagement (19 dicembre 2026)
- Il report assembleare annuale mostra una sezione dedicata all'engagement dei soci, con partecipazione, contributo, punteggio complessivo e collegamenti da classificare.
- Ogni riga offre il collegamento al profilo del socio, dove sono consultabili le attività conteggiate e quelle non classificate.
- La sezione è disponibile nella modalità **Anno solare**; per un periodo personalizzato non viene mostrato un punteggio annuale impropriamente ricalcolato.
- L'esportazione CSV e la stampa/PDF del report assembleare includono anche il riepilogo annuale dell'engagement.
- I punteggi continuano a usare la regola già presente: 50% partecipazione + 50% contributo, con target di 50 punti per componente e decorrenza dalla data di adesione. I collegamenti non classificati sono esclusi.
- Verifiche eseguite in questa modifica: controllo sintattico JavaScript (`node --check`) superato. Non è stato eseguito un collaudo browser end-to-end in questa sessione.

### 19 dicembre 2026 – Report annuale più ordinato
- Le sezioni del report assembleare (panoramica, quadro soci, engagement, attività, eventi, sviluppi, bandi, progetti e risultati) sono ora organizzate in pannelli richiudibili, inizialmente chiusi per rendere la pagina più compatta.
- La sezione Engagement mostra una sintesi e permette di cercare un socio per nome/cognome; la tabella completa si apre con il pulsante «Mostra elenco completo» oppure digitando nella ricerca.
- La ricerca filtra i nominativi senza modificare i dati o il calcolo dei punteggi. Il dettaglio delle attività continua a essere consultabile dal profilo del socio.
- In stampa le sezioni vengono espanse per includere i contenuti nel report cartaceo/PDF.
- Verifiche eseguite: controllo sintassi JavaScript e integrità archivio ZIP. Non è stato eseguito un collaudo browser interattivo in questo ambiente.

### 19 dicembre 2026 – Dettagli dei report in finestra sovrapposta
- I collegamenti interni alle schede presenti nelle sezioni del report annuale aprono ora il dettaglio in una finestra sovrapposta, senza cambiare pagina o perdere la posizione nell'elenco.
- La finestra è scorrevole e si chiude con la X, cliccando fuori dal pannello o premendo Esc.
- Il comportamento si applica ai collegamenti di dettaglio nelle sezioni del report annuale, incluso «Vedi attività» nell'Engagement.
- Verifiche eseguite: controllo sintattico JavaScript e integrità dell'archivio ZIP. Non è stato eseguito un collaudo interattivo in browser.

## Aggiornamento 19 dicembre 2026 — distinzione tra pagine principali e approfondimenti

Corretta la gestione dei collegamenti interni: le sezioni principali e le schede aperte dalle liste vengono visualizzate come pagine complete. Le finestre sovrapposte sono riservate agli approfondimenti aperti da un report o dall'interno di una scheda completa; i collegamenti annidati nelle finestre mantengono l'apertura contestuale. In questo modo l'apertura di un report o di un progetto non viene più confinata in una finestra. Verificata la sintassi JavaScript; non eseguito un collaudo interattivo completo nel browser.

### 19 dicembre 2026 – Riepilogo annuale più leggibile
- Nel report assembleare gli indicatori tabellari caotici sono stati sostituiti da una panoramica compatta con quattro KPI, grafico per categoria e nota metodologica.
- Le sezioni di dettaglio restano consultabili esclusivamente tramite i menu a discesa.
- Aggiunta l'esportazione autonoma del riepilogo in CSV compatibile con Excel e in PDF tramite la funzione di stampa del browser.


### 19 dicembre 2026 – Grafico e report annuale completo
- Il quadro generale ora include un grafico SVG a barre con scala, griglia, categorie e valori numerici.
- L'esportazione Excel (CSV) comprende il riepilogo e tutte le sezioni di dettaglio presenti nei menu a discesa.
- Il PDF comprende il quadro generale, il grafico e tutte le tabelle di dettaglio, anche se i menu risultano chiusi nella schermata.
- Il documento completo usa le stesse regole di periodo e le stesse fonti dati del report visualizzato.
- Verifiche: sintassi JavaScript e integrità ZIP; nessun collaudo interattivo browser eseguito.

### 19 dicembre 2026 – Dashboard operativa «Situazione attuale»
- La schermata iniziale è stata riorganizzata per mettere in primo piano le azioni da gestire: scadenze superate o imminenti e sviluppi aperti senza prossimo passo o senza data del prossimo passo.
- Gli elementi da verificare sono ordinati per urgenza, con indicazione del motivo e collegamento diretto alla scheda. Le voci duplicate della stessa scheda sono evitate.
- Il quadro operativo è stato ridotto a sei indicatori cliccabili: soci attivi, sviluppi aperti, bandi da seguire, progetti in corso, scadenze e prossimi eventi.
- La parte inferiore mostra attività e sviluppi degli ultimi 30 giorni e alcuni conteggi di supporto per contatti, attività e risultati documentati.
- La schermata distingue i dati registrati dalle valutazioni: i conteggi non sono presentati come misura automatica della qualità delle relazioni o dell'impatto.
- Non sono stati modificati il report annuale, i dati o il modello di archiviazione. Le priorità sono ricavate dai campi già presenti nelle schede.
- Verifiche eseguite: controllo sintattico JavaScript superato. Non è stato eseguito un collaudo interattivo completo nel browser.

### 19 dicembre 2026 – Approfondimenti dal cruscotto

Dal cruscotto «Situazione attuale», i collegamenti a elenchi e schede si aprono in finestre sovrapposte. I collegamenti interni alle finestre possono aprire ulteriori livelli senza perdere il cruscotto e il relativo contesto. La navigazione delle altre sezioni resta invariata.


### 19 dicembre 2026 – Cruscotto operativo riorganizzato
- La schermata iniziale è stata ricostruita attorno alle tre domande concordate: cosa richiede attenzione, a che punto siamo e quali attività sono recenti o in arrivo.
- Le attenzioni sono ordinate in tre livelli (Urgente, Da fare a breve, Da monitorare), senza duplicare la stessa scheda; in prima vista compaiono al massimo cinque situazioni, con accesso all'elenco completo.
- Sono applicate le soglie concordate: follow-up oltre la data prevista, opportunità e bandi senza aggiornamenti da oltre 15 giorni, progetti e collaborazioni senza aggiornamenti da oltre 30 giorni. Le scadenze imminenti sono evidenziate. Le schede concluse o archiviate sono escluse dove previsto.
- Ogni segnalazione può essere gestita con gli stati Aperto, In lavorazione e Completato e con una nota. Lo stato è conservato nelle impostazioni locali del CRM; le segnalazioni completate non ricompaiono tra quelle aperte finché la stessa situazione resta identificata.
- Il quadro generale presenta sei aree: Soci, Relazioni, Opportunità e bandi, Progetti e collaborazioni, Eventi, Risultati. I conteggi sono ricavati dalle schede registrate e distinguono i totali dagli stati correnti.
- Le sezioni Ultimi 30 giorni e Prossimi 30 giorni sono menu a discesa, chiusi inizialmente. È visibile l'ora dell'ultimo aggiornamento e il comando Aggiorna.
- Gli approfondimenti aperti dal cruscotto, comprese le liste, si aprono in finestre sovrapposte; i collegamenti annidati restano contestuali. La navigazione principale delle altre sezioni non è stata modificata.
- Non è stata introdotta l'assegnazione delle attività a un responsabile. Non sono state aggiunte dipendenze esterne né modificato il modello di archiviazione dei dati CRM.
- Verifiche eseguite: `node --check` sul JavaScript dell'interfaccia e controllo integrità ZIP. Il collaudo browser non è stato completato: il browser headless disponibile ha rifiutato l'apertura dell'app (`ERR_BLOCKED_BY_ADMINISTRATOR` / Chrome non raggiungibile).


### 22 dicembre 2026 – Ripresa integrazione Google Drive e verifica ambiente

- Verificato il branch `desktop-app` dopo il rilascio CRM 1.3.0. La release Windows e la build risultano già pubblicate e riuscite (verifica precedente della sessione).
- Verificate direttamente in Supabase le Edge Functions `google-drive-oauth` e `google-drive-callback`: entrambe risultano `ACTIVE`, versione 3, con `verify_jwt=false`. L'autenticazione del flusso di avvio è eseguita nel codice tramite verifica della sessione Supabase; il callback OAuth è validato tramite `state` monouso con scadenza.
- Verificato il database senza leggere né esporre credenziali: al controllo non risultavano connessioni Google Drive registrate (0 righe in `google_drive_connections`) né richieste OAuth pendenti. Quindi **Google Drive non è ancora collegato** e non è stato eseguito alcun test sui file.
- Rilevata una lacuna di versionamento: la funzione `google-drive-oauth` era attiva in Supabase ma la sua sorgente non era presente nel repository. Aggiunto `supabase/functions/google-drive-oauth/index.ts`, allineato al codice attualmente distribuito; la sorgente di `google-drive-callback` resta in `supabase/functions/google-drive-callback/index.ts`. Questa modifica documentale al repository non ha modificato le funzioni già distribuite.
- Verifica Supabase Security Advisor: le tabelle `google_drive_connections` e `google_drive_oauth_states` hanno RLS attivo e nessuna policy, coerentemente con l'accesso previsto esclusivamente tramite backend `service_role`. È inoltre segnalata la funzione `public.is_direttore()` come SECURITY DEFINER eseguibile da `anon` e `authenticated`: da verificare prima di eventuali interventi, per non interrompere le policy e i controlli di ruolo già in uso. Il Performance Advisor segnala indici mancanti su tre chiavi esterne (`google_drive_connections.connected_by`, `google_drive_oauth_states.user_id`, `ui_preferences.updated_by`); non sono stati modificati automaticamente.
- Prossimo passaggio necessario: completare il consenso OAuth dal CRM 1.3.0 usando l'account istituzionale `staff@fondazioneampioraggio.it`. Dopo il consenso, verificare in Supabase la presenza dell'indirizzo account (mai del token), poi implementare e collaudare le operazioni Drive attraverso backend sicuro: elenco/ricerca, caricamento, apertura/download e cancellazione esplicita. Nessun file esistente deve essere spostato o cancellato automaticamente; va preservata la compatibilità con Supabase Storage.
- Nessun documento, dato CRM o token è stato modificato o migrato in questa fase. Nessuna credenziale è stata letta o riportata nel repository.
