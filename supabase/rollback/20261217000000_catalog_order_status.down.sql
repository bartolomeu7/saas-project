-- Volta da 20261217000000_catalog_order_status (a etapa de cada pedido é perdida; "visto" continua em seen_at).
begin;

drop trigger if exists catalog_orders_sync_seen on public.catalog_orders;
drop function if exists public.catalog_orders_sync_seen();
alter table public.catalog_orders drop column if exists status;

commit;
