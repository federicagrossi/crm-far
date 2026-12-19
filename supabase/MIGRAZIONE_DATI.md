# Procedura Migrazione Dati localStorage → Supabase

**Versione**: 1.0  
**Data**: 19 dicembre 2026  
**Fase**: 2A - Preparazione (NON applicare ancora)

---

## Principi Guida

1. **Nessuna cancellazione**: `localStorage` rimane intatto fino a validazione completa
2. **Idempotenza**: Script ri-eseguibile (upsert su PK UUID)
3. **Tracciabilità**: Log dettagliato per entità (successi, errori, salti)
4. **Rollback**: Backup JSON + `localStorage` originale sempre disponibili
5. **Dati sensibili**: Password NON migrate → reset guidato via email

---

## Ordine Topologico Import (Rispetto Foreign Keys)

```
┌─────────────────────────────────────────────────────────────────┐
│ 1.  auth.users (invitati) + public.profiles (auto-trigger)     │
├─────────────────────────────────────────────────────────────────┤
│ 2.  contacts                                                    │
├─────────────────────────────────────────────────────────────────┤
│ 3.  affiliations  (richiede contacts)                          │
├─────────────────────────────────────────────────────────────────┤
│ 4.  members       (richiede contacts)                          │
├─────────────────────────────────────────────────────────────────┤
│ 5.  payments      (richiede members)                           │
├─────────────────────────────────────────────────────────────────┤
│ 6.  opportunities (richiede contacts, events)                  │
├─────────────────────────────────────────────────────────────────┤
│ 7.  calls         (richiede contacts)                          │
├─────────────────────────────────────────────────────────────────┤
│ 8.  events        (richiede contacts, members)                 │
├─────────────────────────────────────────────────────────────────┤
│ 9.  projects      (richiede opportunities, calls, events,      │
│                   contacts, members)                           │
├─────────────────────────────────────────────────────────────────┤
│ 10. activities    (richiede contacts, members, opportunities,  │
│                   calls, projects, events)                     │
├─────────────────────────────────────────────────────────────────┤
│ 11. results       (richiede documents)                         │
├─────────────────────────────────────────────────────────────────┤
│ 12. documents     (richiede Storage upload PRIMA)              │
├─────────────────────────────────────────────────────────────────┤
│ 13. links         (richiede tutte le entità referenziate)      │
├─────────────────────────────────────────────────────────────────┤
│ 14. audit_log     (append-only, da export locale)              │
└─────────────────────────────────────────────────────────────────┘
```

---

## Mapping Campi localStorage → Database

### Contatti (`contacts`)
| localStorage | Database | Note |
|--------------|----------|------|
| `id` | `id` (uuid) | Generato nuovo se non UUID valido |
| `kind` | `kind` | Enum: 'Persona' \| 'Organizzazione' |
| `name` | `name` | Obbligatorio |
| `email` | `email` | citext (case-insensitive) |
| `phone` | `phone` | |
| `address` | `address` | |
| `website` | `website` | |
| `role` | `role` | Ruolo professionale |
| `tagsText` | `tags_text` | Stringa virgole, search via trigram |
| `description` | `description` | |
| `notes` | `notes` | |
| `certainty` | `certainty` | Enum |
| `createdAt` | `created_at` | ISO timestamp |
| `createdBy` | `created_by` | → profiles.id |

### Affiliazioni (`affiliations`)
| localStorage | Database | Note |
|--------------|----------|------|
| `personId` | `person_id` | FK → contacts (kind='Persona') |
| `orgId` | `org_id` | FK → contacts (kind='Organizzazione') |
| `role` | `role` | |
| `startDate` | `start_date` | |
| `endDate` | `end_date` | Nullable |
| `certainty` | `certainty` | |
| `notes` | `notes` | |

### Soci (`members`)
| localStorage | Database | Note |
|--------------|----------|------|
| `contactId` | `contact_id` | FK → contacts, UNIQUE |
| `memberType` | `member_type` | Enum |
| `joinDate` | `join_date` | Default today |
| `status` | `status` | Enum |
| `internalRole` | `internal_role` | |
| `participation` | `participation` | |
| `certainty` | `certainty` | |
| `notes` | `notes` | |

