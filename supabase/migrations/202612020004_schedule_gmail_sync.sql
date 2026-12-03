-- Sincronización autónoma cada 5 minutos mediante Supabase Cron + pg_net.
-- Requisitos previos en Dashboard > Database > Extensions: pg_cron y pg_net habilitados.
-- Antes de programar, guarde en Vault estos secretos (no los pegue en este archivo):
--   project_url = https://hbbehwkzzzofsagpweie.supabase.co
--   crispy_cron_sync_secret = el mismo valor aleatorio de Edge Function Secret CRON_SYNC_SECRET

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.invoke_crispy_gmail_sync()
returns bigint
language plpgsql
security definer
set search_path = public, vault, net
as $$
declare request_id bigint;
begin
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url' order by created_at desc limit 1)
      || '/functions/v1/consignaciones-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'crispy_cron_sync_secret' order by created_at desc limit 1)
    ),
    body := jsonb_build_object('source', 'supabase-cron', 'at', now()),
    timeout_milliseconds := 15000
  ) into request_id;
  if request_id is null then raise exception 'No fue posible encolar la sincronización'; end if;
  return request_id;
end;
$$;

revoke all on function public.invoke_crispy_gmail_sync() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'crispy-gmail-sync-every-5-minutes';
select cron.schedule(
  'crispy-gmail-sync-every-5-minutes',
  '*/5 * * * *',
  $$select public.invoke_crispy_gmail_sync();$$
);
