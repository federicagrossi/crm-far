/**
 * Script Migrazione CRM Fondazione Ampioraggio
 * localStorage JSON export → Supabase
 * 
 * ESECUZIONE:
 * 1. Crea file .env.migration con SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY
 * 2. node migrate.js crm-export.json
 * 
 * REQUISITI: Node.js 18+, @supabase/supabase-js, dotenv
 * COSTO: ZERO (usa solo service_role key locale, nessun deploy)
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import dotenv from 'dotenv';

// Carica variabili d'ambiente (solo locale, mai in repo)
dotenv.config({ path: '.env.migration' });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ Errore: Imposta SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY in .env.migration');
  process.exit(1);
}

// Client con service_role (bypassa RLS per migrazione)
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

// Ordine topologico per rispetto FK
const ENTITIES_ORDER = [
  'contacts', 'affiliations', 'members', 'payments',
  'opportunities', 'calls', 'events', 'projects',
  'activities', 'results', 'documents', 'links', 'audit_log'
];

// Campi timestamp da convertire
const DATE_FIELDS = new Set([
  'created_at', 'updated_at', 'last_login_at',
  'start_date', 'end_date', 'join_date', 'due_date', 'paid_date',
  'proposal_date', 'date_start', 'date_end', 'next_step_date',
  'period_start', 'period_end', 'upload_date',
  'date', 'startDate', 'endDate', 'joinDate', 'dueDate', 'paidDate',
  'proposalDate', 'dateStart', 'dateEnd', 'nextStepDate',
  'periodStart', 'periodEnd', 'uploadDate',
  'createdAt', 'updatedAt', 'lastLoginAt'
]);

// Campi booleani
const BOOLEAN_FIELDS = new Set([
  'can_finance', 'can_edit', 'can_admin', 'active',
  'canFinance', 'canEdit', 'canAdmin'
]);

// Campi numerici
const NUMBER_FIELDS = new Set([
  'year', 'amount_due', 'amount_paid', 'amount',
  'progress', 'economic_impact', 'file_size',
  'amountDue', 'amountPaid', 'economicImpact', 'fileSize'
]);

// Mapping campi camelCase → snake_case per DB
const FIELD_MAP = {
  // Comuni
  createdBy: 'created_by',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  lastLoginAt: 'last_login_at',
  fullName: 'full_name',
  memberId: 'member_id',
  contactId: 'contact_id',
  personId: 'person_id',
  orgId: 'org_id',
  startDate: 'start_date',
  endDate: 'end_date',
  joinDate: 'join_date',
  dueDate: 'due_date',
  paidDate: 'paid_date',
  amountDue: 'amount_due',
  amountPaid: 'amount_paid',
  memberType: 'member_type',
  internalRole: 'internal_role',
  participatingMembers: 'participating_members',
  contributingMembers: 'contributing_members',
  proposedByMemberId: 'proposed_by_member_id',
  contributionType: 'contribution_type',
  opportunityId: 'opportunity_id',
  callId: 'call_id',
  projectId: 'project_id',
  eventId: 'event_id',
  nextStep: 'next_step',
  proposalDate: 'proposal_date',
  people: 'people',
  orgs: 'orgs',
  members: 'members',
  subjects: 'subjects',
  activitiesText: 'activities_text',
  responsibilities: 'responsibilities',
  progress: 'progress',
  resultsSummary: 'results_summary',
  referent: 'referent',
  edition: 'edition',
  dateStart: 'date_start',
  dateEnd: 'date_end',
  place: 'place',
  participants: 'participants',
  partners: 'partners',
  caseGivers: 'case_givers',
  facilitators: 'facilitators',
  tablesText: 'tables_text',
  relationshipsText: 'relationships_text',
  proposalsText: 'proposals_text',
  outcomesText: 'outcomes_text',
  attribution: 'attribution',
  category: 'category',
  periodStart: 'period_start',
  periodEnd: 'period_end',
  beneficiariesText: 'beneficiaries_text',
  collaborationsText: 'collaborations_text',
  newRelationshipsText: 'new_relationships_text',
  opportunitiesText: 'opportunities_text',
  projectsText: 'projects_text',
  economicImpact: 'economic_impact',
  evidence: 'evidence',
  linkedType: 'linked_type',
  linkedId: 'linked_id',
  uploadDate: 'upload_date',
  fileName: 'file_name',
  fileSize: 'file_size',
  fileType: 'file_type',
  storagePath: 'storage_path',
  storageBucket: 'storage_bucket',
  fromType: 'from_type',
  fromId: 'from_id',
  toType: 'to_type',
  toId: 'to_id',
  canFinance: 'can_finance',
  canEdit: 'can_edit',
  canAdmin: 'can_admin',
  canSee: 'can_see',
  visibleFields: 'visible_fields',
  userRole: 'user_role',
  memberStatus: 'member_status',
  memberContributionType: 'member_contribution_type',
  contactKind: 'contact_kind',
  certaintyLevel: 'certainty_level',
  quoteType: 'quote_type',
  activityType: 'activity_type',
  opportunityStatus: 'opportunity_status',
  priorityLevel: 'priority_level',
  callStatus: 'call_status',
  projectKind: 'project_kind',
  projectStatus: 'project_status',
  eventType: 'event_type',
  resultAttribution: 'result_attribution',
  resultCategory: 'result_category',
  docType: 'doc_type',
  accessLevel: 'access_level',
  tagsText: 'tags_text',
  fileData: 'file_data'
};

function toSnakeCase(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(toSnakeCase);
  
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    const snakeKey = FIELD_MAP[key] || key.replace(/([A-Z])/g, '_$1').toLowerCase();
    result[snakeKey] = toSnakeCase(value);
  }
  return result;
}

function convertTypes(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(convertTypes);
  
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === null || value === undefined) {
      result[key] = null;
    } else if (DATE_FIELDS.has(key)) {
      // Converte date string → ISO timestamp
      const d = new Date(value);
      result[key] = isNaN(d.getTime()) ? null : d.toISOString();
    } else if (BOOLEAN_FIELDS.has(key)) {
      result[key] = value === true || value === 'true' || value === 1 || value === '1';
    } else if (NUMBER_FIELDS.has(key)) {
      const n = Number(value);
      result[key] = isNaN(n) ? null : n;
    } else if (typeof value === 'object') {
      result[key] = convertTypes(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function transformRecord(entityName, record) {
  // Mappa campi e converte tipi
  const snake = toSnakeCase(record);
  const converted = convertTypes(snake);
  
  // Rimuovi passwordHash se presente (non migrabile)
  delete converted.password_hash;
  
  // Per profiles: mappa name → full_name
  if (entityName === 'profiles' || entityName === 'users') {
    if (converted.name && !converted.full_name) {
      converted.full_name = converted.name;
    }
    delete converted.name;
  }
  
  // Assicura UUID valido per id
  if (converted.id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(converted.id)) {
    console.warn(`  ⚠️ ID non-UUID per ${entityName}: ${converted.id} → generato nuovo`);
    delete converted.id;
  }
  
  // Per audit_log: rinomina ts → timestamp
  if (entityName === 'audit_log' && converted.ts && !converted.timestamp) {
    converted.timestamp = converted.ts;
    delete converted.ts;
  }
  
  return converted;
}

async function migrateEntity(entityName, data) {
  const results = { entity: entityName, total: 0, inserted: 0, updated: 0, errors: [] };
  
  if (!data || data.length === 0) {
    console.log(`  ⏭️  ${entityName}: nessun dato`);
    return results;
  }
  
  console.log(`  📥 Migrando ${entityName} (${data.length} record)...`);
  
  for (const record of data) {
    results.total++;
    try {
      const transformed = transformRecord(entityName, record);
      
      // Upsert su PK id
      const { error, count } = await supabase
        .from(entityName)
        .upsert(transformed, { 
          onConflict: 'id', 
          ignoreDuplicates: false,
          count: 'exact'
        });
      
      if (error) throw error;
      if (count === 1) results.inserted++; else results.updated++;
      
    } catch (err) {
      results.errors.push({ id: record.id, error: err.message });
    }
  }
  
  console.log(`    ✅ ${results.inserted} inseriti, 🔄 ${results.updated} aggiornati, ❌ ${results.errors.length} errori`);
  return results;
}

async function main() {
  const inputFile = process.argv[2] || 'crm-export.json';
  
  if (!fs.existsSync(inputFile)) {
    console.error(`❌ File non trovato: ${inputFile}`);
    console.error('Uso: node migrate.js <file-export.json>');
    process.exit(1);
  }
  
  console.log(`📖 Lettura export: ${inputFile}`);
  const exportData = JSON.parse(fs.readFileSync(inputFile, 'utf8'));
  
  if (!exportData.entities) {
    console.error('❌ Formato export non valido: manca "entities"');
    process.exit(1);
  }
  
  console.log('🚀 Avvio migrazione...\n');
  
  const report = [];
  let totalRecords = 0, totalInserted = 0, totalUpdated = 0, totalErrors = 0;
  
  for (const entity of ENTITIES_ORDER) {
    const data = exportData.entities[entity];
    if (data && data.length > 0) {
      const result = await migrateEntity(entity, data);
      report.push(result);
      totalRecords += result.total;
      totalInserted += result.inserted;
      totalUpdated += result.updated;
      totalErrors += result.errors.length;
    } else {
      console.log(`  ⏭️  ${entity}: vuoto`);
    }
  }
  
  // Report finale
  const summary = {
    timestamp: new Date().toISOString(),
    inputFile,
    entities: report,
    totals: { records: totalRecords, inserted: totalInserted, updated: totalUpdated, errors: totalErrors }
  };
  
  const reportFile = `migration-report-${new Date().toISOString().split('T')[0]}.json`;
  fs.writeFileSync(reportFile, JSON.stringify(summary, null, 2));
  
  console.log('\n📊 ===== REPORT FINALE =====');
  console.log(`Totale record:     ${totalRecords}`);
  console.log(`Inseriti:          ${totalInserted}`);
  console.log(`Aggiornati:        ${totalUpdated}`);
  console.log(`Errori:            ${totalErrors}`);
  console.log(`\n📄 Report salvato: ${reportFile}`);
  
  if (totalErrors > 0) {
    console.log('\n❌ ERRORI:');
    report.filter(r => r.errors.length > 0).forEach(r => {
      console.log(`  ${r.entity}:`);
      r.errors.forEach(e => console.log(`    - ${e.id}: ${e.error}`));
    });
    process.exit(1);
  } else {
    console.log('\n✅ Migrazione completata senza errori!');
  }
}

main().catch(err => {
  console.error('❌ Errore fatale:', err);
  process.exit(1);
});