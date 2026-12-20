-- CRM FAR: allinea i permessi di eliminazione ai ruoli operativi.
-- Segreteria e Direzione possono eliminare le schede operative; i pagamenti
-- restano limitati a chi dispone dei permessi finanziari o alla Direzione.
ALTER POLICY activities_delete ON public.activities
  USING (private.can_edit_data());
ALTER POLICY affiliations_delete ON public.affiliations
  USING (private.can_edit_data());
ALTER POLICY contacts_delete ON public.contacts
  USING (private.can_edit_data());
ALTER POLICY events_delete ON public.events
  USING (private.can_edit_data());
ALTER POLICY links_delete ON public.links
  USING (private.can_edit_data());
ALTER POLICY members_delete ON public.members
  USING (private.can_edit_data());
ALTER POLICY opportunities_delete ON public.opportunities
  USING (private.can_edit_data());
ALTER POLICY calls_delete ON public.calls
  USING (private.can_edit_data());
ALTER POLICY projects_delete ON public.projects
  USING (private.can_edit_data());
ALTER POLICY results_delete ON public.results
  USING (private.can_edit_data());
ALTER POLICY payments_delete ON public.payments
  USING (private.can_finance() OR is_direttore());
ALTER POLICY documents_delete ON public.documents
  USING (
    private.can_edit_data()
    AND (
      access = 'Tutti'::public.access_level
      OR (access = 'Segreteria'::public.access_level AND is_segreteria_or_above())
      OR (access = 'Direzione'::public.access_level AND is_direttore())
    )
  );
