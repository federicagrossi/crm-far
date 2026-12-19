# Configurazione Supabase Auth - CRM Fondazione Ampioraggio

**Versione**: 1.0  
**Data**: 19 dicembre 2026  
**Fase**: 2A - Preparazione (NON applicare ancora)  
**Progetto**: `xlxmbaxgwbcytehsuiut`

---

## Obiettivi

- **Solo 2 utenti reali**: Direttore + Segreteria
- **Inviti controllati**: Nessuna registrazione pubblica
- **MFA opzionale** (non obbligatorio in Fase 2)
- **Ruoli via JWT**: `app_metadata.role` per RLS
- **Sicurezza perimetrale**: Auth = unico gate (Netlify Free non ha password protection)

---

## 1. Disabilitare Registrazioni Pubbliche

**Dashboard → Authentication → Settings → General**

| Impostazione | Valore | Note |
|--------------|--------|------|
| **Enable email signups** | ❌ **OFF** | Blocca `/auth/v1/signup` |
| **Enable email confirmations** | ✅ ON | Email verifica obbligatoria |
| **Enable phone signups** | ❌ OFF | Non usato |
| **Enable phone confirmations** | ❌ OFF | Non usato |
| **Secure email change** | ✅ ON | Conferma cambio email |
| **Minimum password length** | 8 | Default Supabase |

**Risultato**: Nessun utente può auto-registrarsi. Solo admin (Direttore) può invitare.

---

## 2. Configurare Provider Email (Solo Inviti)

**Dashboard → Authentication → Providers → Email**

| Impostazione | Valore |
|--------------|--------|
| **Enable Email provider** | ✅ ON |
| **Double confirm email changes** | ✅ ON |
| **Allow unverified emails** | ❌ OFF |
| **Redirect URL** | `https://crm-far.netlify.app/auth/callback` |
| **Redirect URL (preview)** | `https://develop--crm-far.netlify.app/auth/callback` |

> **Nota**: L'URL di redirect deve corrispondere a quello configurato in `netlify.toml` e nell'app.

---

## 3. MFA (Multi-Factor Authentication)

**Dashboard → Authentication → Settings → MFA**

| Impostazione | Valore Fase 2 | Note |
|--------------|---------------|------|
| **Enable MFA** | ✅ ON | Disponibile ma non forzato |
| **MFA Level** | `optional` | Utente sceglie se attivare |
| **Fattori** | TOTP (Authenticator App) | SMS non necessario |

### Perché MFA Opzionale in Fase 2

| Motivo | Spiegazione |
|--------|-------------|
| **Solo 2 utenti** | Direttore e Segreteria conoscono il rischio |
| **Setup rapido** | Priorità: accesso funzionante da subito |
| **Recovery codes** | Gestione manuale (stampa + cassaforte) aggiunge complessità |
| **Futuro** | Obbligatorio per Collaboratori esterni (Fase 3) |

### Come Attivare MFA (quando l'utente vuole)
1. Login → Profilo → "Autenticazione a due fattori"
2. Scansiona QR con Google Authenticator / Authy / 1Password / Bitwarden
3. Salva **10 recovery codes** in luogo sicuro (cassaforte fisica o password manager)
4. Da quel momento: login = password + codice TOTP

### Reset MFA (solo Direttore via Dashboard)
```
Dashboard → Authentication → Users → [utente] → "Revoke MFA factors"
```
Poi utente ri-configura al prossimo login.

---

## 4. Creazione Utenti Principali (Inviti)

### Metodo: Dashboard (Manuale, per 2 utenti)

**Dashboard → Authentication → Users → Invite User**

#### Utente 1: Direttore
| Campo | Valore |
|-------|--------|
| **Email** | `direzione@fondazioneampioraggio.it` (email reale Fondazione) |
| **Redirect to** | `https://crm-far.netlify.app/auth/callback` |
| **User Metadata (JSON)** | ```json { "role": "direttore", "full_name": "Direzione Fondazione" } ``` |

#### Utente 2: Segreteria
| Campo | Valore |
|-------|--------|
| **Email** | `segreteria@fondazioneampioraggio.it` (email reale Fondazione) |
| **Redirect to** | `https://crm-far.netlify.app/auth/callback` |
| **User Metadata (JSON)** | ```json { "role": "segreteria", "full_name": "Segreteria Operativa" } ``` |

