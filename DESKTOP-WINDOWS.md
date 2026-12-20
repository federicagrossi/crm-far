# CRM Fondazione Ampioraggio — versione Windows

Questa configurazione confeziona l'applicazione web esistente in un programma desktop Windows installabile.

## Architettura

- Interfaccia: cartella `app/` esistente.
- Applicazione desktop: Electron (`desktop/main.cjs`).
- Dati e autenticazione: Supabase, come nella versione web.
- Installer: Windows x64, formato NSIS `.exe`.
- I dati non vengono trasferiti nel file di installazione: restano nel database Supabase.

## Creazione dell'installer

Il workflow GitHub Actions **Build CRM Windows** si avvia quando cambiano i file dell'applicazione sul branch `desktop-app`, oppure manualmente dalla scheda Actions.

Al termine, l'installer `.exe` è disponibile come artefatto scaricabile del workflow per 30 giorni.

## Note importanti

- La versione desktop richiede una connessione Internet per autenticazione e sincronizzazione Supabase.
- Ogni computer mantiene la propria installazione, ma gli utenti accedono allo stesso database centrale.
- Il programma non include una chiave Supabase service-role né credenziali personali.
- L'installer iniziale non è firmato digitalmente: Windows può mostrare un avviso di SmartScreen. Non significa automaticamente che il file sia dannoso, ma va distribuito solo tramite il repository ufficiale della Fondazione e dopo i controlli.
- Non è ancora implementato un aggiornamento automatico del programma.
- Prima dell'utilizzo con dati reali sono necessari test funzionali su login, reset password, lettura/scrittura, allegati, esportazioni, backup e permessi.
- Non disattivare l'hosting web esistente finché l'app desktop non è stata provata con esito positivo.
