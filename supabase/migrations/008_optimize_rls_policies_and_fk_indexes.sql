-- CRM FAR: semplificazione policy RLS e indici per chiavi esterne.
-- Tutte le policy di lettura generiche sono già limitate a authenticated.

ALTER POLICY activities_auth_read ON public.activities USING (true);
ALTER POLICY affiliations_auth_read ON public.affiliations USING (true);
ALTER POLICY calls_auth_read ON public.calls USING (true);
ALTER POLICY contacts_auth_read ON public.contacts USING (true);
ALTER POLICY events_auth_read ON public.events USING (true);
ALTER POLICY links_auth_read ON public.links USING (true);
ALTER POLICY members_auth_read ON public.members USING (true);
ALTER POLICY opportunities_auth_read ON public.opportunities USING (true);
ALTER POLICY projects_auth_read ON public.projects USING (true);

ALTER POLICY documents_select ON public.documents USING (
  (access = 'Tutti'::public.access_level)
  OR ((access = 'Segreteria'::public.access_level) AND is_segreteria_or_above())
  OR ((access = 'Direzione'::public.access_level) AND is_direttore())
);

ALTER POLICY profiles_self_read ON public.profiles USING (
  (id = (SELECT auth.uid())) OR is_direttore()
);

DROP POLICY IF EXISTS profiles_admin_write ON public.profiles;
CREATE POLICY profiles_admin_insert ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (is_direttore());
CREATE POLICY profiles_admin_update ON public.profiles
  FOR UPDATE TO authenticated USING (is_direttore()) WITH CHECK (is_direttore());
CREATE POLICY profiles_admin_delete ON public.profiles
  FOR DELETE TO authenticated USING (is_direttore());

DROP POLICY IF EXISTS settings_admin_write ON public.settings;
CREATE POLICY settings_admin_insert ON public.settings
  FOR INSERT TO authenticated WITH CHECK (is_direttore());
CREATE POLICY settings_admin_update ON public.settings
  FOR UPDATE TO authenticated USING (is_direttore()) WITH CHECK (is_direttore());
CREATE POLICY settings_admin_delete ON public.settings
  FOR DELETE TO authenticated USING (is_direttore());

CREATE INDEX IF NOT EXISTS idx_activities_created_by ON public.activities(created_by);
CREATE INDEX IF NOT EXISTS idx_activities_organization_id ON public.activities(organization_id);
CREATE INDEX IF NOT EXISTS idx_activities_proposed_by_member_id ON public.activities(proposed_by_member_id);
CREATE INDEX IF NOT EXISTS idx_affiliations_created_by ON public.affiliations(created_by);
CREATE INDEX IF NOT EXISTS idx_calls_created_by ON public.calls(created_by);
CREATE INDEX IF NOT EXISTS idx_contacts_created_by ON public.contacts(created_by);
CREATE INDEX IF NOT EXISTS idx_documents_created_by ON public.documents(created_by);
CREATE INDEX IF NOT EXISTS idx_events_created_by ON public.events(created_by);
CREATE INDEX IF NOT EXISTS idx_links_created_by ON public.links(created_by);
CREATE INDEX IF NOT EXISTS idx_members_created_by ON public.members(created_by);
CREATE INDEX IF NOT EXISTS idx_opportunities_created_by ON public.opportunities(created_by);
CREATE INDEX IF NOT EXISTS idx_payments_created_by ON public.payments(created_by);
CREATE INDEX IF NOT EXISTS idx_projects_created_by ON public.projects(created_by);
CREATE INDEX IF NOT EXISTS idx_results_created_by ON public.results(created_by);
CREATE INDEX IF NOT EXISTS idx_settings_updated_by ON public.settings(updated_by);

NOTIFY pgrst, 'reload schema';
