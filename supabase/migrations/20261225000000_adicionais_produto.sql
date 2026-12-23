-- Adicionais do produto (açaí com granola, lanche com bacon). Dois marcadores no produto, sem tabela nova:
--   is_addon        = o produto é um adicional (granola, leite condensado); aparece como opção, com o próprio preço
--   accepts_addons  = o produto oferece os adicionais da empresa ao ser vendido
-- O preço da linha é calculado no servidor a partir do cadastro (nunca do navegador) e o nome dos adicionais entra na
-- descrição do item. Adicional não baixa estoque (isso pede ficha técnica); por isso um adicional não pode controlar
-- estoque: senão o saldo dele sumiria sem registro ao ser vendido como adicional.
-- Rollback: supabase/rollback/20261225000000_adicionais_produto.down.sql
begin;

alter table public.products add column is_addon boolean not null default false;
alter table public.products add column accepts_addons boolean not null default false;
-- um adicional não oferece adicionais
alter table public.products add constraint products_addon_not_accepts_addons check (not (is_addon and accepts_addons));
-- tracks_stock só muda por owner/admin (trigger products_guard_tracks_stock), então funcionário também não consegue virar um produto
-- com saldo em adicional por esta regra.
alter table public.products add constraint products_addon_no_stock_control check (not (is_addon and tracks_stock));
comment on column public.products.is_addon is 'true = produto é um adicional, oferecido como opção nos produtos que aceitam adicionais.';
comment on column public.products.accepts_addons is 'true = ao vender, oferece os adicionais (produtos com is_addon) da mesma empresa.';

-- O UPDATE em products é por coluna: sem este grant salvar o produto falharia com "permission denied" (como foi com show_in_catalog).
grant update (is_addon, accepts_addons) on public.products to authenticated;

commit;
