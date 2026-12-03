-- Corrige exclusivamente los privilegios utilizados por las Edge Functions.
-- Ejecutar después de las migraciones 001, 002 y 003.
-- No concede acceso a anon ni acceso directo a Vault.

grant usage on schema public to service_role;

-- requireOperator(): comprueba únicamente si el usuario está habilitado.
grant select (user_id, enabled) on table public.crispy_operators to service_role;

-- consignaciones-dashboard: historial; consignaciones-sync: inserción deduplicada.
grant select, insert on table public.consignaciones to service_role;

-- Ambas Functions leen el estado y sync lo actualiza al completar o registrar un error.
grant select, update on table public.consignaciones_sync_state to service_role;

-- RPC utilizadas exclusivamente desde el cliente administrativo de las Functions.
grant execute on function public.get_consignaciones_stats() to service_role;
grant execute on function public.get_gmail_refresh_token(text) to service_role;

-- Asegura que ningún cliente público pueda modificar datos financieros o el estado.
revoke all on table public.crispy_operators from anon;
revoke all on table public.consignaciones from anon;
revoke all on table public.consignaciones_sync_state from anon;
revoke all on function public.get_consignaciones_stats() from anon, authenticated;
revoke all on function public.get_gmail_refresh_token(text) from anon, authenticated;

-- RLS permanece activo; service_role se utiliza solamente dentro de las Edge Functions.
alter table public.crispy_operators enable row level security;
alter table public.consignaciones enable row level security;
alter table public.consignaciones_sync_state enable row level security;