### Flusso Primo Accesso (per entrambi)
1. Ricevono email: "You've been invited to crm-far"
2. Click link → pagina Supabase "Set your password"
3. Impostano password (≥8 caratteri)
4. **Opzionale**: Attivano MFA (TOTP)
5. Redirect automatico a `https://crm-far.netlify.app/`
6. Trigger DB `on_auth_user_created` → crea riga in `public.profiles`

### Metodo Alternativo: Edge Function `invite-user` (per futuri collaboratori)

**Da creare in Fase 2B** - solo Direttore può chiamarla via UI "Utenti → Invita".

```typescript
// supabase/functions/invite-user/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

serve(async (req) => {
  // Verifica autenticazione chiamante
  const authHeader = req.headers.get('Authorization');
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { global: { headers: { Authorization: authHeader! } } }
  );
  
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return new Response('Unauthorized', { status: 401 });
  
  // Verifica ruolo Direttore
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'direttore') return new Response('Forbidden', { status: 403 });
  
  // Invita nuovo utente
  const { email, role, full_name } = await req.json();
  const { data, error } = await supabase.auth.admin.inviteUserByEmail(email, {
    data: { role, full_name },
    redirectTo: 'https://crm-far.netlify.app/auth/callback'
  });
  
  if (error) return new Response(error.message, { status: 400 });
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
});
```

---

## 5. Custom Access Token Hook (JWT con Ruolo)

**Obiettivo**: `auth.jwt()` contiene `app_metadata.role` per funzioni RLS `public.current_user_role()`

**Dashboard → Database → Functions → New Function**

```sql
CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE
    claims jsonb := event->'claims';
    user_role text;
    can_fin boolean;
    can_ed boolean;
    can_adm boolean;
BEGIN
    -- Estrae ruolo e permessi dal profilo
    SELECT role, can_finance, can_edit, can_admin
    INTO user_role, can_fin, can_ed, can_adm
    FROM public.profiles 
    WHERE id = (event->>'user_id')::uuid AND active;
    
    -- Aggiunge claim custom al JWT
    claims := jsonb_set(claims, '{app_metadata,role}', to_jsonb(user_role));
    claims := jsonb_set(claims, '{app_metadata,can_finance}', to_jsonb(can_fin));
    claims := jsonb_set(claims, '{app_metadata,can_edit}', to_jsonb(can_ed));
    claims := jsonb_set(claims, '{app_metadata,can_admin}', to_jsonb(can_adm));
    
    RETURN jsonb_build_object('claims', claims);
END;
$$;
```

**Dashboard → Authentication → Hooks → Custom Access Token Hook**
- Seleziona: `public.custom_access_token_hook`
- Save

### Verifica Funzionamento
```javascript
// In browser console dopo login
const { data: { session } } = await supabase.auth.getSession();
console.log(session.user.app_metadata);
// Risultato atteso:
// { role: "direttore", can_finance: true, can_edit: true, can_admin: true }
```

---

## 6. Trigger Auto-Creazione Profilo

**Da eseguire in SQL Editor (Dashboard) DOPO aver creato la migrazione schema**

```sql
-- Trigger: quando auth.users INSERT → crea public.profiles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, role, can_finance, can_edit, can_admin, can_see, visible_fields, active)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
        COALESCE(NEW.raw_user_meta_data->>'role', 'collaboratore')::user_role,
        COALESCE((NEW.raw_user_meta_data->>'can_finance')::boolean, false),
        COALESCE((NEW.raw_user_meta_data->>'can_edit')::boolean, true),
        COALESCE((NEW.raw_user_meta_data->>'can_admin')::boolean, false),
        COALESCE((NEW.raw_user_meta_data->>'can_see')::text[], '{}'),
        COALESCE((NEW.raw_user_meta_data->>'visible_fields')::jsonb, '{}'),
        true
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

> **Importante**: `SECURITY DEFINER` permette al trigger di scrivere in `public.profiles` anche se l'utente non ha ancora permessi RLS.

---

## 7. Configurazione CORS (Per Netlify Preview + Produzione)

**Dashboard → API Settings → CORS Configuration**

| Origin | Note |
|--------|------|
| `https://crm-far.netlify.app` | Produzione |
| `https://develop--crm-far.netlify.app` | Preview `develop` branch |
| `https://*.netlify.app` | Altri preview (opzionale) |
| `http://localhost:3000` | Sviluppo locale (se usato) |

> **Non usare `*`** - Limita ai domini Netlify reali.

---

## 8. Rate Limiting (Default Supabase Free)

