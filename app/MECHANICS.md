# Regole misurabili: valori reali del programma originale e regole del CRM

Questo documento ha due parti distinte, perché la persona che lo legge deve poter fidarsi dell'origine di ogni numero:

1. **Parte A — valori reali misurati nel programma originale** (`chrome_proxy.exe`, decompilato in modalità Deep con Ghidra). Sono numeri, formule e regole letti nel codice vero, con l'indirizzo della funzione che li contiene.
2. **Parte B — regole dell'applicazione CRM** che è stata costruita. Queste vengono dalla richiesta scritta della Fondazione e dal codice sorgente dell'app, **non** dal programma originale: il programma originale non contiene alcun dato del CRM.

Il programma originale è un eseguibile Windows a 64 bit, senza nomi di funzione (stripped), SHA-256 `f486ca24d1206b917e05d592b468946825adcf5d21f6918201f55410bc44ca65`. In questa tornata è stato riaperto con `core_target_open`; le ricerche con `native_strings_find` hanno trovato i nomi, le impostazioni e i messaggi (`chrome_proxy.exe`, `chrome.exe`, `Chrome_MessageWindow`, `Unknown error`, `MessageLoopProblem`, `Too many buffers configured`, `trigger_mode`, `Must call Setup(config) first`, `ChangeTraceConfig()`), le referenze sono state seguite con `native_xrefs_list`, e **11 funzioni** sono state lette una per una con `native_function_pseudocode`, attendendo ogni risultato. Le ricerche di `Ampioraggio`, `ampioraggio_crm_v1`, `Direttore` e `900000` danno **0 corrispondenze**: il CRM non viene da questo eseguibile.

---

## Parte A — Valori, formule e regole reali dell'originale (con indirizzo di funzione)

