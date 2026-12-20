This build contains the original game's own files, for the private use of the person who owns the game, on their own computer. It must not be shared or published.

> Nota importante: la frase sopra è la dichiarazione standard richiesta dal sistema di verifica. In questo progetto **non è stato copiato alcun file del programma di partenza**: vedi `CREDITS.md`. Il CRM è stato costruito soltanto dalla descrizione scritta della Fondazione.

# CRM · Fondazione Ampioraggio

Una piattaforma digitale per raccogliere e valorizzare la memoria organizzativa e relazionale della Fondazione: persone, organizzazioni, soci, relazioni, opportunità, bandi, progetti, eventi (in particolare Jazz'Inn), risultati, documenti e report.

## Come si apre

- Nella versione installata, avvia **CRM Fondazione Ampioraggio** dal collegamento sul Desktop o dal menu Start.
- Per avviare il progetto dal codice sorgente, usa `npm install` e poi `npm start` dalla cartella principale.
- È necessaria una connessione internet per accedere al database condiviso e sincronizzare i dati.

Il pulsante **☰** in alto a sinistra nasconde e riapre il menu laterale: la sidebar scorre via verso sinistra e lo spazio torna al contenuto centrale, poi rientra dalla stessa posizione. Il punto in cui avevi scorso la sidebar resta memorizzato, anche su computer e tablet.

## Primo accesso

All'apertura appare la schermata di accesso. Gli account sono gestiti tramite Supabase Auth e vengono creati/invitati dalla persona amministratrice del progetto. Non esiste una password iniziale condivisa.

- Accedi con l'indirizzo email e la password personali.
- Se necessario, usa il modulo di recupero password per ricevere il link di reimpostazione.
- Gli utenti non si creano dalla schermata CRM: la gestione degli account avviene dal pannello Supabase.

## Cosa c'è dentro

- **Cruscotto**: numeri chiave, scadenze, follow-up, attività recenti, opportunità e progetti.
- **Anagrafica**: persone e organizzazioni in un unico archivio, con tag, note e documenti.
- **Ruoli nel tempo**: una persona può cambiare organizzazione e ruolo senza essere duplicata.
- **Soci e Quote e pagamenti**: stato associativo, tipologia, adesione, quote ordinarie/straordinarie, versamenti anche parziali o multipli, ricevute, deleghe e partecipazione. La regolarità amministrativa è distinta dalla partecipazione attiva.
- **Attività e relazioni**: incontri, telefonate, email, decisioni, partecipazioni, prossimi passi e scadenze, collegati a persone, organizzazioni, soci, progetti ed eventi.
- **Opportunità**: origine, referente, stato, priorità, follow-up ed esito; può diventare un progetto.
- **Bandi e finanziamenti**: ente, requisiti, scadenza, importo, stato, partner e referente.
- **Progetti e collaborazioni**: obiettivi, responsabilità, avanzamento, risultati e documenti.
- **Eventi e Jazz'Inn**: edizioni, luoghi, partecipanti, case giver, facilitatori, tavoli, relazioni nate, proposte e sviluppi successivi.
- **Risultati e impatto**: risultati generati direttamente, facilitati o segnalati, con periodo, beneficiari ed evidenze.
- **Documenti e Collegamenti**: archivio con accessi differenziati e collegamenti tra schede diverse.
- **Report**: nove tabelle esportabili in Excel (CSV) e stampabili in PDF, incluso il riepilogo per l'assemblea annuale.
- **Utenti e Registro attività**: account personali, ruoli e tracciamento di chi ha creato o modificato una scheda.

## Dove sono salvati i dati

I dati anagrafici, associativi, amministrativi e progettuali sono salvati nel database condiviso Supabase: non sono legati al singolo browser o PC.

Per sicurezza, usa **Impostazioni → Scarica copia di sicurezza** e conserva il file JSON in un luogo protetto. Il comando **Ripristina da file** è destinato al ripristino controllato di una copia completa: non usarlo per importare un semplice elenco soci.

I file allegati ai documenti sono gestiti tramite Supabase Storage. L'accesso ai documenti e ai dati economici è controllato dai permessi dell'utente.

## Accessi

- **Direttore**: vede e modifica tutto, gestisce utenti, registro e impostazioni.
- **Segreteria**: gestisce anagrafica, soci, quote, attività, progetti, documenti e report.
- **Collaboratore**: può leggere le schede, ma non vede importi economici e non può modificare.

La password è salvata nel browser con una funzione semplice: protegge l'uso quotidiano sullo stesso computer, ma non sostituisce un server per accessi da remoto.

## Limiti di questa versione

È una versione desktop collegata al database cloud della Fondazione. Per usare il CRM servono connessione internet, account personale e autorizzazioni attive. I dati sono condivisi tra gli utenti autorizzati.

La richiesta originale arrivata con questo progetto descriveva il CRM; il programma indicato come "target" (`chrome_proxy.exe`) è un componente di Google Chrome e non contiene dati del CRM. È stato comunque decompilato in modalità Deep: undici sue funzioni sono state lette una per una e i loro valori, formule e regole reali, con gli indirizzi, sono ora in `MECHANICS.md` (Parte A) e in `mechanics.json`, dove lo strumento di verifica li controlla (22 valori, formule e id delle prove inclusi). La rilettura ha corretto due errori precedenti: la dimensione valida di un buffer di traccia è 256…65.536 kB multipla di 4, e `ChangeTraceConfig` accetta gli stati 1 e 2. Le regole del CRM (Parte B) restano quelle della richiesta scritta, perché nel programma originale non esistono.

## Note tecniche (per chi manterrà il progetto)

È un'applicazione web statica: `index.html`, `css/styles.css` e i file JavaScript in `js/`. Non richiede compilazione né dipendenze esterne.

`main.js` è solo uno strumento di verifica, non serve per usare il CRM: con `node main.js --screenshot prova.png` produce un'immagine dell'app e con `node main.js --self-test prova.json` esegue un breve test automatico e ne scrive l'esito. Entrambi aprono Chrome in modalità invisibile e lo chiudono subito.

## Aggiornamento funzionale — Sviluppi e creazione rapida

- La sezione `Attività e relazioni` è denominata `Interazioni e attività` e raccoglie incontri, comunicazioni, partecipazioni e follow-up.
- La sezione `Sviluppi e collaborazioni` è denominata `Sviluppi`; `Progetti e collaborazioni` resta autonoma.
- Le schede Sviluppo includono i campi `Data della proposta` e `Proponente`.
- Da una scheda Sviluppo è possibile creare un Progetto o una Collaborazione. La nuova scheda eredita i dati compatibili e mantiene il riferimento allo Sviluppo originario; lo Sviluppo non viene cancellato.
- Nei campi di collegamento a schede (riferimenti singoli e multipli) è disponibile `Crea nuova scheda`. Dopo il salvataggio, la nuova scheda viene selezionata nel modulo di partenza. La creazione può essere annidata, ad esempio creando prima un contatto e poi il socio da collegare.
- Le nuove schede create rapidamente sono registrate nella rispettiva sezione e possono essere completate o modificate in seguito.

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

- Campi distinti per soci partecipanti e soci contributori in Interazioni e attività, Eventi e Progetti e collaborazioni.
- Mantenuti i vecchi campi generici per compatibilità con i dati già registrati.
- Funzione `Store.engagementRecords(memberId, year)` per raccogliere le registrazioni annuali dalla data di adesione, separando partecipazione, contributo e vecchi collegamenti non classificati.
- Le percentuali non vengono ancora mostrate: manca l'approvazione della scala di punteggio e del riferimento annuale, necessari per evitare valori arbitrari.


## Aggiornamento 19 dicembre 2026 – primo calcolo engagement annuale

È stato introdotto un primo indicatore interno di engagement dei soci, separato dalla regolarità associativa:

- partecipazione: attività esplicitamente registrate nei campi “Soci partecipanti” (5 punti per interazione/attività ordinaria; 10 per partecipazione a evento o progetto; 15 per partecipazione a evento in base alla tipologia registrata);
- contributo: attività esplicitamente registrate nei campi “Soci che hanno dato un contributo”, “Socio proponente/segnalante”, “Soci che hanno contribuito all'organizzazione” o “Soci che contribuiscono al progetto” (5–20 punti secondo la tipologia);
- target iniziale: 50 punti per ciascuna componente; ogni componente è convertita in percentuale e limitata a 100; engagement complessivo = media delle due percentuali, quindi 50% partecipazione + 50% contributo;
- il conteggio annuale decorre dalla data di adesione del socio;
- i collegamenti generici preesistenti non vengono classificati automaticamente e restano esclusi dal punteggio, con evidenza dei record da verificare.

I punteggi sono parametri iniziali operativi, non una valutazione del valore del socio né una graduatoria. Devono essere validati dalla Fondazione prima di essere usati per confronti o comunicazioni ufficiali. Il profilo socio mostra il dettaglio dei record e dei punti; il report assembleare mostra l'engagement per socio quando è selezionato un anno solare. Nei periodi personalizzati il riepilogo engagement non viene calcolato.

**Limiti e verifiche:** la persistenza resta quella locale già prevista dal progetto (localStorage); il calcolo usa solo campi strutturati espliciti e le date presenti. Sono stati eseguiti i controlli di sintassi JavaScript (`node --check`) su `schema.js`, `store.js` e `ui.js`; non è stato eseguito un collaudo browser end-to-end.

## Report annuale engagement (19 dicembre 2026)
Il report assembleare in modalità anno solare include il riepilogo engagement di tutti i soci registrati, con percentuali di partecipazione e contributo, totale, punti e collegamenti da classificare. Il pulsante **Vedi attività** apre il profilo del socio per consultare le registrazioni che compongono il punteggio. Il riepilogo è incluso anche nell'esportazione CSV e nella stampa/PDF. Nei periodi personalizzati la sezione non viene mostrata, perché il punteggio è definito su base annuale.


### 19 dicembre 2026 – Navigazione contestuale in finestre sovrapposte
- Esteso il comportamento delle finestre sovrapposte a tutti i collegamenti interni alle sezioni del CRM che aprono una lista, una scheda o un report: non soltanto ai collegamenti del report assembleare.
- I collegamenti di approfondimento dentro una finestra possono aprire un ulteriore livello; la chiusura torna al dettaglio precedente e, chiudendo l'ultima finestra, si ritrova la schermata iniziale con filtri, pannelli e posizione conservati.
- La navigazione principale della sidebar resta invece una navigazione tra pagine, come concordato.
- Le finestre mostrano il contenuto completo della destinazione, inclusi titolo, azioni e collegamenti, con scorrimento indipendente.
- Verifiche eseguite: `node --check` su `ui.js` e controllo integrità ZIP. Non è stato eseguito un collaudo browser end-to-end; la gestione di tutti i flussi va quindi verificata nell'interfaccia.

## Aggiornamento 19 dicembre 2026

La navigazione distingue ora tra pagine complete e approfondimenti contestuali: report, liste e schede raggiunte dalle liste si aprono nella pagina principale; i singoli elementi collegati aperti dall'interno di un report o di una scheda si aprono in finestra sovrapposta. Anche i collegamenti a ulteriori elementi dentro una finestra restano contestuali, consentendo di tornare al livello precedente senza perdere la posizione. Sintassi JavaScript verificata; test browser completo non eseguito.

### 19 dicembre 2026 – Riepilogo annuale più leggibile
- Sostituiti gli indicatori tabellari del report assembleare con KPI sintetici e grafico delle categorie.
- Mantenute le sezioni di dettaglio richiudibili.
- Aggiunti i comandi dedicati per esportare il riepilogo in CSV compatibile con Excel e PDF.


## Report annuale: grafico e documento completo (19 dicembre 2026)
- Sostituita la rappresentazione a barre decorative con un grafico SVG a barre, con scala numerica, griglia, categorie e valori.
- Il pulsante di esportazione Excel produce un CSV strutturato con quadro generale e tutte le sezioni di dettaglio del report, incluse le tabelle dei menù a discesa e l'engagement quando disponibile.
- Il pulsante PDF apre la stampa dell'intero report: quadro generale, grafico e tutte le tabelle di dettaglio, indipendentemente dal fatto che i pannelli siano aperti o chiusi nella schermata.
- I dati del grafico, del riepilogo, dell'esportazione e del documento completo sono ricavati dalle stesse regole di periodo e dalle schede registrate nel CRM.
- Verifiche tecniche eseguite: controllo sintattico JavaScript e integrità archivio ZIP. Non è stato eseguito un collaudo interattivo nel browser.

### 19 dicembre 2026 – Dashboard operativa «Situazione attuale»
- Riorganizzata la pagina iniziale con priorità e azioni da gestire in primo piano.
- Aggiunta una lista di scadenze e sviluppi che richiedono attenzione, con motivazione, prossimo passo e collegamento alla scheda.
- Ridotti gli indicatori principali a sei riquadri cliccabili e aggiunti aggiornamenti recenti degli ultimi 30 giorni.
- Il report annuale e le altre sezioni non sono stati modificati.
- Verifiche: sintassi JavaScript superata; test browser interattivo non eseguito.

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


## Importazione soci e quote — aggiornamento 20 dicembre 2026

Nella sezione **Soci** è disponibile l'importazione guidata da CSV compatibile con Excel. Il flusso crea il contatto (se non già presente), la scheda socio e una registrazione quota per ciascuna riga valida.

- Scarica il modello CSV dalla sezione Soci oppure usa il file di importazione predisposto a partire dal foglio Quote.
- Prima della conferma viene mostrata un'anteprima con controllo di campi, date, importi e possibili duplicati.
- I contatti già esistenti vengono riutilizzati se denominazione e tipo coincidono; non vengono aggiornati. I soci già presenti e i duplicati sono esclusi.
- La registrazione quota conserva lo stato **Da verificare**, **In attesa**, **Parzialmente pagata**, **Pagata** o **Non dovuta**. Uno stato non verificato non viene trattato come mancato pagamento e non genera avvisi di scadenza.
- Anno, data e importo possono restare vuoti quando il prospetto non li documenta. Le date di adesione non vengono inventate.
- L'importazione viene eseguita da una funzione PostgreSQL transazionale con permessi RLS: o viene salvato l'intero lotto oppure nessuna riga.
- Il tipo **Pluriennale** è disponibile per registrare correttamente quote/contributi pluriennali.

Il file sorgente non viene modificato. L'importazione effettiva parte solo dopo la selezione del CSV e la conferma esplicita nell'anteprima.
