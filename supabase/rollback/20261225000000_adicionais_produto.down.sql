-- Volta da 20261225000000_adicionais_produto: tira os dois marcadores do produto.
-- Atenção: linhas de venda já feitas com adicionais guardam o nome e o preço na própria linha e continuam como estão.
begin;

revoke update (is_addon, accepts_addons) on public.products from authenticated;
alter table public.products drop constraint if exists products_addon_not_accepts_addons;
alter table public.products drop constraint if exists products_addon_no_stock_control;
alter table public.products drop column if exists accepts_addons;
alter table public.products drop column if exists is_addon;

commit;
