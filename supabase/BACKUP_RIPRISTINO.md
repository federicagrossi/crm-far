# Backup e Ripristino - CRM Fondazione Ampioraggio

**Versione**: 1.0  
**Data**: 19 dicembre 2026  
**Obiettivo**: Procedure semplici, verificabili, senza servizi a pagamento

---

## Strategia Backup (Livello Free Tier)

| Livello | Cosa | Frequenza | Dove | Ritenzione |
|---------|------|-----------|------|------------|
| **L1 - Codice** | Repository Git completo | Ad ogni commit | GitHub (remoto) + bundle locale | Illimitata |
| **L2 - Database** | PITR Supabase (Point-in-Time Recovery) | Continuo (automatico) | Supabase managed | **7 giorni** (Free Tier) |
| **L3 - Export JSON** | Dati completi CRM (compatibile localStorage) | Giornaliero (manuale/automatico) | Google Drive / USB | 90 giorni |
| **L4 - Schema** | Struttura DB + migrazioni | Ad ogni migrazione | GitHub (supabase/migrations/) | Illimitata |

---

## 1. Backup Codice (Git)

### Automatico (già attivo)
- Ogni `git push` su `main` o `develop` → backup su GitHub
- History completa, ripristino per commit/hash

### Manuale (Bundle locale - consigliato mensile)
```bash
# Crea bundle completo (include tutti i branch, tag, history)
git bundle create crm-far-backup-$(date +%Y%m%d).bundle --all

# Verifica bundle
git bundle verify crm-far-backup-20261219.bundle

# Ripristino da bundle (in nuova cartella)
git clone crm-far-backup-20261219.bundle crm-far-restored
```

---

## 2. Backup Database (Supabase)

### PITR - Point-in-Time Recovery (Automatico, Free Tier)
- **Cosa**: Backup continuo WAL (Write-Ahead Log)
- **Ritenzione**: **7 giorni** (limite Free Tier)
- **Ripristino**: Qualsiasi punto negli ultimi 7 giorni, nuova branch DB
- **Costo**: Incluso nel piano Free
- **Come attivare**: Già attivo di default su Supabase

```bash
# Via CLI per creare branch di ripristino (point-in-time)
supabase branches create restore-20261219 --region eu-west-1 --point-in-time "2026-12-19 10:00:00+00"

# Poi connetti a quella branch per verificare/estrarre dati
```

### Export JSON Giornaliero (Manuale/Script)

#### Da Applicazione (Browser Console)
```javascript
// Nel browser con CRM aperto (dopo login)
const backup = await Store.exportAll();  // Ritorna JSON string
// Salva su file: crm-data-backup-20261219.json
```

#### Da Script Node (Automatizzabile)
```javascript
// backup-json.js - Eseguibile via cron/GitHub Actions
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const ENTITIES = [
  'contacts', 'affiliations', 'members', 'payments',
  'activities', 'opportunities', 'calls', 'projects',
  'events', 'results', 'documents', 'links', 'audit_log'
];

async function exportAll() {
  const data = { entities: {}, exported_at: new Date().toISOString() };
  
  for (const entity of ENTITIES) {
    const { data: rows, error } = await supabase.from(entity).select('*');
    if (error) throw error;
    data.entities[entity] = rows;
    console.log(`${entity}: ${rows.length} righe`);
  }
  
  const filename = `crm-backup-${new Date().toISOString().split('T')[0]}.json`;
  fs.writeFileSync(filename, JSON.stringify(data, null, 2));
  console.log(`Backup salvato: ${filename}`);
  
  // Upload su Google Drive (opzionale, richiede API)
  // await uploadToDrive(filename);
}

exportAll().catch(console.error);
```

#### Formato Export (Compatibile localStorage)
```json
{
  "exported_at": "2026-12-19T10:30:00.000Z",
  "entities": {
    "contacts": [{ "id": "uuid", "kind": "Persona", "name": "...", ... }],
    "members": [...],
    "payments": [...],
    ...
  }
}
```

---

## 3. Backup Allegati (Storage)

### Supabase Storage (Bucket `crm-documents`)
- **Backup automatico**: Incluso in PITR database (metadati in tabella `documents`)
- **File fisici**: Replicati su CDN Supabase (non scaricabili in bulk via Free Tier)
- **Strategia**: 
  - File originali mantenuti su **Google Drive** (già in uso dalla Fondazione)
  - `documents.storage_path` = riferimento per ripristino
  - Export JSON include metadati + `storage_path`

### Ripristino File
```bash
# Se bucket corroso: ricarica da Google Drive usando storage_path come riferimento
# Script: per ogni documento con storage_path, scarica da Drive → upload Supabase
```

---

## 4. Ripristino (Disaster Recovery)

### Scenario A: Errore Applicazione / Corruzione Dati Recente (< 7 giorni)

```bash
# 1. Crea branch DB point-in-time (Supabase CLI)
supabase branches create recovery-$(date +%Y%m%d) --point-in-time "2026-12-19 09:00:00+00"

# 2. Verifica dati su branch recovery
#    (connetti con credenziali branch, esegui query di controllo)

# 3. Se OK: promuovi branch a produzione OPPURE esporta dati → re-import su main
supabase branches promote recovery-20261219  # ATTENZIONE: sovrascrive main DB
```