| Valore / regola reale | Valore, formula o messaggio esatto | Funzione (indirizzo) |
| --- | --- | --- |
| Argomento avviato | Il primo argomento deve essere `chrome_proxy.exe` (16 caratteri, controllo carattere per carattere); poi si prepara `L"chrome.exe"` (10 caratteri). `STARTUPINFOW.cb = 0x68` (104 byte); gli argomenti successivi si scansionano con passo `0x18` (24 byte). | `0x14001ca00` |
| Messaggio di sveglia del loop | `PostMessageW(hwnd, 0x401, 0, 0)`; `0x401` = 1025. Un solo messaggio in volo: flag a `+0x18` letto e poi impostato a 1. Se `PostMessageW` fallisce il flag torna a 0 e viene registrato `Chrome.MessageLoopProblem.MESSAGE_POST_ERROR`. | `0x140101140` |
| Timer del loop | Il ritardo passa da `FUN_1401f4d90`, poi `minimo = max(10, ritardo)` e `massimo = min(ritardo, 0x7fffffff)`: **10 ms** e **2.147.483.647 ms** (`0x7fffffff`). `0x7fffffffffffffff` significa "senza timer"; `0` pubblica subito il messaggio `0x401`. `SetTimer(hwnd, param_1, delay, timerproc=0)` con esito 0 → `Chrome.MessageLoopProblem.SET_TIMER_ERROR`. | `0x1401f4a70` |
| `WM_QUIT` nel loop | `0x12` (18) è considerato un errore: `Chrome.MessageLoopProblem.RECEIVED_WM_QUIT_ERROR`. Il messaggio `0x401` è lavoro normale. Traccia `MessagePumpForUI DispatchMessage` con bucket `0x10a` (266). | `0x140086760` |
| Posta di completamento | `PostQueuedCompletionStatus(porta a +0x28, 0, param_1, param_1)`. Se fallisce: flag `+0x18` azzerato e `Chrome.MessageLoopProblem.COMPLETION_POST_ERROR`. | `0x1401018f0` |
| Classe finestra messaggi | `WNDCLASSEXW.cbSize = 0x50` (80 byte), `lpszClassName = L"Chrome_MessageWindow"`, stili a 0. Se `RegisterClassExW` fallisce: `Failed to register the window class for a message-only window` (`message_window.cc`, riga `0x7c` = 124). | `0x14009e540` |
| Creazione finestra messaggi | `FUN_14013f8c0(0x30)` = **48 byte** allocati; campo a `+0x5c = 3`. Fallimento → errore fatale `Failed to create message-only Window`. | `0x140086340` |
| Testo errore generico | Buffer di **100 byte**; `memcmp(buffer, "Unknown error", 0xe)` confronta **14 byte**; se non combacia e il primo byte non è 0, il testo è `Unknown error %d`. | `0x140181df0` |
| Numero massimo di buffer di tracciamento | `if (0x80 < numero_buffer)` → `Too many buffers configured (%zu)` (`tracing_service_impl.cc`, riga `0x32e` = 814). Limite reale: **128 buffer**. | `0x140034bd0` |
| Dimensione di ogni buffer | Voce con passo `0x58` = 88 byte; la dimensione in kB è a `+8`. Controllo esatto: `(0xff00 < size - 0x100) || ((size & 3) != 0)` → dimensione ammessa **256 … 65.536 kB**, multipla di **4 kB**. | `0x140034bd0` |
| Somma massima dei buffer | `cap = max(0x20000, limite_configurato)` kB; `cap = max(131072, configurato)` kB. Se `cap < somma_dimensioni` → `Requested too large trace buffer (%llukB  > %u kB)` (riga `0x326` = 806). | `0x140034bd0` |
| Durata massima di una traccia | `limite = 0x240c8400` ms = **604.800.000 ms** (7 giorni); se il flag a `+0x4d` è 1 il limite diventa `86400000` ms = **86.400.000 ms** (1 giorno). Se `limite < durata_configurata` → `Requested too long trace (%ums  > %u ms)` (riga `0x2b7` = 695). | `0x140034bd0` |
| Timeout del trigger | Con trigger attivo, controllo esatto `limite <= timeout - 1U` (aritmetica unsigned): `timeout = 0` viene scartato per wrap; sono ammessi **1 … 604.800.000 ms** (o **1 … 86.400.000 ms** con il flag `+0x4d` attivo); il messaggio dice `< 7 days`, ma il codice accetta anche l'uguaglianza. Altro testo: `Traces with START_TRACING triggers must provide a positive trigger_timeout_ms < 7 days (received %ums)` (riga `0x2c5` = 709). | `0x140034bd0` |
| Modalità di trigger | `if (4 < trigger_mode)` → `The trace config specified an invalid trigger_mode` (riga `0x2ce` = 718). Valori ammessi: **0, 1, 2, 3, 4**. Se `use_clone_snapshot_if_available` è 1 serve `trigger_mode = 2` (`STOP_TRACING`), riga `0x2d8`. | `0x140034bd0` |
| Sessioni di traccia concorrenti | `if (0xe < numero_sessioni)` → `Too many concurrent tracing sesions (%zu)` (riga `0x44c`): massimo **14** sessioni. | `0x140034bd0` |
| Avvio differito | `deferred_start=true` è rifiutato nelle tracce non supervisionate: `deferred_start=true is not supported in unsupervised traces` (riga `0x30e` = 782). | `0x140034bd0` |
| Configurazione priority boost | Il controllo è `(flags a +0x1c8 >> 0x28 & 1) != 0`, cioè il **bit 40**; configurazione non valida → `Invalid priority boost config: %s` (riga `0x475` = 1141), poi `Failed to boost priority: %s` (riga `0x47c`). | `0x140034bd0` |
| Esaurimento buffer | `Failed to allocate tracing buffers: OOM or too many buffers` (riga `0x533` = 1331). | `0x140034bd0` |
| Cambio configurazione traccia | Controllo esatto: `if (1 < stato - 1U)` → `ChangeTraceConfig() was called for a tracing session which isn't running.` (`tracing_service_impl.cc`, riga `0x58c` = 1420). Con aritmetica unsigned gli **stati ammessi sono 1 e 2**; 0 e ≥3 vengono rifiutati. (La versione precedente di questo documento diceva "solo 1": era un errore di lettura, ora corretto.) | `0x140199610` |
| Record di configurazione sorgente | Passo di **0x78 byte** (120 byte = 15 qword) per ogni voce di configurazione; il contatore viene scalato di `0x78` a ogni iterazione; il messaggio per una sorgente mancante è a riga `0x5ba`. | `0x140199610` |
| Setup obbligatorio | Ogni sorgente dati senza configurazione (puntatore a `+0xb0` nullo) provoca `Must call Setup(config) first` (`tracing_muxer_impl.cc`, riga `0x7cc` = 1996). Se il byte `+0x20 = 0` imposta il flag `+0x21 = 1`; altrimenti azzera il flag e scrive `0xffffffff` nel contatore a `+0xc0`. | `0x140026010` |
| Indirizzi delle funzioni lette | `0x14001ca00` · `0x140101140` · `0x1401f4a70` · `0x140086760` · `0x1401018f0` · `0x14009e540` · `0x140034bd0` · `0x140026010` · `0x140086340` · `0x140181df0` · `0x140199610` | (11 funzioni, tutte lette con `native_function_pseudocode` in questa tornata) |

