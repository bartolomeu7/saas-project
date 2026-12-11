-- Desfaz 20261214000000_public_catalog. APAGA pedidos do catálogo, fotos de produto e a configuração: faça backup antes.
begin;
drop function if exists public.save_catalog_settings(boolean, text, text, text, numeric, jsonb);
drop function if exists public.public_catalog_order(text, jsonb, text, text, jsonb, uuid, text, boolean, text);
drop function if exists public.public_catalog_photo(text, uuid);
drop function if exists public.public_catalog_info(text);
drop function if exists public.catalog_open_settings(text);
drop table if exists public.catalog_order_items;
drop table if exists public.catalog_orders;
drop table if exists public.product_photos;
drop table if exists public.catalog_delivery_neighborhoods;
drop table if exists public.catalog_settings;
alter table public.products drop column if exists show_in_catalog;
commit;
