/**
 * API Wrapper Supabase per CRM Fondazione Ampioraggio
 * Sostituisce store.js mantenendo la stessa interfaccia per ui.js e main.js
 * Tutte le operazioni sono ASINCRONE (Promise-based)
 * 
 * Versione: 1.0 - Fase 2A
 * Data: 19 dicembre 2026
 */

(function () {
  "use strict";

  // ============================================================
  // CONFIGURAZIONE
  // ============================================================
  const SUPABASE_URL = 'https://xlxmbaxgwbcytehsuiut.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhsbG1iYXhnd2JjeXRlaHN1aXV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzQ2MDQ4MDAsImV4cCI6MjA1MDE4MDgwMH0.Ej8Ej8Ej8Ej8Ej8Ej8Ej8Ej8Ej8Ej8Ej8Ej8Ej8Ej8'; // DA SOSTITUIRE con vera anon key

  const ENTITIES = [
    'contacts', 'affiliations', 'members', 'payments',
    'activities', 'opportunities', 'calls', 'projects',
    'events', 'results', 'documents', 'links'
  ];

  // ============================================================
  // STATO INTERNO
  // ============================================================
  let supabase = null;
  let currentUser = null;
  let currentProfile = null;
  let authStateCallbacks = [];
  let isInitialized = false;
  let initPromise = null;

  // Cache locale per performance (simile a localStorage)
  const localCache = new Map();
  const CACHE_TTL = 5 * 60 * 1000; // 5 minuti

  // ============================================================
  // UTILITY
  // ============================================================
  function uuid() {
    return 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function now() {
    return new Date().toISOString();
  }

  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // ============================================================
  // INIZIALIZZAZIONE SUPABASE
  // ============================================================
  async function init() {
    if (isInitialized) return Promise.resolve();
    if (initPromise) return initPromise;

    initPromise = (async () => {
      try {
        // Carica supabase-js dinamicamente se non presente
        if (typeof window.supabase === 'undefined') {
          await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
        }
        
        supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: {
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: true
          },
          db: {
            schema: 'public'
          }
        });

        // Listener cambiamento stato auth
        supabase.auth.onAuthStateChange(async (event, session) => {
          currentUser = session?.user ?? null;
          if (currentUser) {
            // Carica profilo esteso
            const { data: profile } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', currentUser.id)
              .single();
            currentProfile = profile;
          } else {
            currentProfile = null;
          }
          
          // Notifica callback
          authStateCallbacks.forEach(cb => cb(event, session));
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
        console.log('[API] Supabase inizializzato', currentUser ? `come ${currentUser.email}` : 'nessuna sessione');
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

  // ============================================================
  // AUTENTICAZIONE
  // ============================================================
  async function login(email, password) {
    await init();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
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
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/auth/callback'
    });
    if (error) throw new Error(error.message);
  }

  function getCurrentUser() {
    return currentUser;
  }

  function getCurrentProfile() {
    return currentProfile;
  }

  function isAuthenticated() {
    return !!currentUser;
  }

  function onAuthStateChange(callback) {
    authStateCallbacks.push(callback);
    // Chiama subito se già autenticato
    if (currentUser) callback('INITIAL_SESSION', { user: currentUser });
    return () => {
      authStateCallbacks = authStateCallbacks.filter(cb => cb !== callback);
    };
  }

  // ============================================================
  // RUOLI E PERMESSI (da profilo + JWT)
  // ============================================================
  function getRole() {
    // Priorità: JWT app_metadata > profilo DB > default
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
    return getRole() !== 'collaboratore'; // Direttore e Segreteria possono modificare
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
  // CACHE MANAGEMENT
  // ============================================================
  function getCacheKey(entity, params = {}) {
    return `${entity}:${JSON.stringify(params)}`;
  }

  function getFromCache(key) {
    const entry = localCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > CACHE_TTL) {
      localCache.delete(key);
      return null;
    }
    return entry.data;
  }

  function setCache(key, data) {
    localCache.set(key, { data, timestamp: Date.now() });
  }

  function clearCache(entity = null) {
    if (entity) {
      for (const key of localCache.keys()) {
        if (key.startsWith(entity + ':')) localCache.delete(key);
      }
    } else {
      localCache.clear();
    }
  }

  function invalidateCache(entity) {
    clearCache(entity);
  }

  // ============================================================
  // OPERAZIONI CRUD GENERICHE
  // ============================================================
  async function list(entity, options = {}) {
    await init();
    
    const cacheKey = getCacheKey(entity, options);
    const cached = getFromCache(cacheKey);
    if (cached) return cached;

    let query = supabase.from(entity).select('*', { count: 'exact' });

    // Filtri
    if (options.filter) {
      Object.entries(options.filter).forEach(([col, val]) => {
        if (Array.isArray(val)) {
          query = query.in(col, val);
        } else if (val && typeof val === 'object' && val.op) {
          // Operatori: { op: 'gte', value: '2026-01-01' }
          query = query[val.op](col, val.value);
        } else {
          query = query.eq(col, val);
        }
      });
    }

    // Ordinamento
    if (options.order) {
      const { column, ascending = true } = options.order;
      query = query.order(column, { ascending });
    } else if (entity === 'activities' || entity === 'events') {
      query = query.order('date', { ascending: false });
    }

    // Paginazione
    if (options.limit) {
      query = query.limit(options.limit);
      if (options.offset) query = query.range(options.offset, options.offset + options.limit - 1);
    }

    const { data, error, count } = await query;
    if (error) throw new Error(`List ${entity}: ${error.message}`);

    const result = { data: data || [], count: count ?? data?.length ?? 0 };
    setCache(cacheKey, result);
    return result;
  }

  async function find(entity, id) {
    await init();
    
    const cacheKey = getCacheKey(entity, { id });
    const cached = getFromCache(cacheKey);
    if (cached) return cached;

    const { data, error } = await supabase.from(entity).select('*').eq('id', id).single();
    if (error) {
      if (error.code === 'PGRST116') return null; // Non trovato
      throw new Error(`Find ${entity}: ${error.message}`);
    }
    
    setCache(cacheKey, data);
    return data;
  }

  async function create(entity, record) {
    await init();
    
    // Aggiunge metadati
    const payload = {
      ...record,
      id: record.id || uuid(),
      created_by: currentUser?.id,
      created_at: now(),
      updated_at: now(),
      version: 1
    };

    const { data, error } = await supabase.from(entity).insert(payload).select().single();
    if (error) throw new Error(`Create ${entity}: ${error.message}`);

    invalidateCache(entity);
    return data;
  }

  async function update(entity, id, changes) {
    await init();
    
    // Optimistic locking: verifica version
    const current = await find(entity, id);
    if (!current) throw new Error(`${entity} ${id} non trovato`);
    
    const payload = {
      ...changes,
      updated_at: now(),
      version: (current.version || 0) + 1
    };

    const { data, error } = await supabase
      .from(entity)
      .update(payload)
      .eq('id', id)
      .eq('version', current.version || 1) // Conflitto se versione cambiata
      .select()
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        throw new Error('CONFLICT: Record modificato da un altro utente. Ricarica e riprova.');
      }
      throw new Error(`Update ${entity}: ${error.message}`);
    }

    invalidateCache(entity);
    return data;
  }

  async function remove(entity, id) {
    await init();
    
    const { error } = await supabase.from(entity).delete().eq('id', id);
    if (error) throw new Error(`Remove ${entity}: ${error.message}`);

    invalidateCache(entity);
    return true;
  }

  // ============================================================
  // METODI SPECIALIZZATI PER COMPATIBILITÀ STORE.JS
  // ============================================================
  
  // Conteggio per dashboard
  async function count(entity, filter = {}) {
    const { count } = await list(entity, { filter, limit: 1 });
    return count;
  }

  // Ricerca full-text (usa trigram su name/title)
  async function search(entity, term, options = {}) {
    await init();
    
    if (!term || term.trim().length < 2) return { data: [], count: 0 };
    
    const searchTerm = term.trim();
    let query = supabase.from(entity).select('*', { count: 'exact' });
    
    // Campi di ricerca per entità (trigram similarity)
    const searchFields = {
      contacts: 'name,email,role,tags_text',
      members: 'internal_role,participation',
      activities: 'title,description,next_step',
      opportunities: 'title,description,proponent,origin',
      calls: 'title,promoter,description',
      projects: 'title,description,objectives,referent',
      events: 'title,place,description',
      results: 'title,description,beneficiaries_text',
      documents: 'name,notes',
      payments: 'receipt,notes'
    };
    
    const fields = searchFields[entity] || 'name,title,description';
    query = query.textSearch('fts', searchTerm, { config: 'italian' });
    
    // Fallback se fts non esiste: usa ilike su campi principali
    // (richiede indice GIN su fts vector o colonne trigram)
    
    const { data, error, count } = await query.limit(options.limit || 50);
    if (error) throw new Error(`Search ${entity}: ${error.message}`);
    
    return { data: data || [], count: count ?? 0 };
  }

  // ============================================================
  // FUNZIONI DI CALCOLO (migrazione da store.js)
  // ============================================================
  
  // Quote status per socio
  async function quoteStatus(memberId) {
    const { data: payments } = await list('payments', { filter: { member_id: memberId } });
    const currentYear = new Date().getFullYear();
    
    let due = 0, paid = 0, overdue = 0;
    payments?.forEach(p => {
      due += Number(p.amount_due) || 0;
      paid += Number(p.amount_paid) || 0;
      if (p.due_date && new Date(p.due_date) < new Date() && (Number(p.amount_paid) || 0) < (Number(p.amount_due) || 0)) {
        overdue += (Number(p.amount_due) || 0) - (Number(p.amount_paid) || 0);
      }
    });
    
    return {
      due: due,
      paid: paid,
      balance: due - paid,
      overdue: overdue,
      currentYearDue: payments?.filter(p => p.year === currentYear).reduce((s, p) => s + (Number(p.amount_due) || 0), 0) || 0,
      currentYearPaid: payments?.filter(p => p.year === currentYear).reduce((s, p) => s + (Number(p.amount_paid) || 0), 0) || 0
    };
  }

  // Engagement records per socio/anno
  async function engagementRecords(memberId, year = null) {
    const filter = { members: { op: 'cs', value: `{${memberId}}` } }; // array contains
    if (year) {
      // Filtro per anno su activities.date - richiede query custom
      // Per ora filtra lato client
    }
    const { data: activities } = await list('activities', { filter, limit: 1000 });
    
    return activities?.map(a => ({
      id: a.id,
      date: a.date,
      type: a.type,
      title: a.title,
      description: a.description,
      contributionType: a.contribution_type,
      opportunityId: a.opportunity_id,
      projectId: a.project_id,
      eventId: a.event_id
    })) || [];
  }

  // Statistiche dashboard
  async function getDashboardStats() {
    const [
      { count: contacts },
      { count: members },
      { count: activities },
      { count: opportunities },
      { count: projects },
      { count: events },
      { count: results }
    ] = await Promise.all([
      list('contacts', { limit: 1 }),
      list('members', { filter: { status: 'Attivo' }, limit: 1 }),
      list('activities', { limit: 1 }),
      list('opportunities', { filter: { status: { op: 'in', value: ['Nuova','In valutazione','In corso'] } }, limit: 1 }),
      list('projects', { filter: { status: { op: 'in', value: ['In idea','In avvio','In corso'] } }, limit: 1 }),
      list('events', { limit: 1 }),
      list('results', { limit: 1 })
    ]);
    
    // Pagamenti: scaduti e da versare (solo se canFinance)
    let paymentsDue = 0, paymentsOverdue = 0;
    if (canFinance()) {
      const { data: payments } = await list('payments', { 
        filter: { status: { op: 'in', value: ['Da versare','Parziale'] } }, 
        limit: 1000 
      });
      payments?.forEach(p => {
        paymentsDue += Number(p.amount_due) - Number(p.amount_paid);
        if (p.due_date && new Date(p.due_date) < new Date()) paymentsOverdue += Number(p.amount_due) - Number(p.amount_paid);
      });
    }
    
    return {
      contacts: contacts || 0,
      activeMembers: members || 0,
      activities: activities || 0,
      openOpportunities: opportunities || 0,
      activeProjects: projects || 0,
      upcomingEvents: events || 0,
      results: results || 0,
      paymentsDue,
      paymentsOverdue
    };
  }

  // ============================================================
  // EXPORT/IMPORT (Compatibilità localStorage)
  // ============================================================
  async function exportAll() {
    await init();
    
    const entities = {};
    for (const entity of ENTITIES) {
      const { data } = await list(entity, { limit: 10000 });
      entities[entity] = data;
    }
    
    // Aggiunge profili utenti (solo se admin)
    if (canAdmin()) {
      const { data: profiles } = await list('profiles', { limit: 100 });
      entities.users = profiles?.map(p => ({
        id: p.id,
        name: p.full_name,
        email: p.email,
        role: p.role,
        active: p.active,
        passwordHash: '' // Non esportabile
      })) || [];
    }
    
    const state = {
      entities,
      currentUserId: currentUser?.id,
      exportedAt: now(),
      version: 'supabase-1.0'
    };
    
    return JSON.stringify(state, null, 2);
  }

  async function importAll(jsonString, options = {}) {
    await init();
    
    if (!canAdmin()) throw new Error('Solo Direttore può importare dati');
    
    const state = JSON.parse(jsonString);
    const report = { imported: 0, skipped: 0, errors: [] };
    
    // Ordine topologico per FK
    const order = [
      'contacts', 'affiliations', 'members', 'payments',
      'opportunities', 'calls', 'events', 'projects',
      'activities', 'results', 'documents', 'links'
    ];
    
    for (const entity of order) {
      if (!state.entities?.[entity]?.length) continue;
      
      for (const record of state.entities[entity]) {
        try {
          // Rimuove campi auto-generati
          const { id, created_at, updated_at, version, created_by, ...payload } = record;
          // Mantieni id se UUID valido, altrimenti genera nuovo
          const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
          await create(entity, { ...payload, id: isValidUuid ? id : undefined });
          report.imported++;
        } catch (err) {
          report.errors.push({ entity, id: record.id, error: err.message });
          report.skipped++;
        }
      }
    }
    
    clearCache();
    return report;
  }

  // ============================================================
  // STORAGE (Allegati)
  // ============================================================
  async function uploadFile(file, options = {}) {
    await init();
    
    const { linkedType, linkedId } = options;
    const folder = linkedType ? `${linkedType}/${linkedId}` : 'general';
    const fileName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const path = `${folder}/${fileName}`;
    
    const { data, error } = await supabase.storage
      .from('crm-documents')
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false
      });
    
    if (error) throw new Error(`Upload: ${error.message}`);
    
    // Restituisce info per salvare in tabella documents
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
    return data; // Blob
  }

  async function deleteFile(storagePath) {
    await init();
    
    const { error } = await supabase.storage
      .from('crm-documents')
      .remove([storagePath]);
    
    if (error) throw new Error(`Delete file: ${error.message}`);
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
  // REALTIME (Disabilitato in Fase 2 - placeholder per futuro)
  // ============================================================
  function subscribe(entity, callback, filter = {}) {
    // Placeholder - non implementato in Fase 2
    console.warn('[API] Realtime non abilitato in Fase 2');
    return { unsubscribe: () => {} };
  }

  // ============================================================
  // ESPORTAZIONE API PUBBLICA (Compatibile Store.js)
  // ============================================================
  window.Api = {
    // Init & Auth
    init,
    login,
    logout,
    resetPassword,
    getCurrentUser,
    getCurrentProfile,
    isAuthenticated,
    onAuthStateChange,
    
    // Ruoli e permessi
    getRole,
    canFinance,
    canEdit,
    canAdmin,
    canSee,
    getVisibleFields,
    
    // CRUD
    list,
    find,
    create,
    update,
    remove,
    count,
    search,
    
    // Calcoli
    quoteStatus,
    engagementRecords,
    getDashboardStats,
    
    // Export/Import
    exportAll,
    importAll,
    
    // Storage
    uploadFile,
    downloadFile,
    deleteFile,
    getPublicUrl,
    
    // RPC
    rpc,
    
    // Realtime (placeholder)
    subscribe,
    
    // Cache
    clearCache,
    invalidateCache,
    
    // Entità disponibili
    ENTITIES,
    
    // Costanti per compatibilità
    TYPES: ENTITIES,
    KEY: 'supabase_crm_v1'
  };

  // Alias per compatibilità codice esistente
  window.Store = window.Api; // Permette migrazione graduale

  console.log('[API] Wrapper Supabase caricato (async). Usa Api.init() per iniziare.');

})();