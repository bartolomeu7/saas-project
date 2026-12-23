-- =============================================================================
-- Bateria SQL — adicionais no catálogo online (20261226000000_adicionais_catalogo). Rodar em uma CÓPIA do banco, DEPOIS da migration
-- (e da 20261225000000_adicionais_produto, que cria is_addon/accepts_addons). Transação que termina em erro proposital (RESULT: ...).
-- Empresa A: açaí (aceita adicionais), bolo (não aceita), adicionais visíveis, oculto, inativo e de preço zero. Empresa B: adicional alheio.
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

insert into public.products (id, company_id, name, sale_price, status, tracks_stock, is_addon, accepts_addons, show_in_catalog) values
  ('cacacaca-2000-0000-0000-000000000006', 'cacacaca-1000-0000-0000-00000000000a', 'CT Acai', 20, 'active', false, false, true, true),
  ('cacacaca-2000-0000-0000-000000000007', 'cacacaca-1000-0000-0000-00000000000a', 'CT Granola', 2, 'active', false, true, false, true),
  ('cacacaca-2000-0000-0000-000000000008', 'cacacaca-1000-0000-0000-00000000000a', 'CT Leite', 3.5, 'active', false, true, false, true),
  ('cacacaca-2000-0000-0000-000000000009', 'cacacaca-1000-0000-0000-00000000000a', 'CT Add oculto', 1, 'active', false, true, false, false),
  ('cacacaca-2000-0000-0000-00000000000c', 'cacacaca-1000-0000-0000-00000000000a', 'CT Add inativo', 1, 'inactive', false, true, false, true),
  ('cacacaca-2000-0000-0000-00000000000d', 'cacacaca-1000-0000-0000-00000000000a', 'CT Add gratis', 0, 'active', false, true, false, true),
  ('cacacaca-2000-0000-0000-00000000000e', 'cacacaca-1000-0000-0000-00000000000b', 'CT Add alheio', 1, 'active', false, true, false, true);

set local role authenticated;
select pg_temp.como(1);
select pg_temp.chk('dono liga o catalogo', $q$select pg_temp.salvar(true, 'padaria-ct', '(11) 97777-6666', 'fixed', 7.5, '[]')$q$, 'OK=padaria-ct');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

create or replace function pg_temp.ad(n text) returns text language sql as $$ select 'cacacaca-2000-0000-0000-00000000000' || n $$;
create or replace function pg_temp.item_a(n text, q text, nota text, adds jsonb) returns jsonb language sql as $$
  select jsonb_build_object('product_id', 'cacacaca-2000-0000-0000-00000000000' || n, 'quantity', q, 'note', nota, 'addons', adds) $$;
create or replace function pg_temp.linhas(num int) returns text language sql security definer as $$
  select coalesce(string_agg(i.quantity || 'x' || i.name || '@' || i.unit_price || ':' || coalesce(i.note, '-'), '|' order by i.name, i.note), 'nenhum')
    from public.catalog_order_items i join public.catalog_orders o on o.id = i.order_id
   where o.company_id = 'cacacaca-1000-0000-0000-00000000000a' and o.number = num $$;
create or replace function pg_temp.ultimo() returns int language sql security definer as $$
  select max(number) from public.catalog_orders where company_id = 'cacacaca-1000-0000-0000-00000000000a' $$;
create or replace function pg_temp.ok_linhas(itens jsonb, fone text) returns text language plpgsql as $$
declare r text;
begin
  r := pg_temp.pedir(itens, fone => fone);
  if split_part(r, ' ', 1) <> 'ok' then return r; end if;
  return pg_temp.linhas(pg_temp.ultimo());
end $$;

-- ---------------------------------------------------------------- vitrine
select pg_temp.chk('adicionais saem da lista de produtos', $q$select pg_temp.info()$q$, 'OK=CT Acai,CT Bolo,CT Pao');
select pg_temp.chk('lista de adicionais: so os visiveis, ativos, com preco e da empresa', $q$select string_agg(a ->> 'name' || '@' || (a ->> 'price'), ',') from jsonb_array_elements(public.public_catalog_info('padaria-ct') -> 'addons') a$q$, 'OK=CT Granola@2.00,CT Leite@3.50');
select pg_temp.chk('adicionais sem custo e sem outros campos', $q$select (select string_agg(k, ',' order by k) from jsonb_object_keys(public.public_catalog_info('padaria-ct') -> 'addons' -> 0) k)$q$, 'OK=id,name,price');
select pg_temp.chk('produto informa se aceita adicionais', $q$select string_agg(p ->> 'name' || '=' || (p ->> 'accepts_addons'), ',' order by p ->> 'name') from jsonb_array_elements(public.public_catalog_info('padaria-ct') -> 'products') p$q$, 'OK=CT Acai=true,CT Bolo=false,CT Pao=false');

