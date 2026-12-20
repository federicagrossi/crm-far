-- CRM FAR: allineamento vincoli e permessi delle policy.
-- Modifiche non distruttive; nessun record viene cancellato.

ALTER TABLE public.events ALTER COLUMN date_start DROP NOT NULL;
ALTER TABLE public.members ALTER COLUMN join_date DROP NOT NULL;
ALTER TABLE public.members ALTER COLUMN join_date DROP DEFAULT;

ALTER TABLE public.projects
  ALTER COLUMN progress TYPE numeric(5,2)
  USING progress::numeric(5,2);

-- Le policy delle tabelle esposte devono valere solo per utenti autenticati.
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND 'public' = ANY(roles)
  LOOP
    EXECUTE format('ALTER POLICY %I ON %I.%I TO authenticated',
      p.policyname, p.schemaname, p.tablename);
  END LOOP;
END $$;

-- I documenti rispettano il livello di accesso dichiarato nella scheda.
DROP POLICY IF EXISTS "crm_documents_authenticated_read" ON storage.objects;
CREATE POLICY "crm_documents_authenticated_read"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'crm-documents'
  AND EXISTS (
    SELECT 1
    FROM public.documents d
    JOIN public.profiles p ON p.id = auth.uid()
    WHERE d.storage_path = storage.objects.name
      AND p.active = true
      AND (
        d.access = 'Tutti'
        OR (d.access = 'Segreteria' AND p.role IN ('segreteria','direttore'))
        OR (d.access = 'Direzione' AND p.role = 'direttore')
      )
  )
);

NOTIFY pgrst, 'reload schema';
