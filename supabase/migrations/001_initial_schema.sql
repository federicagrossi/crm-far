-- ============================================================
-- MIGRAZIONE INIZIALE CRM FONDAZIONE AMPIORAGGIO
-- Progetto: xlxmbaxgwbcytehsuiut
-- Data: 2026-12-20
-- Fase: 2A - Preparazione struttura database
-- ============================================================
-- 13 tabelle dati + profili utenti + audit_log + settings
-- RLS per 3 ruoli: direttore, segreteria, collaboratore
-- Ottimizzato per 2 utenti principali (Direttore + Segreteria)
-- ============================================================

-- Estensioni necessarie (già disponibili su Supabase Free Tier)
CREATE EXTENSION IF NOT EXISTS pgcrypto;      -- gen_random_uuid(), crypt()
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";   -- uuid_generate_v4()
CREATE EXTENSION IF NOT EXISTS pg_trgm;       -- indici trigram per ricerca full-text
CREATE EXTENSION IF NOT EXISTS citext;        -- case-insensitive text (email)

-- ============================================================
-- ENUM TIPI (mappati da schema.js OPTIONS)
-- ============================================================
CREATE TYPE contact_kind AS ENUM ('Persona', 'Organizzazione');
CREATE TYPE certainty_level AS ENUM ('Documentato', 'Ricostruito', 'Da verificare');
CREATE TYPE member_status AS ENUM ('Attivo', 'Non rinnovato', 'Cessato', 'Da verificare');
CREATE TYPE member_type AS ENUM ('Socio ordinario', 'Socio sostenitore', 'Socio straordinario', 'Socio onorario', 'Organizzazione socia', 'Altro');
CREATE TYPE quote_type AS ENUM ('Ordinaria', 'Straordinaria');
CREATE TYPE activity_type AS ENUM ('Incontro', 'Riunione', 'Telefonata', 'Email', 'Partecipazione a evento', 'Decisione', 'Attività svolta', 'Follow-up');
CREATE TYPE opportunity_status AS ENUM ('Nuova', 'In valutazione', 'In corso', 'Trasformata in progetto', 'Conclusa', 'Archiviata');
CREATE TYPE priority_level AS ENUM ('Alta', 'Media', 'Bassa');
CREATE TYPE call_status AS ENUM ('Da valutare', 'Di interesse', 'Candidatura in preparazione', 'Presentata', 'Finanziata', 'Non finanziata', 'Scaduta');
CREATE TYPE project_kind AS ENUM ('Progetto', 'Collaborazione');
CREATE TYPE project_status AS ENUM ('In idea', 'In avvio', 'In corso', 'Concluso', 'Sospeso');
CREATE TYPE event_type AS ENUM ('Jazz''Inn', 'Convegno', 'Seminario', 'Incontro', 'Assemblea', 'Altro');
CREATE TYPE result_attribution AS ENUM ('Generato direttamente', 'Facilitato dalla Fondazione', 'Segnalato dai partecipanti');
CREATE TYPE result_category AS ENUM ('Economico', 'Sociale', 'Territoriale', 'Istituzionale', 'Relazionale', 'Culturale');
CREATE TYPE doc_type AS ENUM ('Ricevuta', 'Verbale', 'Convenzione', 'Presentazione', 'Candidatura', 'Rendicontazione', 'Documentazione evento', 'Report', 'Altro');
CREATE TYPE access_level AS ENUM ('Tutti', 'Segreteria', 'Direzione');
CREATE TYPE user_role AS ENUM ('direttore', 'segreteria', 'collaboratore');
CREATE TYPE member_contribution_type AS ENUM ('Segnalazione di opportunità', 'Presentazione di un contatto', 'Proposta progettuale', 'Messa in relazione tra soggetti', 'Coinvolgimento di altri soci', 'Altro');

-- ============================================================
-- TABELLA PROFILI UTENTI (estende auth.users)
-- Ruolo e privilegi letti esclusivamente da public.profiles,
-- mai da auth.jwt() o raw_user_meta_data.
-- ============================================================
CREATE TABLE public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email citext NOT NULL UNIQUE,
    full_name text,
    role user_role NOT NULL DEFAULT 'collaboratore',
    can_finance boolean NOT NULL DEFAULT false,
    can_edit boolean NOT NULL DEFAULT true,
    can_admin boolean NOT NULL DEFAULT false,
    can_see text[] NOT NULL DEFAULT '{}',
    visible_fields jsonb NOT NULL DEFAULT '{}',
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    last_login_at timestamptz
);

CREATE INDEX idx_profiles_role ON public.profiles(role);
CREATE INDEX idx_profiles_email ON public.profiles(email);
CREATE INDEX idx_profiles_active ON public.profiles(active);