-- ---------------------------------------------------------------- pedido com adicionais
select pg_temp.chk('acai com 2 adicionais: total com taxa', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('7'), pg_temp.ad('8')))), fone => '11955550001')$q$, 'OK=ok 1 33.00 7.50');
select pg_temp.chk('nome e preco somados no item', $q$select pg_temp.linhas(pg_temp.ultimo())$q$, 'OK=1xCT Acai + CT Granola + CT Leite@25.50:-');
select pg_temp.chk('ordem e repeticao nao importam: linhas se juntam', $q$select pg_temp.ok_linhas(jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('8'), pg_temp.ad('7'))), pg_temp.item_a('6', '2', '', jsonb_build_array(pg_temp.ad('7'), pg_temp.ad('8'), pg_temp.ad('7')))), '11955550002')$q$, 'OK=3xCT Acai + CT Granola + CT Leite@25.50:-');
select pg_temp.chk('combos diferentes ficam separados', $q$select pg_temp.ok_linhas(jsonb_build_array(pg_temp.item_a('6', '1', '', '[]'), pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('7')))), '11955550003')$q$, 'OK=1xCT Acai@20.00:-|1xCT Acai + CT Granola@22.00:-');
select pg_temp.chk('mesmo combo com observacoes diferentes fica separado', $q$select pg_temp.ok_linhas(jsonb_build_array(pg_temp.item_a('6', '1', 'sem leite', jsonb_build_array(pg_temp.ad('7'))), pg_temp.item_a('6', '1', 'com leite', jsonb_build_array(pg_temp.ad('7')))), '11955550004')$q$, 'OK=1xCT Acai + CT Granola@22.00:com leite|1xCT Acai + CT Granola@22.00:sem leite');
select pg_temp.chk('lista vazia = sem adicionais, igual a nao mandar', $q$select pg_temp.ok_linhas(jsonb_build_array(pg_temp.item_a('6', '1', '', '[]'), pg_temp.item('6', '2')), '11955550005')$q$, 'OK=3xCT Acai@20.00:-');
select pg_temp.chk('pedido antigo, sem adicionais, segue igual', $q$select pg_temp.ok_linhas(jsonb_build_array(pg_temp.item('1', '2')), '11955550006')$q$, 'OK=2xCT Bolo@25.50:-');
select pg_temp.chk('oito codigos repetidos passam e viram um', $q$select pg_temp.ok_linhas(jsonb_build_array(pg_temp.item_a('6', '1', '', (select jsonb_agg(pg_temp.ad('7')) from generate_series(1, 8)))), '11955550007')$q$, 'OK=1xCT Acai + CT Granola@22.00:-');
select pg_temp.chk('resposta da funcao traz nome e preco somados', $q$select (r -> 'items' -> 0 ->> 'name') || '@' || (r -> 'items' -> 0 ->> 'unit_price') from (select public.public_catalog_order('padaria-ct', jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('8')))), 'Maria', '11955550008', jsonb_build_object('street', 'Rua A', 'number', '1', 'neighborhood', 'Centro'), null, 'pix', true, null) as r) x$q$, 'OK=CT Acai + CT Leite@23.50');
select pg_temp.chk('pedido grava o produto base, nao o adicional', $q$select (select string_agg(distinct product_id::text, ',') from public.catalog_order_items i join public.catalog_orders o on o.id = i.order_id where o.number = pg_temp.ultimo() and o.company_id = 'cacacaca-1000-0000-0000-00000000000a')$q$, 'OK=cacacaca-2000-0000-0000-000000000006');