### Scenario B: Corruzione Grave / Errore Migrazione (Qualsiasi momento)

```bash
# 1. Usa export JSON più recente (L3)
#    File: crm-backup-20261218.json su Google Drive

# 2. Trunca database (ordinamento inverso FK)
psql "postgresql://..." -c "
TRUNCATE links, documents, results, activities, projects, events,
       calls, opportunities, payments, members, affiliations, contacts
RESTART IDENTITY CASCADE;"

# 3. Re-import da JSON (script migrazione inverso o manuale)
node migrate-from-json.js crm-backup-20261218.json
```

### Scenario C: Perdita Totale Account Supabase (Estremo)

```bash
# 1. Ricrea progetto Supabase (stesso Piano Free)
# 2. Applica migrazioni da GitHub: supabase db push
# 3. Configura Auth: disabilita signup, crea inviti Direttore+Segreteria
# 4. Crea bucket Storage crm-documents + policy
# 5. Importa dati da export JSON (L3)
# 6. Ricarica allegati da Google Drive
# 7. Verifica RLS, test login
# Tempo stimato: ~2-3 ore
```

---

## 5. Verifica Backup (Test Periodici)

### Mensile (Calendario)
| Test | Come | Criterio Pass |
|------|------|---------------|
| **Git bundle** | `git bundle verify crm-far-backup-*.bundle` | Exit code 0 |
| **Export JSON** | `node verify-backup.js crm-backup-*.json` | Conteggi match DB attuale ±5% |
| **PITR** | `supabase branches create test-pitr --point-in-time "-1 day"` | Branch creata, query OK |
| **Ripristino parziale** | Trunca 1 tabella (es. `activities`) → re-import da JSON | Conteggio identico, FK valide |

### Script Verifica `verify-backup.js`
```javascript
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const backup = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

for (const [entity, rows] of Object.entries(backup.entities)) {
  const { count, error } = await supabase.from(entity).select('*', { count: 'exact', head: true });
  if (error) { console.error(`❌ ${entity}:`, error.message); continue; }
  const diff = Math.abs(count - rows.length);
  const pct = count > 0 ? (diff / count * 100).toFixed(1) : 0;
  const status = diff === 0 ? '✅' : (pct < 5 ? '⚠️' : '❌');
  console.log(`${status} ${entity}: backup=${rows.length} db=${count} diff=${diff} (${pct}%)`);
}
```

---

## 6. Documentazione Operativa (1 Pagina per Direttore/Segreteria)

### Backup Giornaliero (Eseguire a fine giornata)
```
1. Apri CRM su browser (https://crm-far.netlify.app)
2. Console sviluppatori (F12) → Console
3. Incolla: await Store.exportAll()
4. Clicca link download → salva su Google Drive / Cartella Condivisa "CRM Backup"
5. Rinomina: crm-backup-YYYYMMDD.json
```

### Ripristino Emergenza (Solo Direttore)
```
CHIAMA: [Contatto Tecnico di Riferimento]
FORNISCI: 
- Ultimo file backup: crm-backup-YYYYMMDD.json (su Drive)
- Orario problema riscontrato
- Cosa non funziona (es. "pagamenti spariti", "errore salvataggio")

TECNICO ESEGUE:
1. Verifica PITR Supabase (ultimi 7 giorni)
2. Se OK: ripristino point-in-time (15 min)
3. Altrimenti: re-import da JSON backup (30 min)
4. Verifica accessi Direttore + Segreteria
```

---

## 7. Costi Backup (Piano Free)

| Componente | Costo | Note |
|------------|-------|------|
| GitHub (repo privato) | **0 €** | Illimitato |
| Supabase PITR (7gg) | **0 €** | Incluso Free Tier |
| Google Drive (15 GB) | **0 €** | Già in uso, backup JSON ~10-50 MB |
| Script/Automazione | **0 €** | Node.js locale o GitHub Actions (minuti gratis) |
| **Totale** | **0 €/mese** | Nessun servizio a pagamento |

---

## 8. Checklist Prontezza Ripristino

- [ ] Repository Git sincronizzato su GitHub (`main` + `develop`)
- [ ] Bundle Git locale aggiornato mensilmente
- [ ] Export JSON giornaliero su Google Drive (ultimi 30 gg)
- [ ] PITR Supabase attivo (verificato: 7 giorni)
- [ ] File originali allegati su Google Drive (mirror)
- [ ] Script `verify-backup.js` testato e funzionante
- [ ] Contatto tecnico di riferimento definito e informato
- [ ] Procedura 1-pagina stampata e accessibile a Direttore/Segreteria

---

**Nota**: Questa documentazione è pronta per la Fase 2B. I backup automatici (PITR) sono già attivi su Supabase. L'export JSON giornaliero richiede esecuzione manuale o automazione via GitHub Actions (da configurare in Fase 2B).