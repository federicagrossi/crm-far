-- Applied to Supabase project far-crm.
-- Keep extension objects out of the exposed public schema.
ALTER EXTENSION citext SET SCHEMA extensions;
ALTER EXTENSION pg_trgm SET SCHEMA extensions;
