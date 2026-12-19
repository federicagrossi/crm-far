/**
 * Script Verifica Backup CRM
 * Confronta export JSON con database Supabase attuale
 * 
 * ESECUZIONE:
 * node verify-backup.js crm-backup-20261219.json
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.migration' });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ Imposta SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY in .env.migration');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

const ENTITIES = [
  'contacts', 'affiliations', 'members', 'payments',
  'activities', 'opportunities', 'calls', 'projects',
  'events', 'results', 'documents', 'links', 'audit_log', 'profiles'
];

async function verify(entity, backupRows) {
  const { count, error } = await supabase
    .from(entity)
    .select('*', { count: 'exact', head: true });
  
  if (error) {
    return { entity, status: '❌ ERROR', backup: backupRows?.length || 0, db: 0, error: error.message };
  }
  
  const backupCount = backupRows?.length || 0;
  const diff = Math.abs(count - backupCount);
  const pct = count > 0 ? ((diff / count) * 100).toFixed(1) : 0;
  
  let status = '✅ OK';
  if (diff > 0 && pct >= 5) status = '❌ DIVERGENZA';
  else if (diff > 0) status = '⚠️  DIFFERENZA';
  
  return { entity, status, backup: backupCount, db: count, diff, pct: `${pct}%` };
}

async function main() {
  const inputFile = process.argv[2];
  
  if (!inputFile || !fs.existsSync(inputFile)) {
    console.error('❌ Uso: node verify-backup.js <file-backup.json>');
    process.exit(1);
  }
  
  console.log(`📖 Lettura backup: ${inputFile}`);
  const backup = JSON.parse(fs.readFileSync(inputFile, 'utf8'));
  
  if (!backup.entities) {
    console.error('❌ Formato non valido: manca "entities"');
    process.exit(1);
  }
  
  console.log(`🔍 Verifica su ${ENTITIES.length} entità...\n`);
  
  const results = [];
  for (const entity of ENTITIES) {
    const result = await verify(entity, backup.entities[entity]);
    results.push(result);
    console.log(`${result.status} ${entity.padEnd(15)} backup=${String(result.backup).padStart(5)} db=${String(result.db).padStart(5)} diff=${String(result.diff).padStart(5)} (${result.pct})${result.error ? ' - ' + result.error : ''}`);
  }
  
  // Riepilogo
  const ok = results.filter(r => r.status === '✅ OK').length;
  const warn = results.filter(r => r.status === '⚠️  DIFFERENZA').length;
  const error = results.filter(r => r.status === '❌ DIVERGENZA' || r.status === '❌ ERROR').length;
  
  console.log(`\n📊 RIEPILOGO: ${ok} OK, ${warn} differenze minori, ${error} errori/divergenze`);
  
  if (error > 0) process.exit(1);
}

main().catch(console.error);