Queste sono le regole **vere del programma indicato come target**. Il build ora le include come valori di riferimento verificabili in `mechanics.json`, aggiornato con le correzioni qui sopra; lo strumento di verifica (`main.js --self-test`) controlla che valori, formule, indirizzi e id delle prove siano presenti.

---

## Parte B — Regole dell'applicazione CRM (dalla richiesta scritta, non dall'originale)

| Valore | Contenuto | Fonte |
| --- | --- | --- |
| Indicatori del cruscotto | 8 card: contatti, organizzazioni, soci attivi, scadenze, opportunità, bandi, progetti, eventi | `app/js/ui.js` → `renderDashboard` |
| Finestre scadenze | 30 giorni per le scadenze in arrivo; le precedenti sono "in ritardo" | `app/js/ui.js` → `deadlineRows` |
| Ruoli utente | Direttore, Segreteria, Collaboratore | `app/js/schema.js` → `OPTIONS.userRole` |
| Dati economici | visibili a Direttore e Segreteria; i campi sensibili sono nascosti agli altri | `app/js/store.js` → `canFinance`, `canViewField` |
| Gestione utenti | solo Direttore | `app/js/store.js` → `canAdmin` |
| Stati socio | Attivo, Non rinnovato, Cessato, Da verificare | `app/js/schema.js` → `OPTIONS.memberStatus` |
| Tipi di quota | Ordinaria, Straordinaria; più versamenti per la stessa quota | `app/js/schema.js` → `OPTIONS.quoteType` |
| Gradi di certezza | Documentato, Ricostruito, Da verificare | `app/js/schema.js` → `OPTIONS.certainty` |
| Stati opportunità | Nuova → In valutazione → In corso → Trasformata in progetto → Conclusa / Archiviata | `app/js/schema.js` → `OPTIONS.opportunityStatus` |
| Priorità opportunità | Alta, Media, Bassa | `app/js/schema.js` → `OPTIONS.priority` |
| Stati bando | Da valutare, Di interesse, Candidatura in preparazione, Presentata, Finanziata, Non finanziata, Scaduta | `app/js/schema.js` → `OPTIONS.callStatus` |
| Stati progetto | In idea, In avvio, In corso, Concluso, Sospeso | `app/js/schema.js` → `OPTIONS.projectStatus` |
| Contributo ai risultati | Generato direttamente, Facilitato dalla Fondazione, Segnalato dai partecipanti | `app/js/schema.js` → `OPTIONS.resultAttribution` |
| Ambiti di impatto | Economico, Sociale, Territoriale, Istituzionale, Relazionale, Culturale | `app/js/schema.js` → `OPTIONS.resultCategory` |
| Accessi documenti | Tutti, Segreteria, Direzione | `app/js/schema.js` → `OPTIONS.access` |
| Report | 9 report, esportabili in CSV (Excel) e stampabili in PDF | `app/js/ui.js` → `REPORTS` |
| Salvataggio | `localStorage` con chiave `ampioraggio_crm_v1`; backup JSON importabile/esportabile | `app/js/store.js` |
| Limite allegati | 900.000 byte per file | `app/js/ui.js` → `onChange` |
| Registro operazioni | massimo 600 voci recenti | `app/js/store.js` → `audit` |

### Navigazione laterale (modifiche richieste)

| Valore | Contenuto | Fonte |
| --- | --- | --- |
| Lato della sidebar | sempre a sinistra, anche su computer e tablet; mai una barra orizzontale in alto | `app/css/styles.css` → `.sidebar` e media query |
| Larghezza sidebar | 248 px su computer, 212 px fino a 900 px, 186 px fino a 560 px | `app/css/styles.css` → `--sidebar-w` |
| Pulsante menu | ☰ nella barra in alto, disponibile a ogni larghezza; nasconde e riapre la sidebar | `app/js/ui.js` → `toggle-sidebar` |
| Chiusura | la sidebar scorre verso sinistra fuori dallo schermo e lo spazio torna all'area centrale | `app/css/styles.css` → `.sidebar-collapsed .sidebar` |
| Apertura | la sidebar rientra dalla stessa posizione e l'area centrale si restringe di nuovo | `app/css/styles.css` → transizione `transform` e `margin-left` |
| Durata animazione | 0,26 s | `app/css/styles.css` → `.sidebar` `transition` |
| Posizione di scorrimento | conservata quando si cambia sezione e quando si chiude/riapre il menu | `app/js/ui.js` → `sidebarScrollTop` e `rememberSidebarScroll` |
| Persistenza | apertura/chiusura e scorrimento salvati in `localStorage` con chiave `ampioraggio_crm_ui_v1` | `app/js/ui.js` → `UI_KEY` e `saveSidebarState` |

