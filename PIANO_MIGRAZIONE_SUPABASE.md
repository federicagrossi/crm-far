# Piano di Migrazione CRM → Supabase (Fase 1: Ricognizione e Architettura)

**Data**: 19 dicembre 2026  
**Progetto**: `crm-far` (Fondazione Ampioraggio)  
**Stato**: Solo ricognizione e piano tecnico — **Nessuna modifica eseguita**

---

## 1. STATO EFFETTIVO DI SUPABASE

| Parametro | Valore |
|-----------|--------|
| **Project ID / Ref** | `xlxmbaxgwbcytehsuiut` |
| **URL API** | `https://xlxmbaxgwbcytehsuiut.supabase.co` |
| **Stato Progetto** | ✅ Attivo — Security/Performance/Health checks: **complete** |
| **Database** | ✅ **Vuoto** (0 tabelle, 0 migrazioni) — *Pulito, nessun conflitto* |
| **Estensioni installate** | `pgcrypto` (1.3), `uuid-ossp` (1.1), `supabase_vault` (0.3.2), `pg_stat_statements` (1.11), `plpgsql` (1.0) |
| **Estensioni chiave disponibili** | `pgjwt`, `pg_trgm`, `ltree`, `citext`, `vector`, `pgaudit`, `pg_cron`, `pg_net`, `pg_graphql` |
| **Auth** | ✅ Configurata — 2 chiavi pubbliche disponibili (legacy `anon` + `default` publishable) |
| **Storage Buckets** | Da verificare (non accessibili via MCP) — presumibilmente vuoti |
| **Edge Functions** | 0 (lista vuota) |
| **RLS Policies** | N/A (nessuna tabella) |
| **Piano** | **Free Tier** (500 MB DB, 1 GB Storage, 2 GB bandwidth/mese, 50k MAU) |

**Conclusione**: Il progetto Supabase è **pristino e pronto per la migrazione**. Nessun dato preesistente, nessuna migrazione da gestire.

---

## 2. STATO DEI BRANCH GIT

```bash
# Stato attuale
On branch main
Your branch is up to date with 'origin/main'.

* main
  remotes/origin/main

# File untracked (non in repo)
MEMORY.md
capture/
```

| Branch | Stato | Note |
|--------|-------|------|
| `main` | ✅ Stabile, sincronizzato con `origin/main` | Contiene tutto il codice CRM funzionante (localStorage) |
| `develop` | ❌ **Non esiste** | Da creare per sviluppo isolato |
| `origin/develop` | ❌ Non esiste | Da creare dopo push locale |

**Azione richiesta**: Creare branch `develop` da `main` prima di qualsiasi modifica al codice per Supabase.

---

## 3. FUNZIONALITÀ ATTUALI CHE USANO localStorage

### 3.1 Store principale (`app/js/store.js`)

| Operazione | Chiave localStorage | Dati gestiti |
|------------|---------------------|--------------|
| **Load** | `ampioraggio_crm_v1` | Intero stato: `entities` (13 tipi), `users`, `audit`, `settings`, `currentUserId` |
| **Save** | `ampioraggio_crm_v1` | Serializzazione JSON completa ad ogni mutazione (create/update/remove/login/logout) |
| **Export** | — | `JSON.stringify(state)` → download file `.json` |
| **Import** | — | Parse JSON → sostituzione `state` completo + `save()` |

**Entità gestite (13 tipi)**:
```
contacts, affiliations, members, payments, activities, opportunities,
calls, projects, events, results, documents, links, users
```

### 3.2 UI State (`app/js/ui.js`)

| Operazione | Chiave localStorage | Dati |
|------------|---------------------|------|
| **Load/Save** | `ampioraggio_crm_ui_v1` | `{ collapsed: boolean, scrollTop: number }` — stato sidebar |

### 3.3 Autenticazione Locale (da sostituire interamente)

