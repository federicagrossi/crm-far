-- Applied to Supabase project far-crm.
-- Make the limited results view use the querying user's grants and RLS.
ALTER VIEW public.results_public SET (security_invoker = true);