### Pagamenti (`payments`) — **SENSIBILE**
| localStorage | Database | Note |
|--------------|----------|------|
| `memberId` | `member_id` | FK → members |
| `year` | `year` | Integer |
| `type` | `type` | Enum: 'Ordinaria' \| 'Straordinaria' |
| `amountDue` | `amount_due` | numeric(10,2) |
| `amountPaid` | `amount_paid` | numeric(10,2), default 0 |
| `dueDate` | `due_date` | |
| `paidDate` | `paid_date` | Nullable |
| `receipt` | `receipt` | Riferimento ricevuta |
| `certainty` | `certainty` | |
| `notes` | `notes` | |
| **UNIQUE** | `(member_id, year, type)` | Evita duplicati |

### Attività (`activities`)
| localStorage | Database | Note |
|--------------|----------|------|
| `date` | `date` | Date (non timestamptz) |
| `type` | `type` | Enum activity_type |
| `title` | `title` | Obbligatorio |
| `description` | `description` | |
| `people` | `people` | uuid[] → contacts (Persona) |
| `orgs` | `orgs` | uuid[] → contacts (Organizzazione) |
| `members` | `members` | uuid[] → members (generico) |
| `participatingMembers` | `participating_members` | uuid[] |
| `contributingMembers` | `contributing_members` | uuid[] |
| `proposedByMemberId` | `proposed_by_member_id` | FK → members |
| `contributionType` | `contribution_type` | Enum |
| `opportunityId` | `opportunity_id` | FK → opportunities |
| `callId` | `call_id` | FK → calls |
| `projectId` | `project_id` | FK → projects |
| `eventId` | `event_id` | FK → events |
| `nextStep` | `next_step` | |
| `dueDate` | `due_date` | |
| `notes` | `notes` | |

### Sviluppi (`opportunities`)
| localStorage | Database | Note |
|--------------|----------|------|
| `title` | `title` | Obbligatorio |
| `description` | `description` | |
| `proposalDate` | `proposal_date` | |
| `proponent` | `proponent` | |
| `origin` | `origin` | |
| `eventId` | `event_id` | FK → events |
| `people` | `people` | uuid[] → contacts (Persona) |
| `orgs` | `orgs` | uuid[] → contacts (Organizzazione) |
| `referent` | `referent` | |
| `status` | `status` | Enum opportunity_status |
| `priority` | `priority` | Enum priority_level |
| `dueDate` | `due_date` | |
| `nextStep` | `next_step` | |
| `nextStepDate` | `next_step_date` | |
| `outcome` | `outcome` | |
| `projectId` | `project_id` | FK → projects |
| `callId` | `call_id` | FK → calls |
| `certainty` | `certainty` | |

### Bandi (`calls`)
| localStorage | Database | Note |
|--------------|----------|------|
| `title` | `title` | Obbligatorio |
| `promoter` | `promoter` | |
| `description` | `description` | |
| `beneficiaries` | `beneficiaries` | |
| `requirements` | `requirements` | |
| `dueDate` | `due_date` | |
| `amount` | `amount` | numeric(12,2) |
| `link` | `link` | URL |
| `status` | `status` | Enum call_status |
| `referent` | `referent` | |
| `partners` | `partners` | uuid[] → contacts (Organizzazione) |
| `notes` | `notes` | |

### Progetti (`projects`)
| localStorage | Database | Note |
|--------------|----------|------|
| `kind` | `kind` | Enum project_kind |
| `title` | `title` | Obbligatorio |
| `description` | `description` | |
| `proposalDate` | `proposal_date` | |
| `proponent` | `proponent` | |
| `objectives` | `objectives` | |
| `subjects` | `subjects` | uuid[] → contacts |
| `participatingMembers` | `participating_members` | uuid[] → members |
| `contributingMembers` | `contributing_members` | uuid[] → members |
| `activitiesText` | `activities_text` | |
| `responsibilities` | `responsibilities` | |
| `progress` | `progress` | 0-100 |
| `status` | `status` | Enum project_status |
| `startDate` | `start_date` | |
| `endDate` | `end_date` | |
| `resultsSummary` | `results_summary` | |
| `opportunityId` | `opportunity_id` | FK → opportunities |
| `callId` | `call_id` | FK → calls |
| `eventId` | `event_id` | FK → events |
| `referent` | `referent` | |
| `notes` | `notes` | |