-- Trigger updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 1. CONTACTS (Anagrafica - Persone e Organizzazioni)
-- ============================================================
CREATE TABLE public.contacts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind contact_kind NOT NULL DEFAULT 'Persona',
    name text NOT NULL,
    email citext,
    phone text,
    address text,
    website text,
    role text,
    tags_text text,
    description text,
    notes text,
    certainty certainty_level NOT NULL DEFAULT 'Da verificare',
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_contacts_kind ON public.contacts(kind);
CREATE INDEX idx_contacts_email ON public.contacts(email);
CREATE INDEX idx_contacts_name_trgm ON public.contacts USING gin (name gin_trgm_ops);
CREATE INDEX idx_contacts_tags ON public.contacts USING gin (tags_text gin_trgm_ops);

CREATE TRIGGER contacts_updated_at
BEFORE UPDATE ON public.contacts
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 2. AFFILIATIONS (Ruoli nel tempo - Persona ↔ Organizzazione)
-- I vincoli kind='Persona'/'Organizzazione' sono implementati da trigger
-- (validate_affiliation_kinds) perché PostgreSQL non ammette sottoquery nei CHECK.
-- ============================================================
CREATE TABLE public.affiliations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
    org_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
    role text,
    start_date date,
    end_date date,
    certainty certainty_level NOT NULL DEFAULT 'Da verificare',
    notes text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT affiliations_no_self_ref CHECK (person_id <> org_id)
);

CREATE INDEX idx_affiliations_person ON public.affiliations(person_id);
CREATE INDEX idx_affiliations_org ON public.affiliations(org_id);
CREATE INDEX idx_affiliations_dates ON public.affiliations(start_date, end_date);

CREATE TRIGGER affiliations_updated_at
BEFORE UPDATE ON public.affiliations
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Trigger: verifica che person_id riferisca a una Persona e org_id a un'Organizzazione
CREATE OR REPLACE FUNCTION public.validate_affiliation_kinds()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.contacts
        WHERE id = NEW.person_id AND kind <> 'Persona'
    ) THEN
        RAISE EXCEPTION 'person_id deve riferirsi a un contatto di tipo Persona';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.contacts
        WHERE id = NEW.org_id AND kind <> 'Organizzazione'
    ) THEN
        RAISE EXCEPTION 'org_id deve riferirsi a un contatto di tipo Organizzazione';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS affiliations_validate_kinds ON public.affiliations;
CREATE TRIGGER affiliations_validate_kinds
BEFORE INSERT OR UPDATE ON public.affiliations
FOR EACH ROW EXECUTE FUNCTION public.validate_affiliation_kinds();

-- ============================================================
-- 3. MEMBERS (Soci)
-- ============================================================
CREATE TABLE public.members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contact_id uuid NOT NULL UNIQUE REFERENCES public.contacts(id) ON DELETE CASCADE,
    member_type member_type NOT NULL DEFAULT 'Socio ordinario',
    join_date date NOT NULL DEFAULT CURRENT_DATE,
    status member_status NOT NULL DEFAULT 'Da verificare',
    internal_role text,
    participation text,
    certainty certainty_level NOT NULL DEFAULT 'Da verificare',
    notes text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_members_contact ON public.members(contact_id);
CREATE INDEX idx_members_status ON public.members(status);
CREATE INDEX idx_members_type ON public.members(member_type);
CREATE INDEX idx_members_join_date ON public.members(join_date);

CREATE TRIGGER members_updated_at
BEFORE UPDATE ON public.members
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 4. PAYMENTS (Quote e pagamenti - DATI SENSIBILI)
-- ============================================================
CREATE TABLE public.payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    year int NOT NULL,
    type quote_type NOT NULL DEFAULT 'Ordinaria',
    amount_due numeric(10,2) NOT NULL,
    amount_paid numeric(10,2) NOT NULL DEFAULT 0,
    due_date date,
    paid_date date,
    receipt text,
    certainty certainty_level NOT NULL DEFAULT 'Da verificare',
    notes text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payments_unique_member_year_type UNIQUE (member_id, year, type)
);

CREATE INDEX idx_payments_member ON public.payments(member_id);
CREATE INDEX idx_payments_year ON public.payments(year);
CREATE INDEX idx_payments_due_date ON public.payments(due_date);
CREATE INDEX idx_payments_paid_date ON public.payments(paid_date);

