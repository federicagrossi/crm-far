-- Post-migration hardening applied to Supabase project far-crm.
-- Keep this file in sync with the production migration history.
-- Applied after 20261220145145_initial_crm_schema.

REVOKE ALL ON FUNCTION public.audit_trigger() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_edit_data() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_finance() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_edit_data() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_finance() TO authenticated;

ALTER FUNCTION public.handle_new_user() SET search_path = pg_catalog, public, auth;
ALTER FUNCTION public.has_role(public.user_role) SET search_path = pg_catalog, public, auth;
ALTER FUNCTION public.is_direttore() SET search_path = pg_catalog, public, auth;
ALTER FUNCTION public.is_segreteria_or_above() SET search_path = pg_catalog, public, auth;
ALTER FUNCTION public.set_updated_at() SET search_path = pg_catalog, public, auth;
ALTER FUNCTION public.validate_affiliation_kinds() SET search_path = pg_catalog, public, auth;

ALTER FUNCTION public.custom_access_token_hook(jsonb) SET search_path = pg_catalog, public, auth;
REVOKE ALL ON FUNCTION public.custom_access_token_hook(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;
