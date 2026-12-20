# CRM Fondazione Ampioraggio — versione Windows

## Aggiornamenti dell'applicazione

La versione desktop controlla la presenza di aggiornamenti all'avvio e poi ogni 6 ore. Se trova una nuova release ufficiale GitHub, mostra una finestra che permette di scaricarla. Al termine del download l'utente può riavviare subito oppure rimandare.

Gli aggiornamenti vengono distribuiti tramite **GitHub Releases** del repository ufficiale `federicagrossi/crm-far`. Per pubblicare una nuova versione occorre:
1. aggiornare il numero di versione in `package.json`;
2. creare e inviare un tag Git corrispondente, nel formato `vX.Y.Z` (es. `v1.0.1`);
3. attendere il completamento del workflow **Build CRM Windows** e verificare che la release contenga installer `.exe` e `latest.yml`.

Il workflow sui normali aggiornamenti del branch `desktop-app` continua a produrre un artefatto di test; soltanto un tag versione crea una release destinata agli aggiornamenti automatici.

## Architettura

- Interfaccia: cartella `app/` esistente.
- Applicazione desktop: Electron (`desktop/main.cjs`).
- Aggiornamenti: `electron-updater` tramite GitHub Releases.
- Dati e autenticazione: Supabase.
- Installer: Windows x64, formato NSIS `.exe`.
- I dati CRM restano nel database Supabase e non vengono sostituiti dall'aggiornamento del programma.

## Note importanti

- Il controllo aggiornamenti richiede una connessione Internet. Se GitHub non è raggiungibile, il CRM continua ad aprirsi normalmente.
- Gli aggiornamenti non sono ancora firmati digitalmente: Windows può mostrare avvisi SmartScreen sull'installer.
- Il repository è pubblico: non inserire mai chiavi service-role, password o dati reali nelle release o nel codice.
- Prima di distribuire una release, verificare login, lettura/scrittura, permessi e sincronizzazione.
