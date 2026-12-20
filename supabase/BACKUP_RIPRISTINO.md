# Backup e Ripristino - CRM Fondazione Ampioraggio

**Versione**: 2.0  
**Data**: 20 dicembre 2026  
**Obiettivo**: Procedure semplici, verificabili, senza servizi a pagamento  
**Nota**: Supabase Free NON include PITR (Point-in-Time Recovery). Strategia basata su export JSON e Google Drive.

---

## Strategia Backup (Livello Free Tier)

| Livello | Cosa | Frequenza | Dove | Ritenzione |
|---------|------|-----------|------|------------|
| **L1 - Codice** | Repository Git completo | Ad ogni commit | GitHub (remoto) + bundle locale | Illimitata |
| **L2 - Export JSON** | Dati completi CRM (compatibile localStorage) | Giornaliero (manuale/automatico) | Google Drive / USB | 90 giorni |
| **L3 - Schema** | Struttura DB + migrazioni | Ad ogni migrazione | GitHub (supabase/migrations/) | Illimitata |
| **L4 - Allegati** | File originali bucket crm-documents | Continui (mirror) | Google Drive (già in uso) | Illimitata |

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
git bundle verify crm-far-backup-20261220.bundle

# Ripristino da bundle (in nuova cartella)
git clone crm-far-backup-20261220.bundle crm-far-restored
```

---

## 2. Backup Database (Export JSON)

### Export JSON Giornaliero (Manuale/Script)

#### Da Applicazione (Browser Console)
```javascript
// Nel browser con CRM aperto (dopo login)
const backup = await Store.exportAll();  // Ritorna JSON string
// Salva su file: crm-data-backup-20261220.json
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
  "exported_at": "2026-12-20T10:30:00.000Z",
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
- **File fisici**: mantenuti su **Google Drive** (già in uso dalla Fondazione)
- `documents.storage_path` = riferimento per ripristino
- Export JSON include metadati + `storage_path`

### Ripristino File
```bash
# Se bucket corroso: ricarica da Google Drive usando storage_path come riferimento
# Script: per ogni documento con storage_path, scarica da Drive → upload Supabase
```

---

## 4. Ripristino (Disaster Recovery)

### Scenario A: Errore Applicazione / Corruzione Dati Recente

```bash
# 1. Usa export JSON più recente (L2)
#    File: crm-backup-20261220.json su Google Drive

# 2. Trunca database (ordinamento inverso FK)
psql "postgresql://..." -c "
TRUNCATE links, documents, results, activities, projects, events,
       calls, opportunities, payments, members, affiliations, contacts
RESTART IDENTITY CASCADE;"

# 3. Re-import da JSON (script migrazione inverso o manuale)
node migrate-from-json.js crm-backup-20261220.json
```

### Scenario B: Corruzione Grave / Errore Migrazione (Qualsiasi momento)

```bash
# 1. Usa export JSON più recente (L2)
#    File: crm-backup-YYYYMMDD.json su Google Drive

# 2. Se serve, ricrea progetto Supabase (stesso Piano Free)
# 3. Applica migrazioni da GitHub: supabase db push
# 4. Configura Auth: disabilita signup, crea inviti Direttore+Segreteria
# 5. Crea bucket Storage crm-documents + policy
# 6. Importa dati da export JSON (L2)
# 7. Ricarica allegati da Google Drive
# 8. Verifica RLS, test login
# Tempo stimato: ~2-3 ore
```

---

## 5. Verifica Backup (Test Periodici)

### Mensile (Calendario)
| Test | Come | Criterio Pass |
|------|------|---------------|
| **Git bundle** | `git bundle verify crm-far-backup-*.bundle` | Exit code 0 |
| **Export JSON** | `node verify-backup.js crm-backup-*.json` | Conteggi match DB attuale ±5% |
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
1. Re-import da export JSON (30 min)
2. Verifica accessi Direttore + Segreteria
```

---

## 7. Costi Backup (Piano Free)

| Componente | Costo | Note |
|------------|-------|------|
| GitHub (repo privato) | **0 €** | Illimitato |
| Export JSON (script locale) | **0 €** | Node.js locale o GitHub Actions (minuti gratis) |
| Google Drive (15 GB) | **0 €** | Già in uso, backup JSON ~10-50 MB |
| **Totale** | **0 €/mese** | Nessun servizio a pagamento |

---

## 8. Checklist Prontezza Ripristino

- [ ] Repository Git sincronizzato su GitHub (`main` + `develop`)
- [ ] Bundle Git locale aggiornato mensilmente
- [ ] Export JSON giornaliero su Google Drive (ultimi 30 gg)
- [ ] File originali allegati su Google Drive (mirror)
- [ ] Script `verify-backup.js` testato e funzionante
- [ ] Contatto tecnico di riferimento definito e informato
- [ ] Procedura 1-pagina stampata e accessibile a Direttore/Segreteria

---

**Nota**: Questa documentazione è pronta per la Fase 2B. L'export JSON giornaliero richiede esecuzione manuale o automazione via GitHub Actions (da configurare in Fase 2B). Non fare riferimento a PITR: non disponibile su piano Free.