### Eventi (`events`)
| localStorage | Database | Note |
|--------------|----------|------|
| `title` | `title` | Obbligatorio |
| `type` | `type` | Enum event_type |
| `edition` | `edition` | |
| `dateStart` | `date_start` | Obbligatorio |
| `dateEnd` | `date_end` | |
| `place` | `place` | |
| `description` | `description` | |
| `participants` | `participants` | uuid[] → contacts (Persona) |
| `orgs` | `orgs` | uuid[] → contacts (Organizzazione) |
| `members` | `members` | uuid[] → members (generico) |
| `participatingMembers` | `participating_members` | uuid[] |
| `contributingMembers` | `contributing_members` | uuid[] |
| `partners` | `partners` | uuid[] → contacts (Organizzazione) |
| `caseGivers` | `case_givers` | uuid[] → contacts (Persona) |
| `facilitators` | `facilitators` | uuid[] → contacts (Persona) |
| `tablesText` | `tables_text` | |
| `relationshipsText` | `relationships_text` | |
| `proposalsText` | `proposals_text` | |
| `outcomesText` | `outcomes_text` | |
| `notes` | `notes` | |

### Risultati (`results`)
| localStorage | Database | Note |
|--------------|----------|------|
| `title` | `title` | Obbligatorio |
| `description` | `description` | |
| `attribution` | `attribution` | Enum result_attribution |
| `category` | `category` | Enum result_category |
| `periodStart` | `period_start` | |
| `periodEnd` | `period_end` | |
| `beneficiariesText` | `beneficiaries_text` | |
| `collaborationsText` | `collaborations_text` | |
| `newRelationshipsText` | `new_relationships_text` | |
| `opportunitiesText` | `opportunities_text` | |
| `projectsText` | `projects_text` | |
| `economicImpact` | `economic_impact` | **SENSIBILE** numeric(12,2) |
| `evidence` | `evidence` | uuid[] → documents |
| `notes` | `notes` | |

### Documenti (`documents`) — **CON ALLEGATI**
| localStorage | Database | Note |
|--------------|----------|------|
| `name` | `name` | Obbligatorio |
| `type` | `type` | Enum doc_type |
| `linkedType` | `linked_type` | Stringa: 'contacts' \| 'members' \| ... |
| `linkedId` | `linked_id` | uuid |
| `access` | `access` | Enum access_level |
| `uploadDate` | `upload_date` | Default today |
| `fileName` | `file_name` | Nome file originale |
| `fileData` | **(base64 → Storage)** | **NON in DB** → upload Supabase Storage |
| `notes` | `notes` | |
| **NUOVO** | `storage_path` | Path in bucket `crm-documents` |
| **NUOVO** | `storage_bucket` | Default `crm-documents` |
| **NUOVO** | `file_size` | Bytes |
| **NUOVO** | `file_type` | MIME type |

### Collegamenti (`links`)
| localStorage | Database | Note |
|--------------|----------|------|
| `fromType` | `from_type` | Stringa valida entità |
| `fromId` | `from_id` | uuid |
| `toType` | `to_type` | Stringa valida entità |
| `toId` | `to_id` | uuid |
| `note` | `note` | Perché sono collegate |

### Utenti (`users`) — **NON MIGRATI DIRETTAMENTE**
| localStorage | Database | Nota |
|--------------|----------|------|
| `id` | `auth.users.id` | Nuovo UUID Supabase |
| `name` | `profiles.full_name` | |
| `email` | `auth.users.email` + `profiles.email` | |
| `role` | `profiles.role` | 'direttore' \| 'segreteria' \| 'collaboratore' |
| `active` | `profiles.active` | Boolean |
| `passwordHash` | **NON MIGRATO** | Hash FNV-1a insicuro → reset password via email |

---

## Gestione Allegati (documents.fileData base64)

### Flusso Upload

