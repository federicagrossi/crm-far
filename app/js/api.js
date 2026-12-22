/**
 * API Wrapper Supabase per CRM Fondazione Ampioraggio
 * Sostituisce store.js mantenendo la stessa interfaccia SINCRONA per ui.js e main.js
 * Le operazioni di lettura sono sincrone (cache locale), scritture sono asincrone con cache immediata
 * 
 * Versione: 2.0 - Fase 2B (compatibilità sincrona completa)
 * Data: 19 dicembre 2026
 */

(function () {
  "use strict";

  // ============================================================
  // CONFIGURAZIONE
  // ============================================================
  const SUPABASE_URL = 'https://xlxmbaxgwbcytehsuiut.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_gWqSzf91jOX160X_sNDqow_dhFO5kj9';

  const ENTITIES = [
    'contacts', 'affiliations', 'members', 'payments',
    'activities', 'opportunities', 'calls', 'projects',
    'events', 'results', 'documents', 'links', 'users', 'audit_log'
  ];

  // Tabella a cui corrisponde ogni entità dell'interfaccia ('users' è solo un'etichetta:
  // nel database gli utenti vivono nella tabella profiles)
  const DB_ENTITY = { users: 'profiles' };
  function dbEntity(entity) { return DB_ENTITY[entity] || entity; }

  // ============================================================
  // STATO INTERNO
  // ============================================================
  let supabase = null;
  let currentUser = null;
  let currentProfile = null;
  let sharedLabels = {};
  let customFieldDefinitions = [];
  let customFieldValues = new Map();
  let passwordRecoveryMode = false;
  let authStateCallbacks = [];
  let isInitialized = false;
  let initPromise = null;
  let preloadPromise = null;

  // Cache locale per letture SINCRONE (compatibilità store.js)
  const localCache = new Map(); // entity -> array of records
  const entityIndexes = new Map(); // entity -> Map<id, record>
  const CACHE_TTL = 5 * 60 * 1000; // 5 minuti per query server
  const lastFetch = new Map(); // entity -> timestamp
let lastSaveError = null;

  // ============================================================
  // UTILITY
  // ============================================================
  function uuid() {
    // PostgreSQL usa UUID: genera sempre un UUID RFC 4122 valido.
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    const bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }

  function now() {
    return new Date().toISOString();
  }

  // Conversione snake_case <-> camelCase per compatibilità database/JS
  const SNAKE_TO_CAMEL = {
    // Campi comuni
    'created_by': 'createdBy',
    'activity_date': 'date',
    'activity_date': 'date',
    'created_at': 'createdAt',
    'updated_at': 'updatedAt',
    'last_login_at': 'lastLoginAt',
    'full_name': 'fullName',
    'member_id': 'memberId',
    'contact_id': 'contactId',
    'person_id': 'personId',
    'org_id': 'orgId',
    'start_date': 'startDate',
    'end_date': 'endDate',
    'join_date': 'joinDate',
    'due_date': 'dueDate',
    'paid_date': 'paidDate',
    'amount_due': 'amountDue',
    'amount_paid': 'amountPaid',
    'payment_status': 'paymentStatus',
    'receipt': 'receipt',
    'member_type': 'memberType',
    'internal_role': 'internalRole',
    'participating_members': 'participatingMembers',
    'contributing_members': 'contributingMembers',
    'proposed_by_member_id': 'proposedByMemberId',
    'contribution_type': 'contributionType',
    'opportunity_id': 'opportunityId',
    'call_id': 'callId',
    'project_id': 'projectId',
    'event_id': 'eventId',
    'next_step': 'nextStep',
    'proposal_date': 'proposalDate',
    'proponent': 'proponent',
    'origin': 'origin',
    'people': 'people',
    'orgs': 'orgs',
    'members': 'members',
    'subjects': 'subjects',
    'activities_text': 'activitiesText',
    'responsibilities': 'responsibilities',
    'progress': 'progress',
    'start_date': 'startDate',
    'end_date': 'endDate',
    'results_summary': 'resultsSummary',
    'referent': 'referent',
    'edition': 'edition',
    'date_start': 'dateStart',
    'date_end': 'dateEnd',
    'place': 'place',
    'participants': 'participants',
    'partners': 'partners',
    'case_givers': 'caseGivers',
    'facilitators': 'facilitators',
    'tables_text': 'tablesText',
    'relationships_text': 'relationshipsText',
    'proposals_text': 'proposalsText',
    'outcomes_text': 'outcomesText',
    'attribution': 'attribution',
    'category': 'category',
    'period_start': 'periodStart',
    'period_end': 'periodEnd',
    'beneficiaries_text': 'beneficiariesText',
    'collaborations_text': 'collaborationsText',
    'new_relationships_text': 'newRelationshipsText',
    'opportunities_text': 'opportunitiesText',
    'projects_text': 'projectsText',
    'economic_impact': 'economicImpact',
    'evidence': 'evidence',
    'linked_type': 'linkedType',
    'linked_id': 'linkedId',
    'upload_date': 'uploadDate',
    'file_name': 'fileName',
    'file_size': 'fileSize',
    'file_type': 'fileType',
    'storage_path': 'storagePath',
    'storage_bucket': 'storageBucket',
    'from_type': 'fromType',
    'from_id': 'fromId',
    'to_type': 'toType',
    'to_id': 'toId',
    'can_finance': 'canFinance',
    'can_edit': 'canEdit',
    'can_admin': 'canAdmin',
    'can_see': 'canSee',
    'visible_fields': 'visibleFields',
    'user_role': 'userRole',
    'member_status': 'memberStatus',
    'member_contribution_type': 'memberContributionType',
    'contact_kind': 'contactKind',
    'certainty_level': 'certaintyLevel',
    'quote_type': 'quoteType',
    'activity_type': 'activityType',
    'opportunity_status': 'opportunityStatus',
    'priority_level': 'priorityLevel',
    'call_status': 'callStatus',
    'project_kind': 'projectKind',
    'project_status': 'projectStatus',
    'event_type': 'eventType',
    'result_attribution': 'resultAttribution',
    'result_category': 'resultCategory',
    'doc_type': 'docType',
    'access_level': 'accessLevel',
    'tags_text': 'tagsText',
    'file_data': 'fileData',
    'entity_type': 'entityType',
    'field_key': 'fieldKey',
    'field_type': 'fieldType',
    'full_width': 'fullWidth',
    'sort_order': 'sortOrder',
    'is_custom': 'isCustom',
    'record_id': 'recordId'
  };

  const CAMEL_TO_SNAKE = Object.fromEntries(
    Object.entries(SNAKE_TO_CAMEL).map(([k, v]) => [v, k])
  );

  function toCamelCase(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(toCamelCase);
    const result = {};
    for (const [key, value] of Object.entries(obj)) {
      const camelKey = SNAKE_TO_CAMEL[key] || key;
      result[camelKey] = toCamelCase(value);
    }
    return result;
  }

  function toSnakeCase(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(toSnakeCase);
    const result = {};
    for (const [key, value] of Object.entries(obj)) {
      const snakeKey = CAMEL_TO_SNAKE[key] || key;
      result[snakeKey] = toSnakeCase(value);
    }
    return result;
  }

  // Normalizza i valori dei moduli prima di inviarli a PostgreSQL.
  // I campi vuoti UUID/data diventano NULL; gli enum NOT NULL vuoti
  // vengono omessi per consentire al database di applicare il proprio DEFAULT.
  const UUID_FIELDS = new Set([
    'personId','orgId','contactId','memberId','eventId','opportunityId',
    'projectId','callId','proposedByMemberId','linkedId','fromId','toId'
  ]);
  const DATE_FIELDS = new Set([
    'startDate','endDate','joinDate','dueDate','paidDate','date','proposalDate',
    'nextStepDate','dateStart','dateEnd','periodStart','periodEnd','uploadDate'
  ]);
  const DEFAULTED_ENUM_FIELDS = {
    contacts: ['kind','certainty'],
    affiliations: ['certainty'],
    members: ['memberType','status','certainty'],
    payments: ['type','certainty'],
    activities: ['type'],
    opportunities: ['status','priority','certainty'],
    calls: ['status'],
    projects: ['kind','status'],
    events: ['type'],
    results: ['attribution','category'],
    documents: ['type','access']
  };

  function normalizeRecord(entity, record) {
    const source = Object.assign({}, record || {});
    const result = toSnakeCase(source);
    for (const key of UUID_FIELDS) {
      if (result[key] === '') result[key] = null;
    }
    for (const key of DATE_FIELDS) {
      if (result[key] === '') result[key] = null;
    }
    // Per i documenti, una data di caricamento vuota usa il DEFAULT CURRENT_DATE.
    if (entity === 'documents' && result.upload_date === null) delete result.upload_date;
    for (const field of (DEFAULTED_ENUM_FIELDS[entity] || [])) {
      const column = CAMEL_TO_SNAKE[field] || field;
      if (result[column] === '' || result[column] === null) delete result[column];
    }
    // Il contenuto binario non va mai salvato nella tabella: i file risiedono in Storage.
    delete result.file_data;
    return result;
  }

  // ============================================================
  // INIZIALIZZAZIONE SUPABASE + PRELOAD DATI
  // ============================================================
  async function init() {
    if (isInitialized) return Promise.resolve();
    if (initPromise) return initPromise;

    initPromise = (async () => {
      try {
        // Carica supabase-js dinamicamente
        if (typeof window.supabase === 'undefined') {
          await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
        }
        
        supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: {
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: true
          },
          db: { schema: 'public' }
        });

        // Listener auth: non svuotare la cache ai normali rinnovi del token.
        // Supabase emette TOKEN_REFRESHED periodicamente; cancellare la cache a ogni evento
        // lasciava le schermate vuote perché il preload iniziale non veniva ripetuto.
        // Il callback Auth di Supabase non deve eseguire/attendere altre chiamate
        // Supabase: farlo può bloccare il lock interno di Auth durante INITIAL_SESSION
        // e lasciare l'app ferma alla schermata iniziale. Le operazioni asincrone
        // vengono quindi differite fuori dal callback.
        supabase.auth.onAuthStateChange((event, session) => {
          if (event === 'PASSWORD_RECOVERY') passwordRecoveryMode = true;
          const previousUserId = currentUser?.id ?? null;
          currentUser = session?.user ?? null;
          const currentUserId = currentUser?.id ?? null;
          if (previousUserId !== currentUserId) {
            currentProfile = null;
            clearCache();
            preloadPromise = null;
          }
          setTimeout(async () => {
            try {
              if (currentUser && currentUser.id === currentUserId) {
                const { data: profile, error } = await supabase
                  .from('profiles')
                  .select('*')
                  .eq('id', currentUserId)
                  .single();
                if (error) console.warn('[API] Profilo non caricato dopo evento Auth:', error.message);
                currentProfile = profile || null;
                await loadSharedLabels();
                if (isInitialized && previousUserId !== currentUserId) {
                  await preloadAllEntities();
                }
              } else if (!currentUser) {
                currentProfile = null;
                sharedLabels = {};
              }
            } catch (err) {
              console.warn('[API] Aggiornamento stato Auth non riuscito:', err.message);
            }
            authStateCallbacks.forEach(cb => cb(event, session));
          }, 0);
        });

        // Recupera sessione esistente
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          currentUser = session.user;
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', currentUser.id)
            .single();
          currentProfile = profile;
        }

        isInitialized = true;
        await loadSharedLabels();
        console.log('[API] Supabase inizializzato', currentUser ? `come ${currentUser.email}` : 'nessuna sessione');

        // PRELOAD: carica tutte le entità in cache per letture sincrone
        await preloadAllEntities();

      } catch (err) {
        console.error('[API] Errore inizializzazione:', err);
        throw err;
      }
    })();

    return initPromise;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  async function loadSharedLabels() {
    if (!supabase || !currentUser) { sharedLabels = {}; return; }
    const { data, error } = await supabase.from('ui_preferences').select('labels').eq('id', 'global').maybeSingle();
    if (error) { console.warn('[API] Nomenclature condivise non caricate:', error.message); return; }
    sharedLabels = data && data.labels && typeof data.labels === 'object' ? data.labels : {};
  }

  // Carica tutte le entità in cache locale (chiamato dopo init)
  async function loadCustomFieldConfig() {
    if (!supabase || !currentUser) { customFieldDefinitions = []; customFieldValues = new Map(); return; }
    const [defs, vals] = await Promise.all([
      supabase.from('custom_field_definitions').select('*').order('sort_order').order('created_at'),
      supabase.from('custom_field_values').select('*').limit(20000)
    ]);
    if (defs.error) throw defs.error;
    if (vals.error) throw vals.error;
    customFieldDefinitions = (defs.data || []).map(toCamelCase);
    customFieldValues = new Map();
    (vals.data || []).forEach(row => {
      const r = toCamelCase(row);
      const key = r.entityType + ':' + r.recordId;
      if (!customFieldValues.has(key)) customFieldValues.set(key, {});
      customFieldValues.get(key)[r.fieldKey] = r.value;
    });
  }

  async function saveCustomFieldValues(entity, recordId, values) {
    const entries = Object.entries(values || {});
    if (!entries.length) return;
    const payload = entries.map(([fieldKey, value]) => ({ entity_type: entity, record_id: recordId, field_key: fieldKey, value: value === undefined ? null : value, updated_at: now() }));
    const { error } = await supabase.from('custom_field_values').upsert(payload, { onConflict: 'entity_type,record_id,field_key' });
    if (error) throw error;
    const cacheKey = entity + ':' + recordId;
    customFieldValues.set(cacheKey, Object.assign({}, customFieldValues.get(cacheKey) || {}, values || {}));
  }

  async function saveCustomFieldDefinition(definition) {
    if (!canAdmin()) throw new Error('Solo l’amministrazione può gestire i campi.');
    const payload = {
      entity_type: definition.entityType, field_key: definition.fieldKey, label: definition.label,
      field_type: definition.fieldType, options: definition.options || [], required: !!definition.required,
      full_width: !!definition.fullWidth, sort_order: Number(definition.sortOrder) || 0,
      is_custom: !!definition.isCustom, archived: !!definition.archived, updated_at: now()
    };
    const { data, error } = await supabase.from('custom_field_definitions')
      .upsert(payload, { onConflict: 'entity_type,field_key' }).select().single();
    if (error) throw error;
    const saved = toCamelCase(data);
    const idx = customFieldDefinitions.findIndex(x => x.entityType === saved.entityType && x.fieldKey === saved.fieldKey);
    if (idx >= 0) customFieldDefinitions[idx] = saved; else customFieldDefinitions.push(saved);
    return saved;
  }

  async function removeCustomFieldDefinition(entityType, fieldKey) {
    if (!canAdmin()) throw new Error('Solo l’amministrazione può gestire i campi.');
    let def = customFieldDefinitions.find(x => x.entityType === entityType && x.fieldKey === fieldKey);
    if (!def) {
      const base = (window.SCHEMA?.[entityType]?.fields || []).find(x => x.key === fieldKey);
      if (!base) throw new Error('Campo non trovato.');
      def = { entityType, fieldKey, label: base.label, fieldType: base.type, options: [], required: !!base.required, fullWidth: !!base.full, sortOrder: 0, isCustom: false, archived: false };
    }
    if (def.isCustom) {
      const { error: valuesError } = await supabase.from('custom_field_values').delete().eq('entity_type', entityType).eq('field_key', fieldKey);
      if (valuesError) throw valuesError;
      const { error } = await supabase.from('custom_field_definitions').delete().eq('entity_type', entityType).eq('field_key', fieldKey);
      if (error) throw error;
      customFieldDefinitions = customFieldDefinitions.filter(x => !(x.entityType === entityType && x.fieldKey === fieldKey));
      for (const [cacheKey, values] of customFieldValues.entries()) if (cacheKey.startsWith(entityType + ':')) { delete values[fieldKey]; if (!Object.keys(values).length) customFieldValues.delete(cacheKey); }
      (localCache.get(entityType) || []).forEach(record => { if (record.customFields) delete record.customFields[fieldKey]; delete record[fieldKey]; });
    } else {
      await saveCustomFieldDefinition(Object.assign({}, def, { archived: true }));
    }
    return true;
  }

  async function countCustomFieldValues(entityType, fieldKey) {
    const { count, error } = await supabase.from('custom_field_values').select('*', { count: 'exact', head: true }).eq('entity_type', entityType).eq('field_key', fieldKey);
    if (error) throw error;
    return count || 0;
  }

  async function preloadAllEntities() {
    if (preloadPromise) return preloadPromise;
    preloadPromise = (async () => {
      try {
        console.log('[API] Preload dati in cache locale...');
        await loadCustomFieldConfig();
        for (const entity of ENTITIES) await refreshEntityCache(entity);
        console.log('[API] Preload completato. Cache:', Array.from(localCache.keys()));
      } catch (err) {
        console.warn('[API] Preload parziale:', err.message);
      }
    })();
    return preloadPromise;
  }

  // Aggiorna cache di una singola entità dal server
  async function refreshEntityCache(entity, options = {}) {
    if (!supabase) return;
    
    try {
      // Gli utenti dell'interfaccia vivono nella tabella profiles del database
      let query = supabase.from(dbEntity(entity)).select('*');
      
      // Per tabelle grandi, limita; per profili carica tutto
      if (!options.noLimit && dbEntity(entity) !== 'profiles' && dbEntity(entity) !== 'audit_log') {
        query = query.limit(5000);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      
      // Converte snake_case (DB) -> camelCase (JS)
      const records = (data || []).map(row => {
        const record = toCamelCase(row);
        const values = customFieldValues.get(entity + ':' + record.id);
        if (values) { record.customFields = Object.assign({}, values); Object.assign(record, values); }
        return record;
      });
      // Reticolo di identità: gli utenti restano nella tabella profiles ma
      // l'interfaccia li chiama 'users' (con i campi vuoti di passwordHash)
      if (entity === 'users') {
        localCache.set('users', records.map(function (p) {
          return Object.assign({}, p, { name: p.fullName || p.name || p.email, passwordHash: '' });
        }));
      } else {
        localCache.set(entity, records);
      }
      
      // Costruisci indice per find() veloce
      const index = new Map();
      records.forEach(r => index.set(r.id, r));
      entityIndexes.set(entity, index);
      
      lastFetch.set(entity, Date.now());
    } catch (err) {
      console.warn(`[API] Cache refresh ${entity}:`, err.message);
      if (!localCache.has(entity)) {
        localCache.set(entity, []);
        entityIndexes.set(entity, new Map());
      }
    }
  }

  // ============================================================
  // AUTENTICAZIONE (async)
  // ============================================================
  async function login(email, password) {
    await init();
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
    if (error) throw new Error('Email o password non corretti.');
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();
    if (profileError || !profile || profile.active === false) {
      await supabase.auth.signOut();
      currentUser = null;
      currentProfile = null;
      clearCache();
      throw new Error('Account non attivo o profilo non configurato. Contatta l’amministrazione.');
    }
    currentUser = data.user;
    currentProfile = profile;
    // The initial anonymous preload must never be reused after authentication.
    preloadPromise = null;
    clearCache();
    await preloadAllEntities();
    return data.user;
  }

  async function logout() {
    await init();
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    currentUser = null;
    currentProfile = null;
    clearCache();
  }

  async function resetPassword(email) {
    await init();
    const { error } = await supabase.auth.resetPasswordForEmail(String(email || '').trim().toLowerCase(), {
      redirectTo: window.location.origin + '/'
    });
    if (error) throw new Error(error.message);
  }

  async function updatePassword(newPassword) {
    await init();
    if (!passwordRecoveryMode) throw new Error('Il collegamento di recupero non è attivo. Richiedi una nuova email.');
    if (String(newPassword || '').length < 8) throw new Error('La password deve contenere almeno 8 caratteri.');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    passwordRecoveryMode = false;
    await supabase.auth.signOut();
    currentUser = null;
    currentProfile = null;
    clearCache();
  }

  function isPasswordRecovery() { return passwordRecoveryMode; }

  // SINCRONE per compatibilità
  function getCurrentUser() { return currentUser; }
  function getCurrentProfile() { return currentProfile; }
  function isAuthenticated() { return !!currentUser; }

  function onAuthStateChange(callback) {
    authStateCallbacks.push(callback);
    if (currentUser) callback('INITIAL_SESSION', { user: currentUser });
    return () => { authStateCallbacks = authStateCallbacks.filter(cb => cb !== callback); };
  }

  // ============================================================
  // RUOLI E PERMESSI (SINCRONI - da profilo + JWT)
  // ============================================================
  function getRole() {
    if (currentUser?.app_metadata?.role) return currentUser.app_metadata.role;
    if (currentProfile?.role) return currentProfile.role;
    return 'collaboratore';
  }

  function canFinance() {
    if (currentUser?.app_metadata?.can_finance !== undefined) return currentUser.app_metadata.can_finance;
    if (currentProfile?.can_finance !== undefined) return currentProfile.can_finance;
    const role = getRole();
    return role === 'direttore' || role === 'segreteria';
  }

  function canEdit() {
    if (currentUser?.app_metadata?.can_edit !== undefined) return currentUser.app_metadata.can_edit;
    if (currentProfile?.can_edit !== undefined) return currentProfile.can_edit;
    return getRole() !== 'collaboratore';
  }

  function canAdmin() {
    if (currentUser?.app_metadata?.can_admin !== undefined) return currentUser.app_metadata.can_admin;
    if (currentProfile?.can_admin !== undefined) return currentProfile.can_admin;
    return getRole() === 'direttore';
  }

  function canSee() {
    if (currentProfile?.can_see) return currentProfile.can_see;
    return [];
  }

  function getVisibleFields() {
    if (currentProfile?.visible_fields) return currentProfile.visible_fields;
    return {};
  }

  // ============================================================
  // CACHE HELPERS (SINCRONI)
  // ============================================================
  function getEntityCache(entity) {
    if (!localCache.has(entity)) {
      localCache.set(entity, []);
      entityIndexes.set(entity, new Map());
    }
    return localCache.get(entity);
  }

  function getEntityIndex(entity) {
    if (!entityIndexes.has(entity)) {
      entityIndexes.set(entity, new Map());
    }
    return entityIndexes.get(entity);
  }

  function clearCache(entity = null) {
    if (entity) {
      localCache.delete(entity);
      entityIndexes.delete(entity);
      lastFetch.delete(entity);
    } else {
      localCache.clear();
      entityIndexes.clear();
      lastFetch.clear();
      preloadPromise = null;
    }
  }

  function invalidateCache(entity) {
    clearCache(entity);
    // Trigger background refresh
    if (isInitialized) refreshEntityCache(entity);
  }

  // ============================================================
  // OPERAZIONI DI LETTURA - SINCRONE (compatibilità store.js)
  // ============================================================
  function list(entity, options = {}) {
    const records = getEntityCache(entity);
    let result = [...records];

    // Filtri (solo semplici eq per compatibilità)
    if (options.filter) {
      Object.entries(options.filter).forEach(([col, val]) => {
        // Converte chiave filtro in camelCase per cache
        const camelCol = SNAKE_TO_CAMEL[col] || col;
        result = result.filter(r => {
          const rv = r[camelCol];
          if (Array.isArray(val)) return val.includes(rv);
          if (val && typeof val === 'object' && val.op) {
            switch (val.op) {
              case 'gte': return rv >= val.value;
              case 'lte': return rv <= val.value;
              case 'gt': return rv > val.value;
              case 'lt': return rv < val.value;
              case 'in': return val.value.includes(rv);
              case 'cs': return Array.isArray(rv) && rv.includes(val.value);
              default: return rv === val.value;
            }
          }
          return rv === val;
        });
      });
    }

    // Ordinamento
    if (options.order) {
      const { column, ascending = true } = options.order;
      const camelColumn = SNAKE_TO_CAMEL[column] || column;
      result.sort((a, b) => {
        const av = a[camelColumn], bv = b[camelColumn];
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        return ascending ? (av > bv ? 1 : -1) : (av < bv ? 1 : -1);
      });
    } else if (entity === 'activities' || entity === 'events') {
      result.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    }

    // Paginazione
    if (options.limit) {
      const start = options.offset || 0;
      result = result.slice(start, start + options.limit);
    }

    return result;
  }

  function find(entity, id) {
    const index = getEntityIndex(entity);
    return index.get(id) || null;
  }

  function count(entity, filter = {}) {
    return list(entity, { filter, limit: 10000 }).length;
  }

  // Ricerca full-text (sincrona su cache)
  function search(entity, term, options = {}) {
    if (!term || term.trim().length < 2) return [];
    
    const searchTerm = term.trim().toLowerCase();
    const records = getEntityCache(entity);
    
    const searchFields = {
      contacts: ['name', 'email', 'role', 'tags_text', 'description'],
      members: ['internal_role', 'participation'],
      activities: ['title', 'description', 'next_step'],
      opportunities: ['title', 'description', 'proponent', 'origin'],
      calls: ['title', 'promoter', 'description'],
      projects: ['title', 'description', 'objectives', 'referent'],
      events: ['title', 'place', 'description'],
      results: ['title', 'description', 'beneficiaries_text'],
      documents: ['name', 'notes'],
      payments: ['receipt', 'notes']
    };
    
    const fields = searchFields[entity] || ['name', 'title', 'description'];
    
    return records.filter(r => 
      fields.some(f => {
        const v = r[f];
        return v && String(v).toLowerCase().includes(searchTerm);
      })
    ).slice(0, options.limit || 50);
  }

  // ============================================================
  // OPERAZIONI DI SCRITTURA - ASINCRONE (con cache immediata)
  // ============================================================
  async function create(entity, record) {
    if (entity === 'users' || entity === 'profiles') {
      throw new Error('Gli utenti si gestiscono solo con inviti dal pannello Supabase (Auth): non si creano dal CRM.');
    }
    await init();
    
    // Converte camelCase (JS) -> snake_case (DB)
    const customValues = Object.assign({}, record.customFields || {});
    const baseRecord = Object.assign({}, record); delete baseRecord.customFields;
    customFieldDefinitions.filter(d=>d.entityType===entity && d.isCustom).forEach(d=>delete baseRecord[d.fieldKey]);
    const snakeRecord = normalizeRecord(entity, baseRecord);
    
    const payload = {
      ...snakeRecord,
      id: record.id || uuid(),
      created_by: currentUser?.id,
      created_at: now(),
      updated_at: now(),
      version: 1
    };

    const { data, error } = await supabase.from(entity).insert(payload).select().single();
    if (error) { lastSaveError = error; throw new Error(`Create ${entity}: ${error.message}`); }

    // Converte risposta snake_case -> camelCase per cache
    const camelData = toCamelCase(data);
    if (Object.keys(customValues).length) { await saveCustomFieldValues(entity, camelData.id, customValues); camelData.customFields = customValues; Object.assign(camelData, customValues); }
    
    // Aggiorna cache immediatamente
    const cache = getEntityCache(entity);
    cache.unshift(camelData);
    getEntityIndex(entity).set(camelData.id, camelData);
    
    return camelData;
  }

  async function update(entity, id, changes) {
    await init();
    
    // Optimistic locking
    const current = find(entity, id);
    if (!current) throw new Error(`${entity} ${id} non trovato`);
    
    // Converte camelCase -> snake_case
    const customValues = Object.assign({}, changes.customFields || {});
    const baseChanges = Object.assign({}, changes); delete baseChanges.customFields;
    customFieldDefinitions.filter(d=>d.entityType===entity && d.isCustom).forEach(d=>delete baseChanges[d.fieldKey]);
    const snakeChanges = normalizeRecord(entity, baseChanges);
    
    const payload = {
      ...snakeChanges,
      updated_at: now(),
      version: (current.version || 0) + 1
    };

    const { data, error } = await supabase
      .from(entity)
      .update(payload)
      .eq('id', id)
      .eq('version', current.version || 1)
      .select()
      .single();

    if (error) {
      lastSaveError = error;
      if (error.code === 'PGRST116') {
        throw new Error('CONFLICT: Record modificato da un altro utente. Ricarica e riprova.');
      }
      throw new Error(`Update ${entity}: ${error.message}`);
    }

    // Converte risposta
    const camelData = toCamelCase(data);
    if (entity === 'documents' && current.storagePath && changes.storagePath && current.storagePath !== changes.storagePath) {
      const { error: oldFileError } = await supabase.storage.from('crm-documents').remove([current.storagePath]);
      if (oldFileError) console.warn('[API] Vecchio allegato da ripulire:', oldFileError.message);
    }
    if (Object.keys(customValues).length) { await saveCustomFieldValues(entity, id, customValues); camelData.customFields = Object.assign({}, current.customFields || {}, customValues); Object.assign(camelData, customValues); }

    // Aggiorna cache
    const cache = getEntityCache(entity);
    const idx = cache.findIndex(r => r.id === id);
    if (idx >= 0) cache[idx] = camelData;
    getEntityIndex(entity).set(id, camelData);
    
    return camelData;
  }

  async function remove(entity, id) {
    await init();
    
    // Gli utenti si gestiscono solo con inviti nel pannello Supabase (Auth)
    if (entity === 'users' || entity === 'profiles') {
      throw new Error('Gli utenti si gestiscono solo con inviti nel pannello Supabase (Auth).');
    }

    const existing = find(entity, id);
    const { error } = await supabase.from(dbEntity(entity)).delete().eq('id', id);
    if (error) { lastSaveError = error; throw new Error(`Remove ${entity}: ${error.message}`); }
    if (entity === 'documents' && existing?.storagePath) {
      const { error: storageError } = await supabase.storage.from('crm-documents').remove([existing.storagePath]);
      if (storageError) console.warn('[API] Documento eliminato ma file Storage da ripulire:', storageError.message);
    }

    // Rimuovi da cache
    const cache = getEntityCache(entity);
    const idx = cache.findIndex(r => r.id === id);
    if (idx >= 0) cache.splice(idx, 1);
    getEntityIndex(entity).delete(id);
    
    return true;
  }

  // ============================================================
  // FUNZIONI DI CALCOLO (migrazione da store.js - SINCRONE su cache)
  // Usa camelCase per coerenza con cache locale
  // ============================================================
  
  function quoteStatus(memberId) {
    const payments = list('payments', { filter: { memberId: memberId } })
      .sort((a, b) => String(b.year || '').localeCompare(String(a.year || '')) || String(a.dueDate || '').localeCompare(String(b.dueDate || '')));
    const currentYear = new Date().getFullYear();
    let due = 0, paid = 0, balance = 0, overdue = 0, unknown = 0;
    payments.forEach(p => {
      const amountDue = p.amountDue === null || p.amountDue === undefined ? null : Number(p.amountDue);
      const amountPaid = Number(p.amountPaid) || 0;
      const status = p.paymentStatus || 'Da verificare';
      if (amountDue !== null) due += amountDue;
      if (status === 'Da verificare') {
        if (amountDue !== null) unknown += amountDue;
        return;
      }
      if (status === 'Non dovuta') return;
      paid += amountPaid;
      const remaining = Math.max(0, (amountDue || 0) - amountPaid);
      balance += remaining;
      if (['In attesa', 'Parzialmente pagata'].includes(status) && p.dueDate && new Date(p.dueDate + 'T00:00:00') < new Date(new Date().toDateString())) {
        overdue += remaining;
      }
    });
    const open = payments.filter(p => ['In attesa', 'Parzialmente pagata'].includes(p.paymentStatus || 'Da verificare'));
    return {
      rows: payments, open, due, paid, balance, overdue, unknown,
      currentYearDue: payments.filter(p => Number(p.year) === currentYear && p.paymentStatus !== 'Non dovuta').reduce((s, p) => s + (Number(p.amountDue) || 0), 0),
      currentYearPaid: payments.filter(p => Number(p.year) === currentYear && ['Pagata', 'Parzialmente pagata'].includes(p.paymentStatus)).reduce((s, p) => s + (Number(p.amountPaid) || 0), 0)
    };
  }

  function engagementRecords(memberId, year = null) {
    // Per array contains su JSONB in cache locale, filtra lato client
    const activities = list('activities', { limit: 1000 }).filter(a => 
      a.participatingMembers?.includes(memberId) || 
      a.contributingMembers?.includes(memberId) ||
      a.proposedByMemberId === memberId
    );
    
    return activities?.map(a => ({
      id: a.id,
      date: a.date,
      type: a.type,
      title: a.title,
      description: a.description,
      contributionType: a.contributionType,
      opportunityId: a.opportunityId,
      projectId: a.projectId,
      eventId: a.eventId
    })) || [];
  }

  function getDashboardStats() {
    const contacts = list('contacts').length;
    const activeMembers = list('members', { filter: { status: 'Attivo' } }).length;
    const activities = list('activities').length;
    const openOpportunities = list('opportunities', { filter: { status: { op: 'in', value: ['Nuova','In valutazione','In corso'] } } }).length;
    const activeProjects = list('projects', { filter: { status: { op: 'in', value: ['In idea','In avvio','In corso'] } } }).length;
    const upcomingEvents = list('events').length;
    const results = list('results').length;
    
    let paymentsDue = 0, paymentsOverdue = 0;
    if (canFinance()) {
      const payments = list('payments', { limit: 1000 });
      payments?.forEach(p => {
        const bal = (Number(p.amountDue) || 0) - (Number(p.amountPaid) || 0);
        if (bal > 0.001) {
          paymentsDue += bal;
          if (p.dueDate && new Date(p.dueDate) < new Date()) paymentsOverdue += bal;
        }
      });
    }
    
    return {
      contacts, activeMembers, activities, openOpportunities,
      activeProjects, upcomingEvents, results,
      paymentsDue, paymentsOverdue
    };
  }

  // ============================================================
  // EXPORT/IMPORT (Compatibilità localStorage)
  // ============================================================
  async function exportAll() {
    await init();
    
    const entities = {};
    for (const entity of ENTITIES.filter(e => e !== 'profiles')) {
      entities[entity] = getEntityCache(entity);
    }
    
    if (canAdmin()) {
      entities.users = (getEntityCache('profiles') || []).map(p => ({
        id: p.id,
        name: p.full_name,
        email: p.email,
        role: p.role,
        active: p.active,
        passwordHash: ''
      }));
    }
    
    const customValues = [];
    for (const [cacheKey, fields] of customFieldValues.entries()) {
      const splitAt = cacheKey.indexOf(':');
      const entityType = cacheKey.slice(0, splitAt);
      const recordId = cacheKey.slice(splitAt + 1);
      Object.entries(fields || {}).forEach(([fieldKey, value]) => customValues.push({ entityType, recordId, fieldKey, value }));
    }
    const state = {
      entities,
      customFields: { definitions: customFieldDefinitions, values: customValues },
      currentUserId: currentUser?.id,
      exportedAt: now(),
      version: 'supabase-2.1'
    };
    
    return JSON.stringify(state, null, 2);
  }

  async function importAll(jsonString, options = {}) {
    await init();
    
    if (!canAdmin()) throw new Error('Solo Direttore può importare dati');
    
    const state = JSON.parse(jsonString);
    const report = { imported: 0, skipped: 0, errors: [] };
    
    // Ripristina prima le definizioni, così i campi personalizzati vengono esclusi
    // dalle colonne standard e i relativi valori sono salvati nella tabella dedicata.
    for (const definition of (state.customFields?.definitions || [])) {
      try { await saveCustomFieldDefinition(definition); }
      catch (err) { report.errors.push({ entity: 'custom_field_definitions', id: definition.fieldKey, error: err.message }); report.skipped++; }
    }

    const order = [
      'contacts', 'affiliations', 'members', 'payments',
      'opportunities', 'calls', 'events', 'projects',
      'activities', 'results', 'documents', 'links'
    ];
    
    for (const entity of order) {
      if (!state.entities?.[entity]?.length) continue;
      
      for (const record of state.entities[entity]) {
        try {
          const { id, created_at, updated_at, version, created_by, ...payload } = record;
          const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
          await create(entity, { ...payload, id: isValidUuid ? id : undefined });
          report.imported++;
        } catch (err) {
          report.errors.push({ entity, id: record.id, error: err.message });
          report.skipped++;
        }
      }
    }
    
    // Importa anche la copia esplicita dei valori personalizzati; l'upsert
    // rende sicuro il passaggio anche quando i valori erano già inclusi nelle schede.
    const groupedCustomValues = new Map();
    (state.customFields?.values || []).forEach(item => {
      const key = item.entityType + ':' + item.recordId;
      if (!groupedCustomValues.has(key)) groupedCustomValues.set(key, { entity: item.entityType, recordId: item.recordId, values: {} });
      groupedCustomValues.get(key).values[item.fieldKey] = item.value;
    });
    for (const item of groupedCustomValues.values()) {
      try { await saveCustomFieldValues(item.entity, item.recordId, item.values); }
      catch (err) { report.errors.push({ entity: 'custom_field_values', id: item.recordId, error: err.message }); report.skipped++; }
    }

    clearCache();
    await preloadAllEntities();
    return report;
  }

  // ============================================================
  // STORAGE (Allegati) - ASINCRONO
  // ============================================================
  async function uploadFile(file, options = {}) {
    await init();
    const maxFileSize = 10 * 1024 * 1024;
    if (!file || !Number.isFinite(file.size)) throw new Error('File non valido.');
    if (file.size > maxFileSize) throw new Error(`Il file supera il limite di 10 MB: ${file.name}`);
    
    const { linkedType, linkedId } = options;
    const folder = linkedType && linkedId ? `${linkedType}/${linkedId}` : 'general';
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const uniqueId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const fileName = `${uniqueId}_${safeName}`;
    const path = `${folder}/${fileName}`;
    
    const { data, error } = await supabase.storage
      .from('crm-documents')
      .upload(path, file, { cacheControl: '3600', upsert: false });
    
    if (error) throw new Error(`Upload: ${error.message}`);
    
    return {
      storage_path: data.path,
      storage_bucket: 'crm-documents',
      file_name: file.name,
      file_size: file.size,
      file_type: file.type
    };
  }

  async function downloadFile(storagePath) {
    await init();
    const { data, error } = await supabase.storage
      .from('crm-documents')
      .download(storagePath);
    if (error) throw new Error(`Download: ${error.message}`);
    return data;
  }

  async function deleteFile(storagePath) {
    await init();
    const { error } = await supabase.storage
      .from('crm-documents')
      .remove([storagePath]);
    if (error) throw new Error(`Delete file: ${error.message}`);
  }

  async function createSignedFileUrl(storagePath) {
    await init();
    const { data, error } = await supabase.storage
      .from('crm-documents')
      .createSignedUrl(storagePath, 60);
    if (error) throw new Error(`Download link: ${error.message}`);
    return data.signedUrl;
  }

  function getPublicUrl(storagePath) {
    const { data } = supabase.storage
      .from('crm-documents')
      .getPublicUrl(storagePath);
    return data.publicUrl;
  }

  // ============================================================
  // RPC / FUNZIONI DATABASE PERSONALIZZATE
  // ============================================================
  async function rpc(functionName, params = {}) {
    await init();
    const { data, error } = await supabase.rpc(functionName, params);
    if (error) throw new Error(`RPC ${functionName}: ${error.message}`);
    return data;
  }

  // ============================================================
  // REALTIME (Placeholder per futuro)
  // ============================================================
  function subscribe(entity, callback, filter = {}) {
    console.warn('[API] Realtime non abilitato in Fase 2');
    return { unsubscribe: () => {} };
  }

  // ============================================================
  // ESPORTAZIONE API PUBBLICA
  // ============================================================
  // API ASINCRONA (nuovo codice)
  async function startGoogleDriveOAuth() {
    await init();
    if (!supabase || !currentUser) throw new Error("Accedi al CRM prima di collegare Google Drive.");
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData?.session?.access_token) throw new Error("Sessione CRM non valida. Esci e accedi di nuovo.");
    const response = await fetch(SUPABASE_URL + "/functions/v1/google-drive-oauth", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": "Bearer " + sessionData.session.access_token
      },
      body: JSON.stringify({ action: "start" })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.authorizationUrl) {
      throw new Error(result.error || "Non è stato possibile avviare il collegamento Google Drive.");
    }
    window.open(result.authorizationUrl, "_blank", "noopener,noreferrer");
    return true;
  }

  window.Api = {
    init, login, logout, resetPassword, updatePassword, isPasswordRecovery,
    startGoogleDriveOAuth,
    getCurrentUser, getCurrentProfile, isAuthenticated, onAuthStateChange,
    getRole, canFinance, canEdit, canAdmin, canSee, getVisibleFields,
    list, find, create, update, remove, count, search,
    quoteStatus, engagementRecords, getDashboardStats,
    exportAll, importAll,
    uploadFile, downloadFile, deleteFile, createSignedFileUrl, getPublicUrl,
    rpc, subscribe,
    clearCache, invalidateCache,
    refreshEntityCache,
    ENTITIES,
    TYPES: ENTITIES.filter(e => e !== 'profiles'),
    KEY: 'supabase_crm_v2'
  };

  // API SINCRONA (compatibilità store.js / ui.js esistente)
  // Legge da cache locale, scrive aggiornando cache + background sync
  window.Store = {
    // Stato
    get state() { 
      const entities = {};
      ENTITIES.filter(e => e !== 'profiles').forEach(e => entities[e] = getEntityCache(e));
      return {
        version: 2,
        currentUserId: currentUser?.id,
        entities,
        users: (getEntityCache('users') || []).map(p => ({
          id: p.id, name: p.fullName || p.name || p.email, email: p.email, role: p.role, active: p.active, passwordHash: ''
        })),
        audit: [],
        settings: { options: {}, labels: Object.assign({}, sharedLabels) }
      };
    },
    
    // Init (async ma chiamato all'avvio)
    init: async () => { await init(); await preloadAllEntities(); },
    
    // Auth
    login: async (email, password) => { await login(email, password); },
    logout: async () => { await logout(); },
    createFirstUser: async () => { /* utenti via inviti Supabase Dashboard */ },
    resetPassword: async (email) => { await resetPassword(email); },
    updatePassword: async (password) => { await updatePassword(password); },
    isPasswordRecovery,
    currentUser: () => { const p = getCurrentProfile(); if (!p) return null; const roles = { segreteria: 'Segreteria', direttore: 'Direttore', collaboratore: 'Collaboratore' }; return Object.assign({}, p, { name: p.full_name || p.name || p.email || 'Utente', role: roles[String(p.role || '').toLowerCase()] || p.role || 'Utente' }); },
    role: getRole,
    canFinance, canEdit, canAdmin,
    canSee: (type) => { if (type === 'users' || type === 'audit' || type === 'settings') return canAdmin(); return !!currentUser ? ENTITIES.includes(type) : false; },
    canViewField: (field) => !(field?.sensitive && !canFinance()) && !(field?.key === 'passwordHash'),
    visibleFields: (type) => {
      const fields = Store.getFields ? Store.getFields(type) : (window.SCHEMA?.[type]?.fields || []);
      return fields.filter(f => Store.canViewField(f));
    },
    
    // CRUD SINCRONO (lettura) / ASINCRONO (scrittura)
    list,
    find,
    create: async (type, data) => { return await create(type, data); },
    update: async (type, id, data) => { return await update(type, id, data); },
    remove: async (type, id) => { return await remove(type, id); },
    
    // Utility
    uid: uuid,
    labelFor: (type, id) => {
      if (!id) return "—";
      const e = find(type, id);
      if (!e) return String(id);
      if (type === "members" && e.contactId) {
        const contact = find("contacts", e.contactId);
        if (contact) return contact.name || contact.organizationName || String(contact.id);
      }
      return e.name || e.title || String(e.id);
    },
    parseDate: (s) => {
      if (!s) return null;
      const p = String(s).split("-");
      if (p.length !== 3) return null;
      return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    },
    today: () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); },
    daysUntil: (s) => { const d = Store.parseDate(s); if (!d) return null; return Math.round((d - Store.today()) / 86400000); },
    fmtDate: (s) => { const d = Store.parseDate(s); if (!d) return "—"; return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear(); },
    fmtMoney: (n) => { const v = Number(n) || 0; return v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"; },
    fmtNum: (n) => { const v = Number(n) || 0; return v.toLocaleString("it-IT", { maximumFractionDigits: 2 }); },
    
    // Calcoli
    quoteStatus,
    refOptions: (type, filter) => {
      let rows = list(type);
      if (filter && type === "contacts") rows = rows.filter(c => c.kind === filter);
      return rows.map(r => ({ v: r.id, l: Store.labelFor(type, r.id) }));
    },
    getOptions: (key) => {
      const custom = Store.state.settings?.options?.[key];
      if (custom && custom.length) return custom.map(v => ({ v: v, l: v }));
      const base = window.OPTIONS?.[key] || [];
      return base.map(o => (typeof o === "string" ? { v: o, l: o } : o));
    },
    setOptions: (key, arr) => { /* compatibilità legacy */ },
    getSharedLabels: () => Object.assign({}, sharedLabels),
    getFields: (type) => {
      const base = (window.SCHEMA?.[type]?.fields || []).map(f => Object.assign({}, f));
      const defs = customFieldDefinitions.filter(d => d.entityType === type);
      const merged = base.map(f => {
        const d = defs.find(x => x.fieldKey === f.key);
        if (!d) return f;
        if (d.archived) return null;
        return Object.assign({}, f, { label: d.label || f.label, required: !!d.required, full: !!d.fullWidth, options: d.options?.length ? d.options : f.options, _managed: true, _systemField: true });
      }).filter(Boolean);
      defs.filter(d => d.isCustom && !d.archived).forEach(d => merged.push({
        key: d.fieldKey, label: d.label, type: d.fieldType, options: d.options || [], required: !!d.required,
        full: !!d.fullWidth, custom: true, _managed: true
      }));
      return merged;
    },
    getFieldDefinitions: (type) => customFieldDefinitions.filter(d => d.entityType === type).map(d => Object.assign({}, d)),
    saveFieldDefinition: saveCustomFieldDefinition,
    removeFieldDefinition: removeCustomFieldDefinition,
    countFieldValues: countCustomFieldValues,
    saveSharedLabels: async (labels) => {
      if (!canAdmin()) throw new Error('Solo la Direzione può modificare le nomenclature condivise.');
      const clean = labels && typeof labels === 'object' && !Array.isArray(labels) ? labels : {};
      const { error } = await supabase.from('ui_preferences').upsert({ id: 'global', labels: clean, updated_by: currentUser.id, updated_at: new Date().toISOString() }, { onConflict: 'id' });
      if (error) throw error;
      sharedLabels = clean;
      return true;
    },
    related: (type, id) => {
      const out = [];
      const seen = {};
      const push = (t, rid, via) => {
        if (!rid || t === type && rid === id) return;
        const k = t + ":" + rid;
        if (seen[k]) return;
        out.push({ type: t, id: rid, label: Store.labelFor(t, rid), via: via || "collegato" });
        seen[k] = true;
      };
      Object.keys(window.SCHEMA || {}).forEach(t => {
        const s = window.SCHEMA[t];
        list(t).forEach(rec => {
          s.fields.forEach(fld => {
            if ((fld.type === "ref" || fld.type === "multi-ref") && fld.ref === type) {
              const v = rec[fld.key];
              if (Array.isArray(v) ? v.includes(id) : v === id) push(t, rec.id, fld.label);
            }
          });
        });
      });
      list("documents").forEach(d => { if (d.linkedType === type && d.linkedId === id) push("documents", d.id, "documento collegato"); });
      list("links").forEach(l => {
        if (l.fromType === type && l.fromId === id) push(l.toType, l.toId, l.note || "collegamento");
        if (l.toType === type && l.toId === id) push(l.fromType, l.fromId, l.note || "collegamento");
      });
      return out;
    },
    activitiesFor: (type, id) => {
      return list("activities").filter(a => 
        Store.related("activities", a.id).some(r => r.type === type && r.id === id)
      ).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    },
    engagementRecords,
    searchAll: (term) => {
      const q = String(term || "").trim().toLowerCase();
      if (!q) return [];
      const out = [];
      Object.keys(window.SCHEMA || {}).forEach(t => {
        if (!Store.canSee(t)) return;
        const hits = list(t).filter(r => {
          if (r.fileData) return false;
          return JSON.stringify(r).toLowerCase().indexOf(q) >= 0;
        });
        if (hits.length) out.push({ type: t, rows: hits });
      });
      return out;
    },
    
    // Export/Import
    exportAll: async () => { return await exportAll(); },
    importData: async (text) => { return await importAll(text); },
    resetAll: () => { throw new Error('Non disponibile su Supabase. Usa importData.'); },
    clearDemoRecords: () => { /* no-op */ },
    isDemo: () => false,
    
    // Salvataggio (compatibilità ui.js): su Supabase le scritture
    // aggiornano già cache e server; qui si conserva solo lo stato errore
    save: () => { lastSaveError = null; return true; },
    get lastSaveError() { return lastSaveError || null; },
    
    // Costanti
    TYPES: ENTITIES.filter(e => e !== 'profiles'),
    KEY: 'supabase_crm_v2'
  };

  console.log('[API] Wrapper Supabase v2 caricato. Interfaccia sincrona (Store) + asincrona (Api) pronte.');

})();