| Endpoint | Limite | Note |
|----------|--------|------|
| `/auth/v1/token` (login) | 60 req/ora per IP | Non modificabile Free |
| `/auth/v1/signup` | Disabilitato | Già OFF |
| `/auth/v1/invite` | 10 req/ora per IP | Solo service_role |
| Database queries | 100 req/10s per IP | PostgREST default |

**Sufficiente per 2 utenti**. Se serve più: piano Pro ($25/mese).

---

## 9. Verifiche Post-Configurazione (Checklist)

| # | Verifica | Come Testare | Criterio Pass |
|---|----------|--------------|---------------|
| 1 | **Signup pubblico bloccato** | `curl -X POST .../auth/v1/signup -d '{"email":"test@test.it"}'` | HTTP 400/403 |
| 2 | **Invito Direttore funziona** | Dashboard → Invite → email ricevuta → password + login OK | Login riuscito |
| 3 | **Invito Segreteria funziona** | Stesso sopra | Login riuscito |
| 4 | **Profilo creato automatico** | `SELECT * FROM profiles WHERE email = 'direzione@...'` | 1 riga, role=direttore |
| 5 | **JWT contiene role** | Browser DevTools → Application → LocalStorage `sb-...-auth-token` → decode | `app_metadata.role = "direttore"` |
| 6 | **RLS Direttore: vede payments** | Login Direttore → `SELECT * FROM payments` | Righe visibili |
| 7 | **RLS Segreteria: vede payments** | Login Segreteria → `SELECT * FROM payments` | Righe visibili |
| 8 | **RLS Collaboratore: NON vede payments** | (Test futuro) `SELECT * FROM payments` | 0 righe (policy) |
| 9 | **MFA opzionale attivabile** | Profilo utente → "Two-factor authentication" → QR scan | TOTP funziona |
| 10 | **CORS OK su preview** | Apri `develop--crm-far.netlify.app` → login → no errori CORS console | Network OK |
| 11 | **Logout pulito** | Click "Esci" → redirect login → localStorage pulito | `auth.getSession()` = null |

---

## 10. Credenziali da Conservare (Sicuro)

| Credenziale | Dove | Chi Ha Accesso |
|-------------|------|----------------|
| **Project URL** | `https://xlxmbaxgwbcytehsuiut.supabase.co` | Pubblico (frontend) |
| **Publishable Key (anon)** | `eyJ...` (legacy + default) | Pubblico (frontend) |
| **Service Role Key** | `eyJ...` (inizia con `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`) | **SOLO script migrazione / Edge Functions / Direttore** |
| **JWT Secret** | Dashboard → Settings → API | Mai usato direttamente |
| **Database Password** | Dashboard → Settings → Database | Solo per connessione diretta `psql` (raro) |

> **Regola d'oro**: `service_role` key **MAI** in frontend, MAI in repo Git, MAI in Netlify env vars. Solo in `.env.migration` locale (gitignored) e Edge Functions Supabase.

---

## 11. Costi Auth (Piano Free)

| Voce | Costo | Limite Free |
|------|-------|-------------|
| **Utenti attivi mensili (MAU)** | 0 € | 50.000 (noi: 2) |
| **Inviti email** | 0 € | Inclusi |
| **MFA (TOTP)** | 0 € | Incluso |
| **Custom Hooks** | 0 € | Inclusi (Edge Functions: 500k invocazioni/mese) |
| **Password reset email** | 0 € | Inclusi |
| **Totale** | **0 €/mese** | **Nessun costo** |

---

## 12. Prossimi Passi (Fase 2B - Da Autorizzare)

1. ✅ **Documentazione pronta** (questo file)
2. ⏳ **Applicare migrazione schema** (`001_initial_schema.sql`) su Supabase
3. ⏳ **Configurare Auth** (passi 1-8 sopra) via Dashboard
4. ⏳ **Creare 2 inviti** (Direttore + Segreteria) con email reali Fondazione
5. ⏳ **Verifiche checklist** (passo 9)
6. ⏳ **Creare bucket Storage** `crm-documents` + policy
7. ⏳ **Sviluppare `api.js`** wrapper Supabase
8. ⏳ **Test Netlify Preview** con dati demo

---

**Nota**: Questa configurazione è progettata per **2 utenti reali**. L'aggiunta di collaboratori futuri richiederà solo: invito via UI "Utenti" (chiama Edge Function `invite-user`) → ruolo `collaboratore` → RLS già predisposta.