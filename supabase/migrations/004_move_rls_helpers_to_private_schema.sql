-- Applied to Supabase project far-crm.
-- Keep RLS helper functions out of the exposed public API schema.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

ALTER FUNCTION public.current_user_role() SET SCHEMA private;
ALTER FUNCTION public.can_admin() SET SCHEMA private;
ALTER FUNCTION public.can_edit_data() SET SCHEMA private;
ALTER FUNCTION public.can_finance() SET SCHEMA private;

REVOKE ALL ON FUNCTION private.current_user_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_edit_data() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_finance() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_edit_data() TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_finance() TO authenticated;
