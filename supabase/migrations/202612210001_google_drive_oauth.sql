-- Google Drive OAuth support tables. Applied to production on 21 December 2026.
create table if not exists public.google_drive_oauth_states (
  state_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists google_drive_oauth_states_expires_at_idx
  on public.google_drive_oauth_states (expires_at);
create table if not exists public.google_drive_connections (
  id smallint primary key default 1 check (id = 1),
  account_email text not null,
  refresh_token_ciphertext text not null,
  refresh_token_iv text not null,
  scopes text[] not null default '{}',
  connected_by uuid references auth.users(id) on delete set null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.google_drive_oauth_states enable row level security;
alter table public.google_drive_connections enable row level security;
revoke all on table public.google_drive_oauth_states from anon, authenticated;
revoke all on table public.google_drive_connections from anon, authenticated;
grant all on table public.google_drive_oauth_states to service_role;
grant all on table public.google_drive_connections to service_role;
comment on table public.google_drive_oauth_states is
  'Stati OAuth monouso per il collegamento Google Drive; accessibili solo dal backend service role.';
comment on table public.google_drive_connections is
  'Connessione Google Drive della Fondazione; refresh token cifrato lato Edge Function, accessibile solo dal backend service role.';