```javascript
// Per ogni documento con fileData:
async function migrateDocument(doc, supabase) {
  // 1. Se ha fileData base64
  if (doc.fileData && doc.fileData.startsWith('data:')) {
    // Estrae MIME type e base64
    const matches = doc.fileData.match(/^data:([^;]+);base64,(.+)$/);
    if (matches) {
      const mimeType = matches[1];
      const base64 = matches[2];
      const buffer = Buffer.from(base64, 'base64');
      
      // 2. Controlla dimensione (max 50MB Supabase Free)
      if (buffer.length > 50 * 1024 * 1024) {
        log.warn(`Documento ${doc.id}: file ${buffer.length} bytes > 50MB, skip auto-upload`);
        // Salva solo metadati, file va caricato manualmente su Drive
        return { ...doc, storage_path: null, file_size: buffer.length, file_type: mimeType };
      }
      
      // 3. Upload su Storage
      const fileName = doc.fileName || `doc_${doc.id}.bin`;
      const storagePath = `${doc.linked_type || 'general'}/${doc.id}/${fileName}`;
      
      const { data, error } = await supabase.storage
        .from('crm-documents')
        .upload(storagePath, buffer, {
          contentType: mimeType,
          upsert: false
        });
      
      if (error) throw error;
      
      // 4. Restituisce record con storage_path
      return {
        ...doc,
        file_name: fileName,
        file_size: buffer.length,
        file_type: mimeType,
        storage_path: storagePath,
        storage_bucket: 'crm-documents'
        // fileData NON salvato in DB
      };
    }
  }
  
  // Documento senza file (solo metadati)
  return doc;
}
```

### File > 50MB o corrotti
- **Loggare** nel report migrazione
- **Non bloccare** l'import
- **Segnalare** per caricamento manuale su Google Drive + link in `documents.notes`

---

## Script Migrazione (Node.js + supabase-js)

### Prerequisiti
```bash
npm install @supabase/supabase-js dotenv
```

### Variabili d'ambiente (`.env.migration` - NON in repo)
```env
SUPABASE_URL=https://xlxmbaxgwbcytehsuiut.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...  # SOLO per script migrazione, MAI in frontend
```

### Struttura `migrate.js`

```javascript
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.migration' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const ENTITIES_ORDER = [
  'contacts', 'affiliations', 'members', 'payments',
  'opportunities', 'calls', 'events', 'projects',
  'activities', 'results', 'documents', 'links', 'audit_log'
];

async function migrateEntity(entityName, data) {
  const results = { entity: entityName, total: 0, inserted: 0, updated: 0, errors: [] };
  
  for (const record of data) {
    results.total++;
    try {
      // Trasforma campi per entità
      const transformed = transformRecord(entityName, record);
      
      // Upsert su PK id
      const { error } = await supabase
        .from(entityName)
        .upsert(transformed, { onConflict: 'id', ignoreDuplicates: false });
      
      if (error) throw error;
      results.inserted++; // upsert conta come insert
    } catch (err) {
      results.errors.push({ id: record.id, error: err.message });
    }
  }
  
  return results;
}

// Avvia migrazione
async function main() {
  const exportData = JSON.parse(fs.readFileSync('crm-export.json', 'utf8'));
  const report = [];
  
  for (const entity of ENTITIES_ORDER) {
    if (exportData.entities[entity]?.length > 0) {
      console.log(`Migrando ${entity}...`);
      const result = await migrateEntity(entity, exportData.entities[entity]);
      report.push(result);
      console.log(`  ${result.inserted}/${result.total} OK, ${result.errors.length} errori`);
    }
  }
  
  // Report finale
  fs.writeFileSync('migration-report.json', JSON.stringify(report, null, 2));
  console.log('Migrazione completata. Report: migration-report.json');
}

main().catch(console.error);
```

---

## Validazione Post-Migrazione

### Query Verifica Conteggi

```sql
-- Confronta conteggi per entità
SELECT 'contacts' as entity, count(*) as supabase_count FROM contacts
UNION ALL SELECT 'affiliations', count(*) FROM affiliations
UNION ALL SELECT 'members', count(*) FROM members
UNION ALL SELECT 'payments', count(*) FROM payments
UNION ALL SELECT 'activities', count(*) FROM activities
UNION ALL SELECT 'opportunities', count(*) FROM opportunities
UNION ALL SELECT 'calls', count(*) FROM calls
UNION ALL SELECT 'projects', count(*) FROM projects
UNION ALL SELECT 'events', count(*) FROM events
UNION ALL SELECT 'results', count(*) FROM results
UNION ALL SELECT 'documents', count(*) FROM documents
UNION ALL SELECT 'links', count(*) FROM links
UNION ALL SELECT 'audit_log', count(*) FROM audit_log;
```

