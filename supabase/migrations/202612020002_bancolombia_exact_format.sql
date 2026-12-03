-- Campos que realmente aparecen en la notificación de Bancolombia.
alter table public.consignaciones
  add column if not exists recipient_account_last4 text,
  add column if not exists payment_key text,
  add column if not exists operation_at timestamptz;

create index if not exists consignaciones_operation_at_idx on public.consignaciones(operation_at desc);
