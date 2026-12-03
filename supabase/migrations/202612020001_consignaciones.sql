-- CONSIGNACIONES: ejecutar en Supabase SQL Editor antes de desplegar las Functions.
-- No contiene tokens, contraseñas ni claves.

create table if not exists public.crispy_operators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.crispy_operators enable row level security;
drop policy if exists "operators read own record" on public.crispy_operators;
create policy "operators read own record" on public.crispy_operators
  for select to authenticated using (user_id = auth.uid());

create table if not exists public.consignaciones (
  id uuid primary key default gen_random_uuid(),
  gmail_message_id text not null unique,
  gmail_thread_id text,
  bank_reference text,
  sender_name text,
  amount_cop bigint not null check (amount_cop > 0),
  received_at timestamptz not null,
  gmail_internal_date timestamptz not null,
  raw_from text not null,
  created_at timestamptz not null default now()
);

create index if not exists consignaciones_received_at_idx on public.consignaciones(received_at desc);
create index if not exists consignaciones_reference_idx on public.consignaciones(bank_reference);
alter table public.consignaciones enable row level security;

drop policy if exists "enabled operators read consignaciones" on public.consignaciones;
create policy "enabled operators read consignaciones" on public.consignaciones
  for select to authenticated
  using (exists (select 1 from public.crispy_operators o where o.user_id = auth.uid() and o.enabled));

-- Solo el service role usado dentro de Edge Functions inserta o modifica datos.
revoke insert, update, delete on public.consignaciones from anon, authenticated;

create table if not exists public.consignaciones_sync_state (
  id boolean primary key default true check (id),
  last_sync_at timestamptz,
  last_error text,
  last_gmail_history_id text,
  updated_at timestamptz not null default now()
);
insert into public.consignaciones_sync_state(id) values (true) on conflict do nothing;
alter table public.consignaciones_sync_state enable row level security;
drop policy if exists "enabled operators read sync state" on public.consignaciones_sync_state;
create policy "enabled operators read sync state" on public.consignaciones_sync_state
  for select to authenticated
  using (exists (select 1 from public.crispy_operators o where o.user_id = auth.uid() and o.enabled));

-- Usa el mismo nombre configurado al guardar el token con store_gmail_refresh_token.
-- Si tu función existente usa otro nombre, cambia SOLO este valor o define
-- GMAIL_REFRESH_TOKEN_VAULT_NAME en los secretos de la Edge Function.
create or replace function public.get_gmail_refresh_token(vault_secret_name text default 'gmail_refresh_token')
returns text
language plpgsql
security definer
set search_path = public, vault
as $$
declare token text;
begin
  select decrypted_secret into token
  from vault.decrypted_secrets
  where name = vault_secret_name
  order by created_at desc
  limit 1;
  return token;
end;
$$;

revoke all on function public.get_gmail_refresh_token(text) from public, anon, authenticated;
grant execute on function public.get_gmail_refresh_token(text) to service_role;

-- Después de crear un usuario en Supabase Auth, autorízalo con su UUID:
-- insert into public.crispy_operators(user_id) values ('UUID_DEL_USUARIO');
