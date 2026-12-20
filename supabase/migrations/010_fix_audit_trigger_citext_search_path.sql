-- CRM FAR: corregge la risoluzione del tipo citext nel trigger di audit.
-- L'estensione citext è nello schema extensions; il search_path della funzione
-- era stato ristretto senza includerlo e impediva ogni INSERT/UPDATE/DELETE
-- che attivasse l'audit.
ALTER FUNCTION public.audit_trigger()
  SET search_path = pg_catalog, public, auth, extensions;
