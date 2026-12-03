-- Estadísticas globales del módulo. No reciben filtros del historial.
create or replace function public.get_consignaciones_stats()
returns table (
  total_today bigint,
  total_month bigint,
  transfer_count bigint,
  latest_amount bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with colombia as (
    select (now() at time zone 'America/Bogota')::date as today
  )
  select
    coalesce(sum(c.amount_cop) filter (
      where (coalesce(c.operation_at, c.received_at) at time zone 'America/Bogota')::date = colombia.today
    ), 0)::bigint as total_today,
    coalesce(sum(c.amount_cop) filter (
      where date_trunc('month', coalesce(c.operation_at, c.received_at) at time zone 'America/Bogota') = date_trunc('month', colombia.today)
    ), 0)::bigint as total_month,
    count(*)::bigint as transfer_count,
    (array_agg(c.amount_cop order by coalesce(c.operation_at, c.received_at) desc))[1]::bigint as latest_amount
  from public.consignaciones c
  cross join colombia;
$$;

revoke all on function public.get_consignaciones_stats() from public, anon, authenticated;
grant execute on function public.get_consignaciones_stats() to service_role;
