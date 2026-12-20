-- CRM FAR: allineamento schema applicativo, UUID, allegati e privilegi minimi.
-- Nessun dato esistente viene cancellato o riscritto.

ALTER TABLE public.activities
  ADD COLUMN IF NOT EXISTS people jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS orgs jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS members jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS participating_members jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS contributing_members jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS proposed_by_member_id uuid REFERENCES public.members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS contribution_type public.member_contribution_type,
  ADD COLUMN IF NOT EXISTS next_step text,
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS notes text;

-- Bucket privato per documenti e allegati del CRM (limite tecnico 50 MB/file).
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('crm-documents', 'crm-documents', false, 52428800)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 52428800;

DROP POLICY IF EXISTS "crm_documents_authenticated_read" ON storage.objects;
CREATE POLICY "crm_documents_authenticated_read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'crm-documents'
  AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.active = true)
);

DROP POLICY IF EXISTS "crm_documents_edit_insert" ON storage.objects;
CREATE POLICY "crm_documents_edit_insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'crm-documents' AND private.can_edit_data());

DROP POLICY IF EXISTS "crm_documents_edit_update" ON storage.objects;
CREATE POLICY "crm_documents_edit_update"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'crm-documents' AND private.can_edit_data())
WITH CHECK (bucket_id = 'crm-documents' AND private.can_edit_data());

DROP POLICY IF EXISTS "crm_documents_edit_delete" ON storage.objects;
CREATE POLICY "crm_documents_edit_delete"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'crm-documents' AND private.can_edit_data());

-- Elimina i privilegi eccessivi concessi in precedenza, mantenendo solo quelli necessari.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM authenticated;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.contacts, public.affiliations, public.members, public.payments,
  public.activities, public.opportunities, public.calls, public.projects,
  public.events, public.results, public.documents, public.links
TO authenticated;

GRANT SELECT ON public.profiles, public.audit_log, public.settings, public.results_public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

NOTIFY pgrst, 'reload schema';