### Verifica Referenziale

```sql
-- Affiliazioni: person_id e org_id esistono in contacts
SELECT 'affiliations_person_missing' as check, count(*)
FROM affiliations a LEFT JOIN contacts c ON a.person_id = c.id WHERE c.id IS NULL
UNION ALL
SELECT 'affiliations_org_missing', count(*)
FROM affiliations a LEFT JOIN contacts c ON a.org_id = c.id WHERE c.id IS NULL
UNION ALL
-- Members: contact_id esiste
SELECT 'members_contact_missing', count(*)
FROM members m LEFT JOIN contacts c ON m.contact_id = c.id WHERE c.id IS NULL
UNION ALL
-- Payments: member_id esiste
SELECT 'payments_member_missing', count(*)
FROM payments p LEFT JOIN members m ON p.member_id = m.id WHERE m.id IS NULL
UNION ALL
-- Documents: storage_path valido per file caricati
SELECT 'documents_storage_missing', count(*)
FROM documents WHERE storage_path IS NOT NULL AND file_size > 0;
```

### Test RLS (da eseguire come utenti diversi)

```sql
-- Come Direttore: deve vedere tutto
SET ROLE authenticated;
SET request.jwt.claims = '{"sub":"<direttore-uuid>","app_metadata":{"role":"direttore"}}';
SELECT count(*) FROM payments;  -- > 0

-- Come Segreteria: vede payments
SET request.jwt.claims = '{"sub":"<segreteria-uuid>","app_metadata":{"role":"segreteria"}}';
SELECT count(*) FROM payments;  -- > 0

-- Come Collaboratore: NON vede payments
SET request.jwt.claims = '{"sub":"<collab-uuid>","app_metadata":{"role":"collaboratore"}}';
SELECT count(*) FROM payments;  -- 0 (policy blocca)

-- Collaboratore vede results_public (senza economic_impact)
SELECT economic_impact FROM results;           -- ERRORE permission denied
SELECT * FROM results_public;                  -- OK, senza economic_impact
```

---

## Backup e Ripristino

### Backup Pre-Migrazione (Obbligatorio)

```bash
# 1. Export localStorage completo (da browser console)
# Store.exportAll() → salva crm-backup-$(date +%Y%m%d).json su Drive/USB

# 2. Backup repository Git
git bundle create crm-far-backup-$(date +%Y%m%d).bundle --all

# 3. Backup schema Supabase (vuoto ma configurato)
# Dashboard → Database → Backups → Create backup (manuale)
# O via CLI: supabase db dump --schema public > schema-backup.sql
```

### Ripristino (Rollback)

```bash
# Se migrazione fallisce:
# 1. localStorage intatto → nessun dato perso
# 2. Supabase: truncate tabelle (ordinamento inverso FK)
TRUNCATE links, documents, results, activities, projects, events, 
         calls, opportunities, payments, members, affiliations, contacts 
         RESTART IDENTITY CASCADE;
# 3. Ri-esegui migrazione corretta
```

---

## Checklist Pre-Migrazione (Da Verificare Prima di Autorizzare)

- [ ] Branch `develop` protetto su GitHub
- [ ] Migrazione SQL `001_initial_schema.sql` revisionata e approvata
- [ ] Supabase Auth configurato: signup disabilitato, inviti abilitati
- [ ] Due utenti principali creati (Direttore + Segreteria) con MFA opzionale
- [ ] Storage bucket `crm-documents` creato con policy
- [ ] Custom Access Token Hook configurato per `app_metadata.role`
- [ ] Script migrazione `migrate.js` testato su dati demo (non reali)
- [ ] Netlify Preview `develop` deployato con dati demo
- [ ] Test RLS superati per 3 ruoli
- [ ] Backup localStorage reale salvato su Drive/USB
- [ ] Piano rollback documentato e condiviso con Direttore

---

**Nota**: Questa procedura sarà eseguita **solo dopo autorizzazione esplicita** per la Fase 2B (Applicazione migrazione + Migrazione dati).