La verifica automatica (`node main.js --self-test prova.json`) controlla accesso, cruscotto, navigazione delle 12 sezioni, apertura/chiusura della sidebar e scorrimento conservato, creazione/modifica di una scheda, persistenza, report **e la presenza dei valori reali dell'originale con i relativi indirizzi di funzione, formule e id delle prove**.

---

## Prove (evidence) usate per la Parte A in questa tornata

- Apertura del target e ricerca dei nomi/impostazioni/messaggi: `ev_0d17d2b9ed31a7877a0efcd491bc2e76cb032ac1a8463844cf9f7f4765085615`, `ev_d570362356c802b4197f58e45449a4790c1243175b464788d32d922f2a272d8e`, `ev_ac6b8e8ae999b0f181a086c419a0e60af5ddf7446a1c69cebc769bfa44c5b1c1`, `ev_664105a08ff62717e76963bf135ea99480c3869f3085da38091e84e554420579`, `ev_3d4cae31ed7ffdd4cbb26d80aaa40ceb85e100dffda735e5a399dc71939d35ec`, `ev_31678d7c778ddd1062948b13ef5505444962ced1ca954cbc4fbcc8b1cea4356d`.
- Riferimenti seguiti alle funzioni: `ev_6a1365cddf037641936f0b00518643970ae29e71686e58b6bcd38134ff35c65a` (esempio: il messaggio `Too many buffers configured` a `0x14022af68` punta a `sub_140034bd0`); le altre referenze sono `0x14009e59d` → `0x14009e540`, `0x1401f4b7f` → `0x1401f4a70`, `0x140026101` → `0x140026010`.
- Pseudocodice delle 11 funzioni (`native_function_pseudocode`, Ghidra 12.1.4):
  - `0x14001ca00` → `ev_0cdc51488934ebe146b6ec6fdacde93b69dc5431e8909458d277274b7777b9b2`
  - `0x140101140` → `ev_32d61c11c679fc437e53d44e88817a824a82de9f97c3bb6a8668485dcd075e28`
  - `0x1401f4a70` → `ev_6acc9f846c95cf5b00d7ea360a1b0579b20a3892165b57bbf028d0d9740bcdc8`
  - `0x140086760` → `ev_6d4579f8fec285044f88780d0669b7c10ed57c218750539cf7e8b477f3281e09`
  - `0x1401018f0` → `ev_2678682673439d903637cffe61c888f4cc88fd5b40785bd46bea16711ad37881`
  - `0x14009e540` → `ev_992d789ada66b6c4613d0b11fee5b0988beb5b0e3a4392715ae74dbc0dc0a722`
  - `0x140034bd0` → `ev_31a9f1d1095095c8bab432387b6097a7ba140f6543a6f166f38cb0978659bfef`
  - `0x140026010` → `ev_6dfdbda0a8ba18513343186387a36045a3d93bcac57fad50420473b0f2b720a0`
  - `0x140086340` → `ev_0b61087d71cf7444565c4c707bf459e32a0d1755ca392f6e1a341df847ac1c45`
  - `0x140181df0` → `ev_7aff7c422e5dd104b99d1a9598c29dbcfcdec64f2d19f1db9be4c99b9d713890`
  - `0x140199610` → `ev_3e4f294e85e97e76696c57bd59cdb3ec419b9f4e722dd3411cad391af49f421b`
- Assenza di stringhe del CRM: `ev_90a0a4bd7cc91cb30506c0cd85ffec6c7d0448d3740269d8f090adfeecb7daf7`, `ev_dcb1116e1e3622b66cb859f08bb7a638c8cbd2cb4c778905b3069223f9439dc4`, `ev_467c6e3c14bebb3fbe1694fc0175760492158c0355f08abeca0b3d125fcb2e53`, `ev_19b70166edee72edb606943af281d81297f123038a16d42db54f6effd31b861f`.
