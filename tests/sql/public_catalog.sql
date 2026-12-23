-- =============================================================================
-- Bateria SQL — catálogo público (20261214000000_public_catalog + 20261216000000_catalog_look + 20261217000000_catalog_order_status). Rodar em uma CÓPIA do banco. Transação que termina em
-- erro proposital (RESULT: ...): nada persiste.
-- Empresa A: catálogo com 2 produtos visíveis, 1 oculto, 1 inativo, 1 sem preço. Empresa B: produto alheio.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('cacacaca-0000-0000-0000-000000000001', 'ct_owner', 'CT Dono', 'ct-owner@example.invalid', 'user', 'active'),
  ('cacacaca-0000-0000-0000-000000000002', 'ct_func', 'CT Func', 'ct-func@example.invalid', 'user', 'active'),
  ('cacacaca-0000-0000-0000-000000000003', 'ct_outro', 'CT Outro', 'ct-outro@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('cacacaca-1000-0000-0000-00000000000a', '[CTTEST] Padaria', 'other', 'active'),
  ('cacacaca-1000-0000-0000-00000000000b', '[CTTEST] B', 'other', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('cacacaca-1000-0000-0000-00000000000a', 'cacacaca-0000-0000-0000-000000000001', 'owner'),
  ('cacacaca-1000-0000-0000-00000000000a', 'cacacaca-0000-0000-0000-000000000002', 'employee'),
  ('cacacaca-1000-0000-0000-00000000000b', 'cacacaca-0000-0000-0000-000000000003', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  select c, (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual'
    from unnest(array['cacacaca-1000-0000-0000-00000000000a', 'cacacaca-1000-0000-0000-00000000000b']::uuid[]) c;
insert into public.products (id, company_id, name, sale_price, status) values
  ('cacacaca-2000-0000-0000-000000000001', 'cacacaca-1000-0000-0000-00000000000a', 'CT Bolo', 25.50, 'active'),
  ('cacacaca-2000-0000-0000-000000000002', 'cacacaca-1000-0000-0000-00000000000a', 'CT Pao', 1.25, 'active'),
  ('cacacaca-2000-0000-0000-000000000003', 'cacacaca-1000-0000-0000-00000000000a', 'CT Oculto', 10, 'active'),
  ('cacacaca-2000-0000-0000-000000000004', 'cacacaca-1000-0000-0000-00000000000a', 'CT Inativo', 10, 'inactive'),
  ('cacacaca-2000-0000-0000-000000000005', 'cacacaca-1000-0000-0000-00000000000a', 'CT Sem preco', 0, 'active'),
  ('cacacaca-2000-0000-0000-00000000000b', 'cacacaca-1000-0000-0000-00000000000b', 'CT Alheio', 99, 'active');
update public.products set show_in_catalog = false where id = 'cacacaca-2000-0000-0000-000000000003';

create temp table r (n serial, label text, ok boolean, got text);
grant all on r to authenticated, anon, service_role;
grant all on sequence r_n_seq to authenticated, anon, service_role;
create or replace function pg_temp.chk(l text, q text, e text) returns void language plpgsql as $$
declare v text; got text;
begin
  begin execute q into v; got := 'OK=' || coalesce(v, 'null');
  exception when others then got := 'ERR=' || sqlerrm; end;
  insert into r(label, got, ok) values (l, left(got, 220), case when e like 'ERR=%' then got like 'ERR=%' and position(substr(e, 5) in got) > 0 else got = e end);
end $$;

create or replace function pg_temp.salvar(on_ boolean, slug text, wa text, tipo text, valor numeric, bairros text) returns text language plpgsql as $$
begin return (public.save_catalog_settings(on_, slug, wa, tipo, valor, bairros::jsonb)).slug; end $$;
create or replace function pg_temp.item(n text, q text) returns jsonb language sql as $$
  select jsonb_build_object('product_id', 'cacacaca-2000-0000-0000-00000000000' || n, 'quantity', q) $$;
-- pedido; devolve "ok numero total taxa" ou o código de erro
create or replace function pg_temp.pedir(itens jsonb, bairro uuid default null, fone text default '(11) 98888-7777', consent boolean default true, ip text default null, pag text default 'pix', slug text default 'padaria-ct', rua text default 'Rua A')
returns text language plpgsql security definer as $$
declare x jsonb;
begin
  x := public.public_catalog_order(slug, itens, 'Maria  da Silva', fone, jsonb_build_object('street', rua, 'number', '10', 'neighborhood', 'Centro'), bairro, pag, consent, ip);
  if (x ->> 'ok')::boolean then return 'ok ' || (x ->> 'number') || ' ' || (x ->> 'total') || ' ' || (x ->> 'delivery_fee'); end if;
  return x ->> 'code';
end $$;
create or replace function pg_temp.info() returns text language sql security definer as $$
  select coalesce((select string_agg(p ->> 'name', ',') from jsonb_array_elements(public.public_catalog_info('padaria-ct') -> 'products') p), '-') $$;
create or replace function pg_temp.bairro() returns uuid language sql security definer as $$
  select id from public.catalog_delivery_neighborhoods where company_id = 'cacacaca-1000-0000-0000-00000000000a' limit 1 $$;
create or replace function pg_temp.como(quem int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', (array['ct_owner', 'ct_func', 'ct_outro'])[quem])::text, true);
end $$;

-- ---------------------------------------------------------------- empresa sem configuração não aparece
select pg_temp.chk('sem configuracao: info nula', $q$select coalesce(public.public_catalog_info('padaria-ct')::text, 'nulo')$q$, 'OK=nulo');
select pg_temp.chk('sem configuracao: pedido fechado', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1')))$q$, 'OK=closed');

-- ---------------------------------------------------------------- configuração (dono)
set local role authenticated;
select pg_temp.como(2);
select pg_temp.chk('funcionario nao configura', $q$select pg_temp.salvar(true, 'padaria-ct', '', 'disabled', 0, '[]')$q$, 'ERR=Apenas o proprietário');
select pg_temp.como(1);
select pg_temp.chk('endereco invalido', $q$select pg_temp.salvar(true, 'Padaria CT!', '', 'disabled', 0, '[]')$q$, 'ERR=Endereço');
select pg_temp.chk('whatsapp invalido', $q$select pg_temp.salvar(true, 'padaria-ct', '123', 'disabled', 0, '[]')$q$, 'ERR=WhatsApp');
select pg_temp.chk('bairro sem lista', $q$select pg_temp.salvar(true, 'padaria-ct', '', 'by_neighborhood', 0, '[]')$q$, 'ERR=pelo menos um bairro');
select pg_temp.chk('bairro repetido', $q$select pg_temp.salvar(true, 'padaria-ct', '', 'by_neighborhood', 0, '[{"name":"Centro","fee":"5"},{"name":"centro","fee":"6"}]')$q$, 'ERR=repetido');
select pg_temp.chk('dono salva taxa fixa', $q$select pg_temp.salvar(true, 'padaria-ct', '(11) 97777-6666', 'fixed', 7.5, '[]')$q$, 'OK=padaria-ct');
select pg_temp.como(3);
select pg_temp.chk('outra empresa nao usa o mesmo endereco', $q$select pg_temp.salvar(true, 'padaria-ct', '', 'disabled', 0, '[]')$q$, 'ERR=já está em uso');
select pg_temp.chk('outra empresa nao ve a configuracao', $q$select count(*)::text from public.catalog_settings$q$, 'OK=0');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

select pg_temp.chk('so aparecem os visiveis, ativos e com preco', $q$select pg_temp.info()$q$, 'OK=CT Bolo,CT Pao');

-- ---------------------------------------------------------------- pedidos
select pg_temp.chk('carrinho vazio', $q$select pg_temp.pedir('[]')$q$, 'OK=empty');
select pg_temp.chk('quantidade invalida', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '0')))$q$, 'OK=invalid');
select pg_temp.chk('produto oculto', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('3', '1')))$q$, 'OK=product_unavailable');
select pg_temp.chk('produto de outra empresa', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('b', '1')))$q$, 'OK=product_unavailable');
select pg_temp.chk('sem aceite', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1')), consent => false)$q$, 'OK=consent');
select pg_temp.chk('telefone invalido', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1')), fone => '99')$q$, 'OK=invalid');
select pg_temp.chk('sem rua', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1')), rua => '')$q$, 'OK=invalid');
select pg_temp.chk('pagamento desconhecido', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1')), pag => 'boleto')$q$, 'OK=invalid');
select pg_temp.chk('pedido com linhas repetidas e taxa fixa', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1'), pg_temp.item('2', '4'), pg_temp.item('1', '1')))$q$, 'OK=ok 1 63.50 7.50');
select pg_temp.chk('itens gravados com preco do cadastro', $q$select string_agg(quantity || 'x' || name || '@' || unit_price, ' ' order by name) from public.catalog_order_items where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK=2xCT Bolo@25.50 4xCT Pao@1.25');
select pg_temp.chk('origem e telefone normalizado', $q$select source || ' ' || customer_phone || ' ' || customer_name from public.catalog_orders where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK=catalog_public 5511988887777 Maria da Silva');
select pg_temp.chk('numero segue a sequencia', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('2', '1')))$q$, 'OK=ok 2 8.75 7.50');

-- ---------------------------------------------------------------- limites
select pg_temp.chk('limite por telefone', $q$select string_agg(pg_temp.pedir(jsonb_build_array(pg_temp.item('2', '1'))), '|') from generate_series(1, 4)$q$, 'OK=ok 3 8.75 7.50|ok 4 8.75 7.50|ok 5 8.75 7.50|rate_limit');
select pg_temp.chk('limite por conexao', $q$select string_agg(left(pg_temp.pedir(jsonb_build_array(pg_temp.item('2', '1')), fone => '1197000000' || g, ip => repeat('a', 64)), 2), '|' order by g) from generate_series(1, 6) g$q$, 'OK=ok|ok|ok|ok|ok|ra');

-- ---------------------------------------------------------------- taxa por bairro e desativada
set local role authenticated;
select pg_temp.como(1);
select pg_temp.chk('dono salva taxa por bairro', $q$select pg_temp.salvar(true, 'padaria-ct', '', 'by_neighborhood', 0, '[{"name":"Vila Nova","fee":"12.00"}]')$q$, 'OK=padaria-ct');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('bairro nao escolhido', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1')), fone => '11966660000')$q$, 'OK=neighborhood');
select pg_temp.chk('taxa do bairro', $q$select split_part(pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1')), bairro => pg_temp.bairro(), fone => '11966660000'), ' ', 4)$q$, 'OK=12.00');
update public.catalog_settings set delivery_fee_type = 'disabled' where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('taxa desativada', $q$select split_part(pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1')), fone => '11955550000'), ' ', 4)$q$, 'OK=0.00');

-- ---------------------------------------------------------------- isolamento e permissões
set local role authenticated;
select pg_temp.como(2);
select pg_temp.chk('funcionario ve os pedidos', $q$select (count(*) > 0)::text from public.catalog_orders$q$, 'OK=true');
select pg_temp.chk('funcionario marca como visto', $q$with u as (update public.catalog_orders set seen_at = now() where number = 1 returning 1) select count(*)::text from u$q$, 'OK=1');
select pg_temp.chk('equipe nao altera o valor', $q$with u as (update public.catalog_orders set total = 0 where number = 1 returning 1) select count(*)::text from u$q$, 'ERR=permission denied');
select pg_temp.chk('equipe nao executa a funcao publica', $q$select public.public_catalog_info('padaria-ct')::text$q$, 'ERR=permission denied');
select pg_temp.chk('foto do proprio produto', $q$with i as (insert into public.product_photos (product_id, company_id, content_type, data_base64) values ('cacacaca-2000-0000-0000-000000000001', 'cacacaca-1000-0000-0000-00000000000a', 'image/jpeg', repeat('A', 200)) returning 1) select count(*)::text from i$q$, 'OK=1');
select pg_temp.chk('foto em produto alheio barrada', $q$insert into public.product_photos (product_id, company_id, content_type, data_base64) values ('cacacaca-2000-0000-0000-00000000000b', 'cacacaca-1000-0000-0000-00000000000a', 'image/jpeg', repeat('A', 200)) returning '1'$q$, 'ERR=row-level security');
select pg_temp.como(3);
select pg_temp.chk('outra empresa nao ve pedidos', $q$select count(*)::text from public.catalog_orders$q$, 'OK=0');
select pg_temp.chk('outra empresa nao ve itens', $q$select count(*)::text from public.catalog_order_items$q$, 'OK=0');
select pg_temp.chk('outra empresa nao ve a foto', $q$select count(*)::text from public.product_photos$q$, 'OK=0');
reset role;
set local role anon;
select pg_temp.chk('visitante nao le pedidos', $q$select count(*)::text from public.catalog_orders$q$, 'ERR=permission denied');
select pg_temp.chk('visitante nao executa o pedido direto', $q$select public.public_catalog_order('padaria-ct', '[]', 'x', 'y', '{}', null, 'pix', true, null)::text$q$, 'ERR=permission denied');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('foto publica do produto', $q$select content_type from public.public_catalog_photo('padaria-ct', 'cacacaca-2000-0000-0000-000000000001')$q$, 'OK=image/jpeg');

-- ---------------------------------------------------------------- etapa do pedido (20261217000000_catalog_order_status)
select pg_temp.chk('nao visto = novo', $q$select count(*)::text from public.catalog_orders where (status = 'novo') <> (seen_at is null)$q$, 'OK=0');
select pg_temp.chk('visto antigo vira visto', $q$select status from public.catalog_orders where number = 1 and company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK=visto');
set local role authenticated;
select pg_temp.como(2);
select pg_temp.chk('funcionario avanca a etapa', $q$with u as (update public.catalog_orders set status = 'em_producao' where number = 1 and status = 'visto' returning status) select status from u$q$, 'OK=em_producao');
select pg_temp.chk('sair de novo marca como visto', $q$with u as (update public.catalog_orders set status = 'pronto' where number = 2 returning seen_at) select (seen_at is not null)::text from u$q$, 'OK=true');
select pg_temp.chk('nao volta para novo', $q$with u as (update public.catalog_orders set status = 'novo' where number = 2 returning status) select status from u$q$, 'OK=visto');
select pg_temp.chk('etapa invalida', $q$update public.catalog_orders set status = 'cancelado' where number = 1$q$, 'ERR=catalog_orders_status_check');
select pg_temp.chk('nao muda o total', $q$update public.catalog_orders set total = 0 where number = 1$q$, 'ERR=permission denied');
select pg_temp.como(3);
select pg_temp.chk('outra empresa nao muda etapa', $q$with u as (update public.catalog_orders set status = 'concluido' returning 1) select count(*)::text from u$q$, 'OK=0');
set local role anon;
select pg_temp.chk('visitante nao muda etapa', $q$update public.catalog_orders set status = 'concluido'$q$, 'ERR=permission denied');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- ---------------------------------------------------------------- aparência: cor, logo, ramo e categoria
insert into public.company_logos (company_id, content_type, size_bytes, data_base64)
  values ('cacacaca-1000-0000-0000-00000000000a', 'image/png', 150, repeat('A', 200));
insert into public.product_categories (id, company_id, name) values ('cacacaca-3000-0000-0000-000000000001', 'cacacaca-1000-0000-0000-00000000000a', 'Bebidas');
update public.products set category_id = 'cacacaca-3000-0000-0000-000000000001' where id = 'cacacaca-2000-0000-0000-000000000002';
update public.companies set niche = 'lanchonete' where id = 'cacacaca-1000-0000-0000-00000000000a';
set local role authenticated;
select pg_temp.como(1);
select pg_temp.chk('cor invalida', $q$select (public.save_catalog_settings(true, 'padaria-ct', '', 'disabled', 0, '[]', 'red')).slug$q$, 'ERR=Cor de fundo');
select pg_temp.chk('salva a cor', $q$select (public.save_catalog_settings(true, 'padaria-ct', '', 'disabled', 0, '[]', '#2b0f18')).background_color$q$, 'OK=#2b0f18');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('catalogo informa cor, ramo, logo e categoria', $q$select (i ->> 'background') || ' ' || (i -> 'company' ->> 'niche') || ' ' || (i -> 'company' ->> 'logo' is not null)::text || ' ' ||
  (select p ->> 'category' from jsonb_array_elements(i -> 'products') p where p ->> 'name' = 'CT Pao') from public.public_catalog_info('padaria-ct') i$q$, 'OK=#2b0f18 lanchonete true Bebidas');
select pg_temp.chk('logo publica', $q$select content_type from public.public_catalog_logo('padaria-ct')$q$, 'OK=image/png');
set local role anon;
select pg_temp.chk('visitante nao executa a logo direto', $q$select content_type from public.public_catalog_logo('padaria-ct')$q$, 'ERR=permission denied');
reset role;
set local role authenticated;
select pg_temp.como(1);
select pg_temp.chk('salvar sem cor', $q$select pg_temp.salvar(true, 'padaria-ct', '', 'disabled', 0, '[]')$q$, 'OK=padaria-ct');
select pg_temp.chk('sem cor volta ao padrao', $q$select coalesce((select background_color from public.catalog_settings), 'nulo')$q$, 'OK=nulo');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- ---------------------------------------------------------------- observação por item (20261224000000_observacao_por_item)
create or replace function pg_temp.item_n(n text, q text, nota text) returns jsonb language sql as $$
  select jsonb_build_object('product_id', 'cacacaca-2000-0000-0000-00000000000' || n, 'quantity', q, 'note', nota) $$;
create or replace function pg_temp.notas(num int) returns text language sql security definer as $$
  select coalesce(string_agg(i.quantity || 'x' || i.name || ':' || coalesce(i.note, '-'), '|' order by i.name, i.note), 'nenhum')
    from public.catalog_order_items i join public.catalog_orders o on o.id = i.order_id
   where o.company_id = 'cacacaca-1000-0000-0000-00000000000a' and o.number = num $$;
create or replace function pg_temp.ultimo() returns int language sql security definer as $$
  select max(number) from public.catalog_orders where company_id = 'cacacaca-1000-0000-0000-00000000000a' $$;
select pg_temp.chk('pedido com observacao', $q$select split_part(pg_temp.pedir(jsonb_build_array(pg_temp.item_n('1', '2', '  sem   cebola' || chr(10) || 'bem gelado ')), fone => '11933330001'), ' ', 1)$q$, 'OK=ok');
select pg_temp.chk('observacao gravada e limpa', $q$select pg_temp.notas(pg_temp.ultimo())$q$, 'OK=2xCT Bolo:sem cebola bem gelado');
select pg_temp.chk('mesma observacao junta as linhas', $q$select split_part(pg_temp.pedir(jsonb_build_array(pg_temp.item_n('2', '1', 'sem sal'), pg_temp.item_n('2', '2', 'sem sal')), fone => '11933330002'), ' ', 1) || ' ' || pg_temp.notas(pg_temp.ultimo())$q$, 'OK=ok 3xCT Pao:sem sal');
select pg_temp.chk('observacoes diferentes ficam separadas', $q$select split_part(pg_temp.pedir(jsonb_build_array(pg_temp.item_n('1', '1', 'sem cebola'), pg_temp.item_n('1', '1', 'com cebola')), fone => '11933330003'), ' ', 1) || ' ' || pg_temp.notas(pg_temp.ultimo())$q$, 'OK=ok 1xCT Bolo:com cebola|1xCT Bolo:sem cebola');
select pg_temp.chk('sem observacao segue igual (e junta como antes)', $q$select split_part(pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1'), pg_temp.item('1', '2')), fone => '11933330004'), ' ', 1) || ' ' || pg_temp.notas(pg_temp.ultimo())$q$, 'OK=ok 3xCT Bolo:-');
select pg_temp.chk('observacao so com espacos vira nula', $q$select split_part(pg_temp.pedir(jsonb_build_array(pg_temp.item_n('2', '1', '   ')), fone => '11933330005'), ' ', 1) || ' ' || pg_temp.notas(pg_temp.ultimo())$q$, 'OK=ok 1xCT Pao:-');
select pg_temp.chk('observacao com 121 caracteres e recusada', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_n('1', '1', repeat('a', 121))), fone => '11933330006')$q$, 'OK=invalid');
select pg_temp.chk('observacao com 120 caracteres passa', $q$select split_part(pg_temp.pedir(jsonb_build_array(pg_temp.item_n('1', '1', repeat('a', 120))), fone => '11933330006'), ' ', 1)$q$, 'OK=ok');
select pg_temp.chk('teto de 99 vale para o produto, nao para a linha', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_n('1', '50', 'sem cebola'), pg_temp.item_n('1', '50', 'com cebola')), fone => '11933330008')$q$, 'OK=product_unavailable');
select pg_temp.chk('99 no total, em duas observacoes, passa', $q$select split_part(pg_temp.pedir(jsonb_build_array(pg_temp.item_n('1', '50', 'sem cebola'), pg_temp.item_n('1', '49', 'com cebola')), fone => '11933330008'), ' ', 1)$q$, 'OK=ok');
select pg_temp.chk('resposta da funcao traz a observacao', $q$select public.public_catalog_order('padaria-ct', jsonb_build_array(pg_temp.item_n('2', '1', 'bem passado')), 'Maria', '11933330007', jsonb_build_object('street', 'Rua A', 'number', '1', 'neighborhood', 'Centro'), null, 'pix', true, null) -> 'items' -> 0 ->> 'note'$q$, 'OK=bem passado');

-- venda do balcão: a equipe grava a observação do item; outra empresa não
insert into public.sales (id, company_id, user_id) values ('cacacaca-5000-0000-0000-000000000001', 'cacacaca-1000-0000-0000-00000000000a', 'cacacaca-0000-0000-0000-000000000001');
insert into public.sale_items (id, company_id, sale_id, item_type, product_id, description, quantity, unit_price, unit_cost, discount_amount, subtotal, total_amount)
  values ('cacacaca-6000-0000-0000-000000000001', 'cacacaca-1000-0000-0000-00000000000a', 'cacacaca-5000-0000-0000-000000000001', 'product', 'cacacaca-2000-0000-0000-000000000001', 'CT Bolo', 1, 25.5, 0, 0, 25.5, 25.5);
set local role authenticated;
select pg_temp.como(2);
select pg_temp.chk('funcionario grava a observacao do item', $q$with u as (update public.sale_items set note = 'sem gelo' where id = 'cacacaca-6000-0000-0000-000000000001' returning note) select note from u$q$, 'OK=sem gelo');
select pg_temp.chk('observacao do item acima de 120 e barrada', $q$update public.sale_items set note = repeat('a', 121) where id = 'cacacaca-6000-0000-0000-000000000001'$q$, 'ERR=sale_items_note_check');
select pg_temp.como(3);
select pg_temp.chk('outra empresa nao grava observacao', $q$with u as (update public.sale_items set note = 'x' where id = 'cacacaca-6000-0000-0000-000000000001' returning 1) select count(*)::text from u$q$, 'OK=0');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- ---------------------------------------------------------------- desligado e sem assinatura
update public.catalog_settings set enabled = false where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('desligado: info nula', $q$select coalesce(public.public_catalog_info('padaria-ct')::text, 'nulo')$q$, 'OK=nulo');
update public.catalog_settings set enabled = true where company_id = 'cacacaca-1000-0000-0000-00000000000a';
update public.subscriptions set status = 'cancelled' where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('sem assinatura: fechado', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('1', '1')), fone => '11944440000')$q$, 'OK=closed');

do $$
declare total int; falhas int; lista text;
begin
  select count(*), count(*) filter (where not ok), coalesce(string_agg(case when not ok then n || ' ' || label || ' => ' || got end, E'\n' order by n), '') into total, falhas, lista from r;
  raise exception E'RESULT: % casos, % falhas\n%', total, falhas, lista;
end $$;
rollback;