| Funzione | Implementazione attuale | Note |
|----------|------------------------|------|
| Hash password | FNV-1a custom (`hashPassword()` in `store.js`) | **Non sicuro per produzione** |
| Login | `Store.login(userId, password)` → confronta hash | Client-side only |
| Sessione | `currentUserId` in localStorage | Persiste tra ricariche |
| Ruoli | `user.role` in `state.users` | 3 ruoli: Direttore, Segreteria, Collaboratore |
| Permessi | `canFinance()`, `canEdit()`, `canAdmin()`, `canSee()` | Derivano da `role()` locale |

### 3.4 Dati Sensibili Attualmente in localStorage

| Entità | Campi `sensitive: true` (da `SCHEMA`) |
|--------|----------------------------------------|
| `payments` | `memberId`, `year`, `type`, `amountDue`, `amountPaid`, `dueDate`, `paidDate`, `receipt`, `certainty`, `notes` |
| `results` | `economicImpact` |
| `documents` | `fileData` (base64) — **fino a 900KB per file** |
| `users` | `passwordHash` |

---

## 4. ARCHITETTURA PROPOSTA PER MIGRAZIONE SUPABASE

### 4.1 Panoramica Componenti

```
┌─────────────────────────────────────────────────────────────────┐
│                      BROWSER (PWA)                              │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────────────┐  │
│  │  ui.js      │  │  api.js      │  │  supabase-js client    │  │
│  │  (invariato)│──▶│  (NUOVO)     │──▶│  (Auth, DB, Realtime,  │  │
│  └─────────────┘  │  Wrapper     │  │   Storage, Edge Fn)    │  │
│                   └──────────────┘  └────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                              │
                    HTTPS / WebSocket
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      SUPABASE (Backend)                         │
│  ┌─────────────┐  ┌──────────┐  ┌──────────┐  ┌────────────┐   │
│  │ PostgreSQL  │  │   Auth   │  │ Storage  │  │  Realtime  │   │
│  │  + RLS     │  │ (Email/  │  │ (Bucket: │  │ (Postgres  │   │
│  │  Policies  │  │  Password│  │ crm-docs)│  │  Changes)  │   │
│  └─────────────┘  │  + MFA   │  └──────────┘  └────────────┘   │
│                   │  Invite  │                                 │
│                   └──────────┘                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 Mapping Schema CRM → PostgreSQL

| Entità CRM | Tabella PG | PK | FK Principali | Indici Consigliati | Note RLS |
|------------|------------|----|---------------|-------------------|----------|
| `contacts` | `contacts` | `uuid` | — | `kind`, `tagsText` (GIN/trgm), `name` | `auth.uid() IN (SELECT id FROM users WHERE role IN ('direttore','segreteria','collaboratore'))` |
| `affiliations` | `affiliations` | `uuid` | `person_id → contacts`, `org_id → contacts` | `person_id`, `org_id`, `start_date` | Stesso utente può vedere le affiliazioni dei contatti che vede |
| `members` | `members` | `uuid` | `contact_id → contacts` | `contact_id`, `status`, `join_date` | Direttore/Segreteria: tutto; Collaboratore: sola lettura |
| `payments` | `payments` | `uuid` | `member_id → members` | `member_id`, `year`, `due_date`, `paid_date` | **Solo Direttore/Segreteria** (campi `sensitive`) |
| `activities` | `activities` | `uuid` | `people[] → contacts`, `orgs[] → contacts`, `members[] → members`, `opportunity_id`, `call_id`, `project_id`, `event_id` | `date`, `opportunity_id`, `project_id`, `event_id`, `participating_members` (GIN) | Tutti gli utenti autenticati |
| `opportunities` | `opportunities` | `uuid` | `event_id`, `people[]`, `orgs[]`, `project_id`, `call_id` | `status`, `priority`, `due_date`, `referent` | Tutti |
| `calls` | `calls` | `uuid` | `partners[] → contacts` | `status`, `due_date`, `referent` | Tutti |
| `projects` | `projects` | `uuid` | `opportunity_id`, `call_id`, `event_id`, `subjects[]`, `participating_members[]`, `contributing_members[]` | `status`, `progress`, `start_date`, `end_date`, `referent` | Tutti |
| `events` | `events` | `uuid` | `participants[]`, `orgs[]`, `members[]`, `partners[]`, `case_givers[]`, `facilitators[]` | `type`, `date_start`, `date_end` | Tutti |
| `results` | `results` | `uuid` | `evidence[] → documents` | `attribution`, `category`, `period_start`, `period_end` | `economicImpact` → solo Direttore/Segreteria |
| `documents` | `documents` | `uuid` | `linked_type`, `linked_id` (polimorfico), `storage_path` | `linked_type`, `linked_id`, `access`, `upload_date` | `access` enum: `tutti`, `segreteria`, `direzione` → RLS per ruolo |
| `links` | `links` | `uuid` | `from_type`, `from_id`, `to_type`, `to_id` (polimorfico) | `from_type`, `from_id`, `to_type`, `to_id` | Tutti |
| `users` | `auth.users` + `public.profiles` | `uuid` (Auth) | — | `email`, `role` | **Solo Direttore** (admin) |
| `audit` | `audit_log` | `uuid` | `user_id → auth.users` | `ts` (DESC), `type`, `target` | **Solo Direttore** |

### 4.3 Ruoli Supabase Auth (Custom Claims)

```javascript
// In app_metadata del JWT (gestito via Edge Function o Trigger)
{
  "role": "direttore" | "segreteria" | "collaboratore",
  "crm_enabled": true
}
```

| Ruolo CRM | `app_metadata.role` | Permessi Database (RLS) |
|-----------|---------------------|-------------------------|
| **Direttore** | `direttore` | **Full access** a tutto; gestione utenti; audit; impostazioni |
| **Segreteria** | `segreteria` | CRUD su tutto **eccetto** `users`/`audit`/`settings`; può vedere `payments` e `economicImpact` |
| **Collaboratore** | `collaboratore` | **Sola lettura** su `contacts`, `affiliations`, `members` (no payments), `activities`, `opportunities`, `calls`, `projects`, `events`, `results` (no economicImpact), `documents` (access=tutti), `links` |

### 4.4 Policy RLS Esemplificative

```sql
-- Esempio: payments (solo Direttore e Segreteria)
CREATE POLICY "payments_finance_access" ON payments
  FOR ALL USING (
    (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('direttore', 'segreteria')
  );

-- Esempio: documents (rispetto campo 'access')
CREATE POLICY "documents_access_control" ON documents
  FOR SELECT USING (
    access = 'tutti'
    OR (access = 'segreteria' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('direttore', 'segreteria'))
    OR (access = 'direzione' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'direttore')
  );

-- Esempio: users (solo Direttore)
CREATE POLICY "users_admin_only" ON public.profiles
  FOR ALL USING (
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'direttore'
  );
```

---

## 5. INTERVENTI NECESSARI (Fase 1 → Fase 2)

### 5.1 Preparazione Repository (Pre-requisito)

| # | Azione | Descrizione | Rischio |
|---|--------|-------------|---------|
| 1 | **Creare branch `develop`** | `git checkout -b develop && git push -u origin develop` | Basso |
| 2 | **Proteggere `main`** | Branch protection rule: require PR, no force push | Basso |
| 3 | **Configurare Netlify Preview** | Deploy da `develop` → `develop--crm-far.netlify.app` | Basso |

### 5.2 Schema Database Supabase (Migrazione 1)

| # | Azione | Dettaglio |
|---|--------|-----------|
| 1.1 | **Scrivere `supabase/migrations/001_initial_schema.sql`** | 13 tabelle + `profiles` + `audit_log`; UUID PK; FK; indici; `pgcrypto` per `gen_random_uuid()` |
| 1.2 | **Applicare migrazione** | `supabase db push` (da CLI locale) o via Dashboard |
| 1.3 | **Verificare tabelle vuote** | `SELECT * FROM information_schema.tables WHERE table_schema = 'public';` |
| 1.4 | **Creare funzioni RPC per query complesse** | `engagement_records(member_id, year)`, `quote_status(member_id)`, `search_all(term)` |

### 5.3 Autenticazione Supabase (Migrazione 2)

| # | Azione | Dettaglio |
|---|--------|-----------|
| 2.1 | **Disabilitare registrazioni pubbliche** | Dashboard → Authentication → Settings → "Enable email signups" = OFF |
| 2.2 | **Configurare inviti** | Solo "Email invite" abilitato; redirect URL = `https://crm-far.netlify.app/auth/callback` |
| 2.3 | **Abilitare MFA (TOTP)** | Authentication → MFA → Enable TOTP |
| 2.4 | **Creare Edge Function `invite-user`** | `supabase.auth.admin.inviteUserByEmail(email, { data: { role } })` — solo Direttore |
| 2.5 | **Trigger `on_auth_user_created` → `public.profiles`** | Inserisce riga in `profiles` con `role` da `raw_app_meta_data` |
| 2.6 | **Helper client `getRole()`** | Legge `supabase.auth.getUser()` → `user.app_metadata.role` |

### 5.4 Layer Dati `api.js` (Migrazione 3)

| # | Azione | Dettaglio |
|---|--------|-----------|
| 3.1 | **Creare `app/js/api.js`** | Wrapper Supabase: `init()`, `auth`, `crud(entity)`, `realtime(entity)`, `storage`, `rpc()` |
| 3.2 | **Mappare `Store.*` → `Api.*`** | Stessa interfaccia: `list()`, `find()`, `create()`, `update()`, `remove()`, `login()`, `logout()`, `currentUser()`, `role()`, `canFinance()`, `canAdmin()` |
| 3.3 | **Gestione sessione** | `onAuthStateChange((event, session) → aggiorna UI)` |
| 3.4 | **Realtime su tabelle chiave** | `activities`, `opportunities`, `projects`, `payments` → aggiorna UI live multi-utente |
| 3.5 | **Fallback offline** | Mantieni `localStorage` cache (PWA) → sync quando online |

### 5.5 Migrazione Dati (Migrazione 4)

| # | Azione | Dettaglio |
|---|--------|-----------|
| 4.1 | **Script export `localStorage` → JSON** | Già esistente: `Store.exportAll()` |
| 4.2 | **Script import JSON → Supabase** | Nuovo: Node script che usa `supabase-js` service_role; ordine topologico per FK |
| 4.3 | **Gestione password** | **Non migrare hash FNV-1a** → invio email "Imposta password" via `supabase.auth.admin.generateLink()` |
| 4.4 | **Allegati base64 → Storage** | Per ogni `documents.fileData`: upload su bucket `crm-documents` → salva `storage_path` in tabella |
| 4.5 | **Validazione referenziale** | Controllo conteggi pre/post migrazione per ogni entità |
| 4.6 | **Backup pre-migrazione** | Export JSON completo salvato su Google Drive + Git (se < 100MB) |

### 5.6 Test e Verifiche (Migrazione 5)

| # | Azione | Dettaglio |
|---|--------|-----------|
| 5.1 | **Test unitari `api.js`** | Mock Supabase client; verifica CRUD, auth, realtime |
| 5.2 | **Test integrazione `develop` preview** | Deploy su Netlify preview → test login, CRUD, realtime, multi-dispositivo |
| 5.3 | **Test RLS** | Login come Direttore, Segreteria, Collaboratore → verifica visibilità/modifica per tabella |
| 5.4 | **Test engagement & report** | Verifica calcoli `engagementRecords`, `quoteStatus`, report assemblea |
| 5.5 | **Penetration test leggero** | OWASP ZAP su preview URL; verifica JWT, RLS, CORS, CSP |

---

## 6. GESTIONE UTENTI PRINCIPALI (SEGRETERIA E DIREZIONE)

### 6.1 Flusso Onboarding

1. **Direttore** (primo admin):
   - Crea account via invito email (inviato da chi configura Supabase)
   - Imposta password + MFA al primo accesso
   - Ruolo `direttore` assegnato via `app_metadata` (Edge Function o manuale in Dashboard)

2. **Segreteria**:
   - Invitata dal Direttore via funzione `invite-user` (solo Direttore può chiamarla)
   - Riceve email con link magico → imposta password + MFA
   - Ruolo `segreteria` assegnato automaticamente

3. **Collaboratori** (futuri):
   - Stesso flusso, ruolo `collaboratore`

### 6.2 Gestione Account

| Operazione | Chi può farla | Come |
|------------|---------------|------|
| Invitare utente | Direttore | UI "Utenti" → "Invita" → chiama Edge Function `invite-user` |
| Disattivare utente | Direttore | `supabase.auth.admin.updateUserById(id, { user_metadata: { active: false } })` + RLS |
| Cambiare ruolo | Direttore | Aggiorna `app_metadata.role` + `public.profiles.role` |
| Reset password | Utente stesso | "Password dimenticata" → email Supabase standard |
| Revocare sessioni | Direttore | `supabase.auth.admin.revokeRefreshTokens(id)` |

---

## 7. MIGRAZIONE SICURA DATI LOCALI

### 7.1 Principi

- **Nessuna cancellazione**: `localStorage` rimane intatto fino a validazione completa
- **Idempotenza**: Script import ri-eseguibile (upsert su PK)
- **Tracciabilità**: Log dettagliato per entità (successi, errori, salti)
- **Rollback**: Backup JSON + `localStorage` originale sempre disponibili

### 7.2 Ordine Topologico Import (rispetto FK)

```
1. users (auth.users + public.profiles)  ← NO hash, solo inviti
2. contacts
3. affiliations (richiede contacts)
4. members (richiede contacts)
5. payments (richiede members)
5. activities (richiede contacts, members, opportunities, calls, projects, events)
6. opportunities (richiede contacts, events, projects, calls)
7. calls (richiede contacts)
8. projects (richiede opportunities, calls, events, contacts, members)
9. events (richiede contacts, members)
10. results (richiede documents)
11. documents (richiede storage upload prima)
12. links (richiede tutte le entità referenziate)
13. audit_log (append-only, da export locale)
```

### 7.3 Gestione Allegati (`documents.fileData` base64)

| Scenario | Azione |
|----------|--------|
| File ≤ 50 MB (limite Supabase Free) | Upload diretto su bucket `crm-documents` → `storage_path` |
| File > 50 MB | **Non migrare automaticamente** → segnalare in log → migrazione manuale su Google Drive + link in `documents` |
| File corrotti/invalidi base64 | Saltare → loggare errore → mantenere riferimento locale |

---

## 8. VERIFICHE DI SICUREZZA PRE-PUBBLICAZIONE

| # | Verifica | Strumento/Metodo | Criterio Pass |
|---|----------|------------------|---------------|
| 1 | **RLS attivo su TUTTE le tabelle** | `SELECT * FROM pg_policies WHERE schemaname='public';` | ≥ 1 policy per tabella |
| 2 | **Nessuna policy `USING (true)` su dati sensibili** | Revisione manuale SQL | `payments`, `results.economicImpact`, `documents`, `users`, `audit_log` protetti |
| 3 | **Auth: registrazioni pubbliche disabilitate** | Dashboard / `auth.config` | `enable_signup = false` |
| 4 | **MFA obbligatorio per Direttore/Segreteria** | `auth.mfa` + policy `auth.requires_mfa` | Verificato login con TOTP |
| 5 | **JWT `app_metadata.role` presente e valido** | Decode token in DevTools | `role` in `['direttore','segreteria','collaboratore']` |
| 6 | **HTTPS forzato + HSTS** | Netlify (automatico) + `netlify.toml` headers | `Strict-Transport-Security: max-age=31536000` |
| 7 | **CSP restrittiva** | `netlify.toml` → `Content-Security-Policy` | `script-src 'self'; object-src 'none'; frame-ancestors 'none';` |
| 8 | **CORS Supabase limitato a dominio Netlify** | Dashboard → API Settings → CORS | Solo `https://crm-far.netlify.app` + preview URLs |
| 9 | **Rate limiting Auth** | Supabase default (non modificabile Free) | Verificato: 60 req/ora per IP su `/token` |
| 10 | **Secret `service_role` NON in frontend** | Grep repo / Netlify env vars | Solo in Edge Functions / script migrazione (server-side) |
| 11 | **Audit log immutabile** | `audit_log` → `FOR INSERT ONLY` policy + trigger `updated_at` bloccato | Verificato |
| 12 | **Backup strategy documentata** | Supabase PITR (Point-in-Time Recovery) + export giornaliero JSON su Drive | Configurato e testato |
| 13 | **Test penetrazione base (OWASP ZAP)** | Scan su preview `develop--crm-far.netlify.app` | Nessuna vulnerabilità High/Critical |
| 14 | **Verifica multi-dispositivo** | Login contemporaneo Direttore + Segreteria su PC diversi | Realtime sync funziona, no conflitti dati |

---

## 9. RISCHI E CRITICITÀ

| Rischio | Probabilità | Impatto | Mitigazione |
|---------|-------------|---------|-------------|
| **Migrazione password hash FNV-1a → Supabase Auth** | Alta | Alto | **Non migrare hash**; reset guidato via email "Imposta password" |
| **Allegati > 50 MB (base64 in localStorage)** | Media | Medio | Identificare pre-migrazione; caricare manualmente su Drive + link |
| **Performance query aggregate (engagement, report)** | Media | Medio | Viste materializzate / RPC `pg_stat_statements` + indici su date/FK |
| **Realtime: conflitti concorrenti su stessa scheda** | Bassa | Medio | Optimistic locking via `updated_at` + notifica UI "modificato da altro utente" |
| **Netlify Free: bandwidth superato da allegati** | Bassa | Alto | Allegati su Supabase Storage (CDN separato) + Drive per file grandi |
| **Vendor lock-in Supabase (PostgREST, Auth, Realtime)** | Media | Basso | Astrazione `api.js` permette swap backend; SQL standard PostgreSQL |
| **Perdita dati durante migrazione** | Bassa | Critico | Backup JSON + localStorage intatto + script idempotente + validazione conteggi |
| **RLS mal configurate → data leak** | Media | Critico | Test automatizzati per ruolo (3 utenze test) + revisione manuale SQL |

---

## 10. COSTI PREVISTI

| Voce | Piano Free | Piano Pro (se necessario) | Note |
|------|------------|---------------------------|------|
| **Supabase** | ✅ **0 €/mese** | $25/mese (Pro) | Free: 500 MB DB, 1 GB Storage, 2 GB bandwidth, 50k MAU — *sufficiente per 2 utenti* |
| **Netlify** | ✅ **0 €/mese** | $19/mese/utente (Pro) | Free: 100 GB bandwidth, 300 build min, **no password protection** |
| **Google Drive** | ✅ **0 €/mese** (15 GB) | $2/mese (100 GB) | Già in uso per documentale primario |
| **Totale stimato** | **0 €/mese** | ~$46/mese | **Nessun costo per sviluppo e test su Free Tier** |

> ⚠️ **Nota critica**: La **Password Protection nativa Netlify NON è disponibile sul piano Free** (errore 422 confermato). La sicurezza perimetrale DEVE essere gestita da **Supabase Auth + RLS**, non da Netlify.

---

## 11. PROSSIMI PASSI (In attesa di approvazione)

### Approvazione richiesta per:

1. **Creare branch `develop`** e proteggere `main` su GitHub
2. **Scrivere migrazione SQL** (`001_initial_schema.sql`) — 13 tabelle + profili + audit
3. **Applicare migrazione** su Supabase (via CLI locale)
4. **Configurare Auth Supabase**: disabilitare signup, abilitare MFA, creare Edge Function `invite-user`
5. **Sviluppare `api.js`** come sostituto trasparente di `store.js`
6. **Testare su Netlify Preview** (`develop` branch) con 2 utenze reali

### Non si procede a:
- ❌ Deploy su produzione Netlify
- ❌ Modifiche al database Supabase senza approvazione
- ❌ Migrazione dati reali (solo dati demo/test)
- ❌ Attivazione servizi a pagamento

---

**Firma ricognizione**: Hexagon (AI Assistant)  
**Data**: 19 dicembre 2026  
**Stato**: **Piano pronto per revisione — In attesa di autorizzazione per Fase 2**