CREATE TRIGGER payments_updated_at
BEFORE UPDATE ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 5. EVENTS (Eventi e Jazz'Inn)
-- Creata PRIMA di opportunities e projects per evitare riferimenti forward.
-- ============================================================
CREATE TABLE public.events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    type event_type NOT NULL DEFAULT 'Altro',
    edition text,
    date_start date NOT NULL,
    date_end date,
    place text,
    description text,
    participants uuid[] NOT NULL DEFAULT '{}',
    orgs uuid[] NOT NULL DEFAULT '{}',
    members uuid[] NOT NULL DEFAULT '{}',
    participating_members uuid[] NOT NULL DEFAULT '{}',
    contributing_members uuid[] NOT NULL DEFAULT '{}',
    partners uuid[] NOT NULL DEFAULT '{}',
    case_givers uuid[] NOT NULL DEFAULT '{}',
    facilitators uuid[] NOT NULL DEFAULT '{}',
    tables_text text,
    relationships_text text,
    proposals_text text,
    outcomes_text text,
    notes text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_events_dates ON public.events(date_start, date_end);
CREATE INDEX idx_events_type ON public.events(type);
CREATE INDEX idx_events_participants ON public.events USING gin (participants);
CREATE INDEX idx_events_orgs ON public.events USING gin (orgs);
CREATE INDEX idx_events_members ON public.events USING gin (members);
CREATE INDEX idx_events_participating ON public.events USING gin (participating_members);
CREATE INDEX idx_events_contributing ON public.events USING gin (contributing_members);
CREATE INDEX idx_events_partners ON public.events USING gin (partners);
CREATE INDEX idx_events_case_givers ON public.events USING gin (case_givers);
CREATE INDEX idx_events_facilitators ON public.events USING gin (facilitators);

CREATE TRIGGER events_updated_at
BEFORE UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 6. CALLS (Bandi e gare)
-- ============================================================
CREATE TABLE public.calls (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    promoter text,
    description text,
    beneficiaries text,
    requirements text,
    due_date date,
    amount numeric(12,2),
    link text,
    status call_status NOT NULL DEFAULT 'Da valutare',
    referent text,
    partners uuid[] NOT NULL DEFAULT '{}',
    notes text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_calls_status ON public.calls(status);
CREATE INDEX idx_calls_due_date ON public.calls(due_date);
CREATE INDEX idx_calls_partners ON public.calls USING gin (partners);

CREATE TRIGGER calls_updated_at
BEFORE UPDATE ON public.calls
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 7. OPPORTUNITIES (Sviluppi)
-- project_id è colonna senza FK inline: il vincolo viene aggiunto dopo
-- la creazione di projects (riferimento circolare opportunities <-> projects).
-- ============================================================
CREATE TABLE public.opportunities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    description text,
    proposal_date date,
    proponent text,
    origin text,
    event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
    people uuid[] NOT NULL DEFAULT '{}',
    orgs uuid[] NOT NULL DEFAULT '{}',
    referent text,
    status opportunity_status NOT NULL DEFAULT 'Nuova',
    priority priority_level NOT NULL DEFAULT 'Media',
    due_date date,
    next_step text,
    next_step_date date,
    outcome text,
    project_id uuid,
    call_id uuid REFERENCES public.calls(id) ON DELETE SET NULL,
    certainty certainty_level NOT NULL DEFAULT 'Da verificare',
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_opportunities_status ON public.opportunities(status);
CREATE INDEX idx_opportunities_priority ON public.opportunities(priority);
CREATE INDEX idx_opportunities_due_date ON public.opportunities(due_date);
CREATE INDEX idx_opportunities_event ON public.opportunities(event_id);
CREATE INDEX idx_opportunities_people ON public.opportunities USING gin (people);
CREATE INDEX idx_opportunities_orgs ON public.opportunities USING gin (orgs);
CREATE INDEX idx_opportunities_project ON public.opportunities(project_id);
CREATE INDEX idx_opportunities_call ON public.opportunities(call_id);

CREATE TRIGGER opportunities_updated_at
BEFORE UPDATE ON public.opportunities
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 8. PROJECTS (Progetti e collaborazioni)
-- ============================================================
CREATE TABLE public.projects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind project_kind NOT NULL DEFAULT 'Progetto',
    title text NOT NULL,
    description text,
    proposal_date date,
    proponent text,
    objectives text,
    subjects uuid[] NOT NULL DEFAULT '{}',
    participating_members uuid[] NOT NULL DEFAULT '{}',
    contributing_members uuid[] NOT NULL DEFAULT '{}',
    activities_text text,
    responsibilities text,
    progress int NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    status project_status NOT NULL DEFAULT 'In idea',
    start_date date,
    end_date date,
    results_summary text,
    opportunity_id uuid REFERENCES public.opportunities(id) ON DELETE SET NULL,
    call_id uuid REFERENCES public.calls(id) ON DELETE SET NULL,
    event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
    referent text,
    notes text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_projects_status ON public.projects(status);
CREATE INDEX idx_projects_progress ON public.projects(progress);
CREATE INDEX idx_projects_dates ON public.projects(start_date, end_date);
CREATE INDEX idx_projects_subjects ON public.projects USING gin (subjects);
CREATE INDEX idx_projects_participating ON public.projects USING gin (participating_members);
CREATE INDEX idx_projects_contributing ON public.projects USING gin (contributing_members);
CREATE INDEX idx_projects_opportunity ON public.projects(opportunity_id);
CREATE INDEX idx_projects_call ON public.projects(call_id);
CREATE INDEX idx_projects_event ON public.projects(event_id);

CREATE TRIGGER projects_updated_at
BEFORE UPDATE ON public.projects
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Chiude il riferimento circolare opportunities <-> projects
ALTER TABLE public.opportunities
    ADD CONSTRAINT fk_opportunities_projects
    FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL;

-- ============================================================
-- 9. ACTIVITIES (Attività e interazioni)
-- ============================================================
CREATE TABLE public.activities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    type activity_type NOT NULL DEFAULT 'Incontro',
    title text,
    description text,
    activity_date date NOT NULL DEFAULT CURRENT_DATE,
    contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
    organization_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
    event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
    opportunity_id uuid REFERENCES public.opportunities(id) ON DELETE SET NULL,
    project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
    outcome text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_activities_type ON public.activities(type);
CREATE INDEX idx_activities_date ON public.activities(activity_date);
CREATE INDEX idx_activities_contact ON public.activities(contact_id);
CREATE INDEX idx_activities_event ON public.activities(event_id);
CREATE INDEX idx_activities_opportunity ON public.activities(opportunity_id);
CREATE INDEX idx_activities_project ON public.activities(project_id);

CREATE TRIGGER activities_updated_at
BEFORE UPDATE ON public.activities
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 10. RESULTS (Risultati e impatto)
-- ============================================================
CREATE TABLE public.results (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    description text,
    attribution result_attribution NOT NULL DEFAULT 'Generato direttamente',
    category result_category NOT NULL DEFAULT 'Sociale',
    period_start date,
    period_end date,
    beneficiaries_text text,
    collaborations_text text,
    new_relationships_text text,
    opportunities_text text,
    projects_text text,
    economic_impact numeric(12,2),          -- CAMPO SENSIBILE
    evidence uuid[] NOT NULL DEFAULT '{}',  -- documents
    notes text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_results_attribution ON public.results(attribution);
CREATE INDEX idx_results_category ON public.results(category);
CREATE INDEX idx_results_period ON public.results(period_start, period_end);
CREATE INDEX idx_results_evidence ON public.results USING gin (evidence);

CREATE TRIGGER results_updated_at
BEFORE UPDATE ON public.results
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- VISTA PUBBLICA per Collaboratori (senza economic_impact)
CREATE VIEW public.results_public AS
SELECT
    id, title, description, attribution, category,
    period_start, period_end,
    beneficiaries_text, collaborations_text, new_relationships_text,
    opportunities_text, projects_text,
    evidence, notes, created_at, updated_at
FROM public.results;

-- ============================================================
-- 11. DOCUMENTS (Archivio documentale - con Storage)
-- ============================================================
CREATE TABLE public.documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    type doc_type NOT NULL DEFAULT 'Altro',
    linked_type text,           -- es. 'contacts', 'members', 'projects', 'events', ...
    linked_id uuid,             -- id della scheda collegata
    access access_level NOT NULL DEFAULT 'Tutti',
    upload_date date NOT NULL DEFAULT CURRENT_DATE,
    file_name text,
    file_size bigint,
    file_type text,
    storage_path text,          -- path in Supabase Storage bucket 'crm-documents'
    storage_bucket text DEFAULT 'crm-documents',
    notes text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT documents_linked_type_valid CHECK (
        linked_type IS NULL OR linked_type IN (
            'contacts','affiliations','members','payments','activities',
            'opportunities','calls','projects','events','results',
            'documents','links','users'
        )
    )
);

CREATE INDEX idx_documents_type ON public.documents(type);
CREATE INDEX idx_documents_linked ON public.documents(linked_type, linked_id);
CREATE INDEX idx_documents_access ON public.documents(access);
CREATE INDEX idx_documents_upload_date ON public.documents(upload_date DESC);
CREATE INDEX idx_documents_storage ON public.documents(storage_path);

CREATE TRIGGER documents_updated_at
BEFORE UPDATE ON public.documents
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 12. LINKS (Collegamenti tra schede - doppio riferimento polimorfico)
-- ============================================================
CREATE TABLE public.links (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    from_type text NOT NULL,
    from_id uuid NOT NULL,
    to_type text NOT NULL,
    to_id uuid NOT NULL,
    note text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT links_from_type_valid CHECK (from_type IN (
        'contacts','affiliations','members','payments','activities',
        'opportunities','calls','projects','events','results',
        'documents','links','users'
    )),
    CONSTRAINT links_to_type_valid CHECK (to_type IN (
        'contacts','affiliations','members','payments','activities',
        'opportunities','calls','projects','events','results',
        'documents','links','users'
    )),
    CONSTRAINT links_no_self CHECK (from_type <> to_type OR from_id <> to_id)
);

CREATE INDEX idx_links_from ON public.links(from_type, from_id);
CREATE INDEX idx_links_to ON public.links(to_type, to_id);

CREATE TRIGGER links_updated_at
BEFORE UPDATE ON public.links
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 13. USERS (Alias per compatibilità - mappato su profiles)
-- ============================================================
CREATE VIEW public.users WITH (security_invoker = true) AS
SELECT
    id, email, full_name as name, role,
    can_finance, can_edit, can_admin, can_see, visible_fields,
    active, created_at, updated_at, last_login_at
FROM public.profiles;

-- ============================================================
-- AUDIT LOG (Registro attività immutabile, append-only)
-- ============================================================
CREATE TABLE public.audit_log (
    id bigserial PRIMARY KEY,
    timestamp timestamptz NOT NULL DEFAULT now(),
    user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    user_email citext,
    action text NOT NULL,         -- 'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'LOGOUT' | 'EXPORT' | 'IMPORT'
    entity_type text NOT NULL,    -- 'contacts' | 'members' | 'payments' | ...
    entity_id uuid,
    old_data jsonb,
    new_data jsonb,
    ip_address inet,
    user_agent text
);

CREATE INDEX idx_audit_timestamp ON public.audit_log(timestamp DESC);
CREATE INDEX idx_audit_user ON public.audit_log(user_id);
CREATE INDEX idx_audit_entity ON public.audit_log(entity_type, entity_id);
CREATE INDEX idx_audit_action ON public.audit_log(action);

-- RLS: solo Direttore può leggere audit_log
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Policy audit_log spostata dopo le helper functions RLS.

-- ============================================================
-- SETTINGS (Configurazioni globali chiave-valore - solo Direttore)
-- ============================================================
CREATE TABLE public.settings (
    key text PRIMARY KEY,
    value jsonb NOT NULL,
    description text,
    updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER settings_updated_at
BEFORE UPDATE ON public.settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- ROW LEVEL SECURITY (RLS) - ABILITAZIONE SU TUTTE LE TABELLE
-- ============================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- HELPER FUNCTIONS PER RLS
-- Il ruolo e i privilegi sono letti ESCLUSIVAMENTE da public.profiles.
-- Non si fa mai riferimento a auth.jwt() o raw_user_meta_data.
-- ============================================================
-- Restituisce il ruolo dell'utente corrente da public.profiles
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
    SELECT COALESCE(
        (SELECT p.role FROM public.profiles AS p WHERE p.id = auth.uid() AND p.active),
        'collaboratore'::public.user_role
    );
$$;

-- Verifica se l'utente corrente ha almeno il ruolo richiesto
-- Gerarchia: direttore > segreteria > collaboratore
CREATE OR REPLACE FUNCTION public.has_role(required_role user_role)
RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT CASE
        WHEN required_role = 'collaboratore' THEN true
        WHEN required_role = 'segreteria' THEN public.current_user_role() IN ('direttore', 'segreteria')
        WHEN required_role = 'direttore' THEN public.current_user_role() = 'direttore'
        ELSE false
    END;
$$;

-- Scorciatoie per leggibilità policy
CREATE OR REPLACE FUNCTION public.is_direttore()
RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT public.has_role('direttore');
$$;

CREATE OR REPLACE FUNCTION public.is_segreteria_or_above()
RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT public.has_role('segreteria');
$$;

CREATE OR REPLACE FUNCTION public.can_edit_data()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
    SELECT p.can_edit FROM public.profiles AS p WHERE p.id = auth.uid() AND p.active;
$$;

CREATE OR REPLACE FUNCTION public.can_finance()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
    SELECT p.can_finance FROM public.profiles AS p WHERE p.id = auth.uid() AND p.active;
$$;

CREATE OR REPLACE FUNCTION public.can_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
    SELECT p.can_admin FROM public.profiles AS p WHERE p.id = auth.uid() AND p.active;
$$;

-- ============================================================
-- POLICY: PROFILES (utenti) - Solo Direttore gestisce utenti
-- ============================================================
-- Ognuno vede il proprio profilo; Direttore vede tutti
CREATE POLICY audit_log_direttore_read ON public.audit_log
FOR SELECT USING (public.is_direttore());

-- Nessuna policy INSERT/UPDATE/DELETE: solo trigger/server può scrivere

CREATE POLICY profiles_self_read ON public.profiles
FOR SELECT USING (id = auth.uid() OR public.is_direttore());

-- Solo Direttore può creare/aggiornare/disattivare profili (inviti, ruoli)
CREATE POLICY profiles_admin_write ON public.profiles
FOR ALL USING (public.is_direttore()) WITH CHECK (public.is_direttore());

-- ============================================================
-- POLICY: CONTACTS (Anagrafica) - Tutti leggono, Dir+Seg scrivono
-- ============================================================
CREATE POLICY contacts_auth_read ON public.contacts
FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY contacts_write ON public.contacts
FOR INSERT WITH CHECK (public.can_edit_data());
CREATE POLICY contacts_update ON public.contacts
FOR UPDATE USING (public.can_edit_data()) WITH CHECK (public.can_edit_data());
CREATE POLICY contacts_delete ON public.contacts
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: AFFILIATIONS - Stesso di contacts
-- ============================================================
CREATE POLICY affiliations_auth_read ON public.affiliations
FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY affiliations_write ON public.affiliations
FOR INSERT WITH CHECK (public.can_edit_data());
CREATE POLICY affiliations_update ON public.affiliations
FOR UPDATE USING (public.can_edit_data()) WITH CHECK (public.can_edit_data());
CREATE POLICY affiliations_delete ON public.affiliations
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: MEMBERS (Soci) - Tutti leggono, Dir+Seg scrivono
-- ============================================================
CREATE POLICY members_auth_read ON public.members
FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY members_write ON public.members
FOR INSERT WITH CHECK (public.can_edit_data());
CREATE POLICY members_update ON public.members
FOR UPDATE USING (public.can_edit_data()) WITH CHECK (public.can_edit_data());
CREATE POLICY members_delete ON public.members
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: PAYMENTS (Quote/Pagamenti) - SOLO Direttore e Segreteria
-- ============================================================
CREATE POLICY payments_finance_read ON public.payments
FOR SELECT USING (public.can_finance() OR public.is_direttore());

CREATE POLICY payments_write ON public.payments
FOR INSERT WITH CHECK (public.can_finance() OR public.is_direttore());
CREATE POLICY payments_update ON public.payments
FOR UPDATE USING (public.can_finance() OR public.is_direttore()) WITH CHECK (public.can_finance() OR public.is_direttore());
CREATE POLICY payments_delete ON public.payments
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: ACTIVITIES - Tutti leggono, Dir+Seg scrivono
-- ============================================================
CREATE POLICY activities_auth_read ON public.activities
FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY activities_write ON public.activities
FOR INSERT WITH CHECK (public.can_edit_data());
CREATE POLICY activities_update ON public.activities
FOR UPDATE USING (public.can_edit_data()) WITH CHECK (public.can_edit_data());
CREATE POLICY activities_delete ON public.activities
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: OPPORTUNITIES - Tutti leggono, Dir+Seg scrivono
-- ============================================================
CREATE POLICY opportunities_auth_read ON public.opportunities
FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY opportunities_write ON public.opportunities
FOR INSERT WITH CHECK (public.can_edit_data());
CREATE POLICY opportunities_update ON public.opportunities
FOR UPDATE USING (public.can_edit_data()) WITH CHECK (public.can_edit_data());
CREATE POLICY opportunities_delete ON public.opportunities
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: CALLS - Tutti leggono, Dir+Seg scrivono
-- ============================================================
CREATE POLICY calls_auth_read ON public.calls
FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY calls_write ON public.calls
FOR INSERT WITH CHECK (public.can_edit_data());
CREATE POLICY calls_update ON public.calls
FOR UPDATE USING (public.can_edit_data()) WITH CHECK (public.can_edit_data());
CREATE POLICY calls_delete ON public.calls
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: PROJECTS - Tutti leggono, Dir+Seg scrivono
-- ============================================================
CREATE POLICY projects_auth_read ON public.projects
FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY projects_write ON public.projects
FOR INSERT WITH CHECK (public.can_edit_data());
CREATE POLICY projects_update ON public.projects
FOR UPDATE USING (public.can_edit_data()) WITH CHECK (public.can_edit_data());
CREATE POLICY projects_delete ON public.projects
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: EVENTS - Tutti leggono, Dir+Seg scrivono
-- ============================================================
CREATE POLICY events_auth_read ON public.events
FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY events_write ON public.events
FOR INSERT WITH CHECK (public.can_edit_data());
CREATE POLICY events_update ON public.events
FOR UPDATE USING (public.can_edit_data()) WITH CHECK (public.can_edit_data());
CREATE POLICY events_delete ON public.events
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: RESULTS - Tutti leggono (vista pubblica senza economic_impact),
-- Dir+Seg scrivono sulla tabella completa
-- ============================================================
-- La tabella completa è riservata a Direttore e Segreteria.
-- I Collaboratori leggono esclusivamente la vista results_public,
-- che espone solo colonne non sensibili.
CREATE POLICY results_finance_read ON public.results
FOR SELECT USING (public.current_user_role() IN ('direttore', 'segreteria'));

GRANT SELECT ON public.results_public TO authenticated;

CREATE POLICY results_write ON public.results
FOR INSERT WITH CHECK (public.can_edit_data());
CREATE POLICY results_update ON public.results
FOR UPDATE USING (public.can_edit_data()) WITH CHECK (public.can_edit_data());
CREATE POLICY results_delete ON public.results
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: DOCUMENTS - Rispetta campo 'access' (Tutti / Segreteria / Direzione)
-- ============================================================
CREATE POLICY documents_select ON public.documents
FOR SELECT USING (
    auth.role() = 'authenticated' AND (
        access = 'Tutti'
        OR (access = 'Segreteria' AND public.is_segreteria_or_above())
        OR (access = 'Direzione' AND public.is_direttore())
    )
);

CREATE POLICY documents_write ON public.documents
FOR INSERT WITH CHECK (
    public.can_edit_data() AND (
        access = 'Tutti'
        OR (access = 'Segreteria' AND public.is_segreteria_or_above())
        OR (access = 'Direzione' AND public.is_direttore())
    )
);

CREATE POLICY documents_update ON public.documents
FOR UPDATE USING (
    public.can_edit_data() AND (
        access = 'Tutti'
        OR (access = 'Segreteria' AND public.is_segreteria_or_above())
        OR (access = 'Direzione' AND public.is_direttore())
    )
) WITH CHECK (
    public.can_edit_data() AND (
        access = 'Tutti'
        OR (access = 'Segreteria' AND public.is_segreteria_or_above())
        OR (access = 'Direzione' AND public.is_direttore())
    )
);

CREATE POLICY documents_delete ON public.documents
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: LINKS - Tutti leggono, Dir+Seg scrivono
-- ============================================================
CREATE POLICY links_auth_read ON public.links
FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY links_write ON public.links
FOR INSERT WITH CHECK (public.can_edit_data());
CREATE POLICY links_update ON public.links
FOR UPDATE USING (public.can_edit_data()) WITH CHECK (public.can_edit_data());
CREATE POLICY links_delete ON public.links
FOR DELETE USING (public.is_direttore());

-- ============================================================
-- POLICY: SETTINGS - Solo Direttore
-- ============================================================
CREATE POLICY settings_admin_read ON public.settings
FOR SELECT USING (public.is_direttore());

CREATE POLICY settings_admin_write ON public.settings
FOR ALL USING (public.is_direttore()) WITH CHECK (public.is_direttore());

-- ============================================================
-- TRIGGER AUDIT LOG AUTOMATICO (su tabelle dati principali)
-- ============================================================
CREATE OR REPLACE FUNCTION public.audit_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_user_email citext;
BEGIN
    -- Se non c'è utente autenticato (es. trigger da sistema), esci
    IF v_user_id IS NULL THEN
        RETURN NEW;
    END IF;
    
    SELECT email INTO v_user_email FROM public.profiles WHERE id = v_user_id;
    
    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.audit_log (user_id, user_email, action, entity_type, entity_id, new_data)
        VALUES (v_user_id, v_user_email, 'CREATE', TG_TABLE_NAME, NEW.id, to_jsonb(NEW));
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        -- Evita audit per soli updated_at (es. trigger automatico)
        IF OLD IS DISTINCT FROM NEW THEN
            INSERT INTO public.audit_log (user_id, user_email, action, entity_type, entity_id, old_data, new_data)
            VALUES (v_user_id, v_user_email, 'UPDATE', TG_TABLE_NAME, NEW.id, to_jsonb(OLD), to_jsonb(NEW));
        END IF;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO public.audit_log (user_id, user_email, action, entity_type, entity_id, old_data)
        VALUES (v_user_id, v_user_email, 'DELETE', TG_TABLE_NAME, OLD.id, to_jsonb(OLD));
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$;

-- Applica trigger audit su tutte le tabelle dati (non su profiles, settings, audit_log)
DO $$
DECLARE
    t text;
BEGIN
    FOR t IN SELECT unnest(ARRAY[
        'contacts','affiliations','members','payments','activities',
        'opportunities','calls','projects','events','results','documents','links'
    ])
    LOOP
        EXECUTE format(
            'CREATE TRIGGER audit_%s AFTER INSERT OR UPDATE OR DELETE ON public.%s FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();',
            t, t
        );
    END LOOP;
END;
$$;

-- ============================================================
-- OPTIMISTIC LOCKING: colonna version per prevenire sovrascritture
-- ============================================================
-- Aggiunge versione a tutte le tabelle dati per conflitti UPDATE concorrenti
DO $$
DECLARE
    t text;
BEGIN
    FOR t IN SELECT unnest(ARRAY[
        'contacts','affiliations','members','payments','activities',
        'opportunities','calls','projects','events','results','documents','links'
    ])
    LOOP
        EXECUTE format('ALTER TABLE public.%s ADD COLUMN IF NOT EXISTS version int NOT NULL DEFAULT 1;', t);
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_version ON public.%s(version);', t, t);
    END LOOP;
END;
$$;

-- ============================================================
-- IMPOSTAZIONI DEFAULT
-- ============================================================
INSERT INTO public.settings (key, value, description) VALUES
    ('member_categories', '["Socio ordinario","Socio sostenitore","Socio straordinario","Socio onorario","Organizzazione socia","Altro"]'::jsonb, 'Categorie soci modificabili dalle Impostazioni'),
    ('app_version', '"1.0.0"'::jsonb, 'Versione applicazione'),
    ('demo_mode', 'false'::jsonb, 'Modalità demo disabilitata in produzione'),
    ('max_file_size_mb', '50'::jsonb, 'Dimensione max file upload (limite Supabase Free)')
ON CONFLICT (key) DO NOTHING;

-- ============================================================
-- TRIGGER AUTO-CREAZIONE PROFILO (auth.users → public.profiles)
-- ============================================================
-- Da eseguire DOPO la migrazione schema (richiede SECURITY DEFINER per bypassare RLS iniziale)
-- NOTA: il ruolo e i privilegi non vengono mai desunti da raw_user_meta_data (dati utente).
-- Vengono assegnati esclusivamente dall'amministratore nella tabella public.profiles.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, role, can_finance, can_edit, can_admin, can_see, visible_fields, active)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
        'collaboratore'::user_role,          -- default sicuro, aggiornato solo dall'amministratore
        false,                               -- can_finance: assegnato solo dall'amministratore
        true,                                -- can_edit: default per tutti gli utenti attivi
        false,                               -- can_admin: assegnato solo dall'amministratore
        '{}',                                -- can_see: assegnato solo dall'amministratore
        '{}',                                -- visible_fields: assegnato solo dall'amministratore
        true
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- CUSTOM ACCESS TOKEN HOOK (JWT con ruolo e permessi per RLS)
-- ============================================================
-- Aggiunge app_metadata.role, can_finance, can_edit, can_admin al JWT
-- Configurare in Dashboard → Authentication → Hooks → Custom Access Token Hook
-- Legge esclusivamente da public.profiles (dati amministrativi, non modificabili dall'utente)
CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE
    claims jsonb := event->'claims';
    user_role text;
    can_fin boolean;
    can_ed boolean;
    can_adm boolean;
BEGIN
    -- Estrae ruolo e permessi dal profilo amministrativo (non da raw_user_meta_data)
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

-- ============================================================
-- COMMENTI PER DOCUMENTAZIONE
-- ============================================================
COMMENT ON SCHEMA public IS 'Schema CRM Fondazione Ampioraggio - migrazione da localStorage a PostgreSQL+RLS';
COMMENT ON TABLE public.profiles IS 'Profili utenti estesi (ruolo, permessi) - collegati a auth.users';
COMMENT ON TABLE public.audit_log IS 'Registro attività immutabile - append-only, solo Direttore legge';
COMMENT ON TABLE public.settings IS 'Configurazioni globali chiave-valore - solo Direttore';
COMMENT ON TABLE public.payments IS 'Quote e pagamenti - DATI SENSIBILI, accesso solo Direttore/Segreteria';
COMMENT ON COLUMN public.results.economic_impact IS 'SENSIBILE - visibile solo a Direttore e Segreteria';
COMMENT ON TABLE public.documents IS 'Documenti con controllo accesso per livello (Tutti/Segreteria/Direzione)';
COMMENT ON COLUMN public.documents.storage_path IS 'Path in Supabase Storage bucket crm-documents';
COMMENT ON TABLE public.links IS 'Collegamenti bidirezionali tra qualsiasi coppia di entità';
COMMENT ON VIEW public.results_public IS 'Vista risultati senza economic_impact per Collaboratori';
COMMENT ON VIEW public.users IS 'Alias compatibilità per codice legacy - mappa su profiles';
COMMENT ON FUNCTION public.handle_new_user IS 'Trigger: crea profilo automaticamente al primo login (invito Supabase). Ruolo default collaboratore, privilegi assegnati solo dall''amministratore.';
COMMENT ON FUNCTION public.custom_access_token_hook IS 'Hook JWT: aggiunge ruolo e permessi da public.profiles ad app_metadata per RLS';
COMMENT ON FUNCTION public.validate_affiliation_kinds IS 'Trigger: verifica che person_id sia una Persona e org_id un''Organizzazione (sostituisce CHECK con sottoquery non ammesse)';