-- ---------------------------------------------------------------- recusas
select pg_temp.chk('produto que nao aceita adicionais', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('1', '1', '', jsonb_build_array(pg_temp.ad('7')))), fone => '11955550010')$q$, 'OK=product_unavailable');
select pg_temp.chk('adicional nao e vendido sozinho', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item('7', '1')), fone => '11955550011')$q$, 'OK=product_unavailable');
select pg_temp.chk('adicional de outra empresa', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('e')))), fone => '11955550012')$q$, 'OK=product_unavailable');
select pg_temp.chk('adicional fora do catalogo', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('9')))), fone => '11955550013')$q$, 'OK=product_unavailable');
select pg_temp.chk('adicional inativo', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('c')))), fone => '11955550014')$q$, 'OK=product_unavailable');
select pg_temp.chk('adicional sem preco', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('d')))), fone => '11955550015')$q$, 'OK=product_unavailable');
select pg_temp.chk('adicional que nao existe', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array('cacacaca-2000-0000-0000-0000000000ff'))), fone => '11955550016')$q$, 'OK=product_unavailable');
select pg_temp.chk('um adicional bom e um ruim: recusa o pedido todo', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('7'), pg_temp.ad('9')))), fone => '11955550017')$q$, 'OK=product_unavailable');
select pg_temp.chk('mais de 8 codigos', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', (select jsonb_agg(pg_temp.ad('7')) from generate_series(1, 9)))), fone => '11955550018')$q$, 'OK=invalid');
select pg_temp.chk('adicionais nao e lista', $q$select pg_temp.pedir(jsonb_build_array(jsonb_build_object('product_id', pg_temp.ad('6'), 'quantity', '1', 'addons', 'granola')), fone => '11955550019')$q$, 'OK=invalid');
select pg_temp.chk('adicionais nulo', $q$select pg_temp.pedir(jsonb_build_array(jsonb_build_object('product_id', pg_temp.ad('6'), 'quantity', '1', 'addons', null)), fone => '11955550020')$q$, 'OK=invalid');
select pg_temp.chk('codigo de adicional que nao e codigo', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', '["abc"]')), fone => '11955550021')$q$, 'OK=invalid');
select pg_temp.chk('codigo de adicional que nao e texto', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', '[5]')), fone => '11955550022')$q$, 'OK=invalid');
select pg_temp.chk('teto de 99 vale para o produto com combos diferentes', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '60', '', jsonb_build_array(pg_temp.ad('7'))), pg_temp.item_a('6', '50', '', '[]')), fone => '11955550023')$q$, 'OK=product_unavailable');
select pg_temp.chk('99 no total, em dois combos, passa', $q$select pg_temp.ok_linhas(jsonb_build_array(pg_temp.item_a('6', '60', '', jsonb_build_array(pg_temp.ad('7'))), pg_temp.item_a('6', '39', '', '[]')), '11955550024')$q$, 'OK=39xCT Acai@20.00:-|60xCT Acai + CT Granola@22.00:-');

-- ---------------------------------------------------------------- adicional deixa de valer depois que o dono desativa ou muda o preco
update public.products set sale_price = 2.5 where id = 'cacacaca-2000-0000-0000-000000000007';
select pg_temp.chk('preco novo do adicional vale no pedido seguinte', $q$select pg_temp.ok_linhas(jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('7')))), '11955550025')$q$, 'OK=1xCT Acai + CT Granola@22.50:-');
update public.products set status = 'inactive' where id = 'cacacaca-2000-0000-0000-000000000007';
select pg_temp.chk('adicional desativado sai da vitrine', $q$select string_agg(a ->> 'name', ',') from jsonb_array_elements(public.public_catalog_info('padaria-ct') -> 'addons') a$q$, 'OK=CT Leite');
select pg_temp.chk('adicional desativado e recusado no pedido', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.item_a('6', '1', '', jsonb_build_array(pg_temp.ad('7')))), fone => '11955550026')$q$, 'OK=product_unavailable');

-- ---------------------------------------------------------------- acesso: as funcoes continuam so do servidor
select pg_temp.chk('visitante nao executa o pedido', $q$select has_function_privilege('anon', 'public.public_catalog_order(text,jsonb,text,text,jsonb,uuid,text,boolean,text)', 'execute')::text$q$, 'OK=false');
select pg_temp.chk('visitante nao executa a vitrine', $q$select has_function_privilege('anon', 'public.public_catalog_info(text)', 'execute')::text$q$, 'OK=false');
select pg_temp.chk('servidor executa o pedido', $q$select has_function_privilege('service_role', 'public.public_catalog_order(text,jsonb,text,text,jsonb,uuid,text,boolean,text)', 'execute')::text$q$, 'OK=true');

do $$
declare total int; falhas int; lista text;
begin
  select count(*), count(*) filter (where not ok), coalesce(string_agg(case when not ok then n || ' ' || label || ' => ' || got end, E'\n' order by n), '') into total, falhas, lista from r;
  raise exception E'RESULT: % casos, % falhas\n%', total, falhas, lista;
end $$;
rollback;
