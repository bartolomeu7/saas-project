-- =============================================================================
-- Bateria SQL — promoção agendada no catálogo (20261231010000_catalog_promo): o banco decide o preço de agora (promoção só entre o início e o fim),
-- a vitrine mostra o "de/por", o pedido cobra o preço de agora e recusa o pedido de tela velha quando o preço subiu (price_changed).
-- Rodar em uma CÓPIA do banco, DEPOIS das migrations anteriores e da 20261231010000. Transação que termina em erro proposital (RESULT: ...): nada persiste.
-- Empresa A (loja-pr4) tem os produtos de teste; empresa B (loja-pr4b) só prova que uma não mistura com a outra.
-- Atenção: dentro da transação now() não anda; por isso os testes de tempo usam janelas relativas a now() e, para o limite exato, o p_now explícito.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('cdcdcdcd-0000-0000-0000-000000000001', 'pr_owner', 'PR Dono', 'pr-owner@example.invalid', 'user', 'active'),
  ('cdcdcdcd-0000-0000-0000-000000000002', 'pr_func', 'PR Func', 'pr-func@example.invalid', 'user', 'active'),
  ('cdcdcdcd-0000-0000-0000-000000000003', 'pr_outro', 'PR Outro', 'pr-outro@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('cdcdcdcd-1000-0000-0000-00000000000a', '[PRTEST] Loja A', 'other', 'active'),
  ('cdcdcdcd-1000-0000-0000-00000000000b', '[PRTEST] Loja B', 'other', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('cdcdcdcd-1000-0000-0000-00000000000a', 'cdcdcdcd-0000-0000-0000-000000000001', 'owner'),
  ('cdcdcdcd-1000-0000-0000-00000000000a', 'cdcdcdcd-0000-0000-0000-000000000002', 'employee'),
  ('cdcdcdcd-1000-0000-0000-00000000000b', 'cdcdcdcd-0000-0000-0000-000000000003', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  select c, (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual'
    from unnest(array['cdcdcdcd-1000-0000-0000-00000000000a', 'cdcdcdcd-1000-0000-0000-00000000000b']::uuid[]) c;
insert into public.catalog_settings (company_id, enabled, slug) values
  ('cdcdcdcd-1000-0000-0000-00000000000a', true, 'loja-pr4'),
  ('cdcdcdcd-1000-0000-0000-00000000000b', true, 'loja-pr4b');

-- produtos da loja A (o último par de dígitos do código é o número do produto)
insert into public.products (id, company_id, name, sale_price, status, tracks_stock, is_addon, accepts_addons, show_in_catalog, promo_price, promo_starts_at, promo_ends_at) values
  ('cdcdcdcd-2000-0000-0000-000000000001', 'cdcdcdcd-1000-0000-0000-00000000000a', 'PR Normal',  30, 'active', false, false, false, true, null, null, null),
  ('cdcdcdcd-2000-0000-0000-000000000002', 'cdcdcdcd-1000-0000-0000-00000000000a', 'PR Promo',   30, 'active', false, false, false, true, 20, null, null),
  ('cdcdcdcd-2000-0000-0000-000000000003', 'cdcdcdcd-1000-0000-0000-00000000000a', 'PR Futura',  30, 'active', false, false, false, true, 20, now() + interval '1 hour', now() + interval '2 hours'),
  ('cdcdcdcd-2000-0000-0000-000000000004', 'cdcdcdcd-1000-0000-0000-00000000000a', 'PR Vencida', 30, 'active', false, false, false, true, 20, now() - interval '2 hours', now() - interval '1 hour'),
  ('cdcdcdcd-2000-0000-0000-000000000005', 'cdcdcdcd-1000-0000-0000-00000000000a', 'PR Janela',  30, 'active', false, false, false, true, 18, now() - interval '1 hour', now() + interval '1 hour'),
  ('cdcdcdcd-2000-0000-0000-000000000006', 'cdcdcdcd-1000-0000-0000-00000000000a', 'PR Sem fim', 30, 'active', false, false, false, true, 25, now() - interval '1 hour', null),
  ('cdcdcdcd-2000-0000-0000-000000000007', 'cdcdcdcd-1000-0000-0000-00000000000a', 'PR Granola', 2,  'active', false, true,  false, true, null, null, null),
  ('cdcdcdcd-2000-0000-0000-000000000008', 'cdcdcdcd-1000-0000-0000-00000000000a', 'PR Acai',    20, 'active', false, false, true,  true, 15, null, null),
  ('cdcdcdcd-2000-0000-0000-000000000009', 'cdcdcdcd-1000-0000-0000-00000000000a', 'PR Inativo', 30, 'inactive', false, false, false, true, 20, null, null),
  ('cdcdcdcd-2000-0000-0000-000000000010', 'cdcdcdcd-1000-0000-0000-00000000000b', 'PR Alheio',  40, 'active', false, false, false, true, 10, null, null);

create temp table r (n serial, label text, ok boolean, got text);
grant all on r to authenticated, anon;
grant all on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.chk(l text, q text, e text) returns void language plpgsql as $$
declare v text; got text;
begin
  begin execute q into v; got := 'OK=' || coalesce(v, 'null');
  exception when others then got := 'ERR=' || sqlerrm; end;
  insert into r(label, got, ok) values (l, left(got, 240), case when e like 'ERR=%' then got like 'ERR=%' and position(substr(e, 5) in got) > 0 else got = e end);
end $$;
create temp sequence s;
create or replace function pg_temp.pid(n int) returns uuid language sql as $$ select ('cdcdcdcd-2000-0000-0000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
-- uma linha do pedido; price (opcional) = preço que o cliente viu, como número JSON
create or replace function pg_temp.it(n int, q int, price jsonb default null, addons jsonb default null) returns jsonb language sql as $$
  select jsonb_build_object('product_id', pg_temp.pid(n), 'quantity', q::text)
         || case when price is null then '{}'::jsonb else jsonb_build_object('price', price) end
         || case when addons is null then '{}'::jsonb else jsonb_build_object('addons', addons) end $$;
-- pedido; devolve "ok <total>" ou o código (price_changed traz as duas listas)
create or replace function pg_temp.pedir(itens jsonb, slug text default 'loja-pr4') returns text language plpgsql security definer as $$
declare x jsonb; k int := nextval('pg_temp.s');
begin
  x := public.public_catalog_order(slug, itens, 'Maria da Silva', '1198888' || lpad(k::text, 4, '0'),
         jsonb_build_object('street', 'Rua A', 'number', '10', 'neighborhood', 'Centro'), null, 'pix', true, md5(k::text) || md5(k::text));
  if (x ->> 'ok')::boolean then return 'ok ' || (x ->> 'total'); end if;
  if x ->> 'code' = 'price_changed' then return 'price_changed|ended=' || (x -> 'promo_ended')::text || '|changed=' || (x -> 'changed')::text; end if;
  return x ->> 'code';
end $$;
create or replace function pg_temp.n_pedidos() returns int language sql security definer as $$ select count(*)::int from public.catalog_orders where company_id = 'cdcdcdcd-1000-0000-0000-00000000000a' $$;
create or replace function pg_temp.unit_ultimo() returns text language sql security definer as $$
  select i.unit_price::text from public.catalog_order_items i join public.catalog_orders o on o.id = i.order_id
   where o.company_id = 'cdcdcdcd-1000-0000-0000-00000000000a' order by o.number desc, i.name limit 1 $$;
create or replace function pg_temp.vp(n int, slug text default 'loja-pr4') returns jsonb language sql security definer as $$
  select p from jsonb_array_elements(public.public_catalog_info(slug) -> 'products') p where p ->> 'id' = pg_temp.pid(n)::text $$;
create or replace function pg_temp.ef(sale numeric, promo numeric, de timestamptz, ate timestamptz, agora timestamptz) returns text language sql as $$
  select public.catalog_effective_price(sale, promo, de, ate, agora)::text $$;

-- ---------------------------------------------------------------- função do preço de agora (limites exatos)
select pg_temp.chk('sem promoção: preço de venda', $q$select pg_temp.ef(30, null, null, null, '2026-12-24 12:00+00')$q$, 'OK=30.00');
select pg_temp.chk('promoção sem datas vale', $q$select pg_temp.ef(30, 20, null, null, '2026-12-24 12:00+00')$q$, 'OK=20.00');
select pg_temp.chk('antes do início: preço de venda', $q$select pg_temp.ef(30, 20, '2026-12-24 12:00+00', '2026-12-25 12:00+00', '2026-12-24 11:59:59+00')$q$, 'OK=30.00');
select pg_temp.chk('no instante do início: promoção (início inclusive)', $q$select pg_temp.ef(30, 20, '2026-12-24 12:00+00', '2026-12-25 12:00+00', '2026-12-24 12:00+00')$q$, 'OK=20.00');
select pg_temp.chk('no meio: promoção', $q$select pg_temp.ef(30, 20, '2026-12-24 12:00+00', '2026-12-25 12:00+00', '2026-12-25 00:00+00')$q$, 'OK=20.00');
select pg_temp.chk('um instante antes do fim: promoção', $q$select pg_temp.ef(30, 20, '2026-12-24 12:00+00', '2026-12-25 12:00+00', '2026-12-25 11:59:59.999999+00')$q$, 'OK=20.00');
select pg_temp.chk('no instante do fim: preço de venda (fim exclusivo)', $q$select pg_temp.ef(30, 20, '2026-12-24 12:00+00', '2026-12-25 12:00+00', '2026-12-25 12:00+00')$q$, 'OK=30.00');
select pg_temp.chk('só com fim, antes dele: promoção', $q$select pg_temp.ef(30, 20, null, '2026-12-25 12:00+00', '2026-12-24 12:00+00')$q$, 'OK=20.00');
select pg_temp.chk('só com início, depois dele: promoção', $q$select pg_temp.ef(30, 20, '2026-12-24 12:00+00', null, '2027-06-01 00:00+00')$q$, 'OK=20.00');
select pg_temp.chk('promoção igual ao preço de venda é ignorada', $q$select pg_temp.ef(30, 30, null, null, now())$q$, 'OK=30.00');
select pg_temp.chk('promoção maior que o preço de venda é ignorada', $q$select pg_temp.ef(30, 35, null, null, now())$q$, 'OK=30.00');
select pg_temp.chk('promoção zero é ignorada', $q$select pg_temp.ef(30, 0, null, null, now())$q$, 'OK=30.00');
select pg_temp.chk('o preço sai com duas casas', $q$select pg_temp.ef(29.999, null, null, null, now())$q$, 'OK=30.00');

-- ---------------------------------------------------------------- o banco recusa promoção inválida
select pg_temp.chk('promoção igual ao preço: recusada', $q$update public.products set promo_price = 30 where id = pg_temp.pid(1)$q$, 'ERR=products_promo_price_valid');
select pg_temp.chk('promoção maior que o preço: recusada', $q$update public.products set promo_price = 31 where id = pg_temp.pid(1)$q$, 'ERR=products_promo_price_valid');
select pg_temp.chk('promoção zero: recusada', $q$update public.products set promo_price = 0 where id = pg_temp.pid(1)$q$, 'ERR=products_promo_price_valid');
select pg_temp.chk('promoção negativa: recusada', $q$update public.products set promo_price = -1 where id = pg_temp.pid(1)$q$, 'ERR=products_promo_price_valid');
select pg_temp.chk('data de início sem preço promocional: recusada', $q$update public.products set promo_starts_at = now() where id = pg_temp.pid(1)$q$, 'ERR=products_promo_window_valid');
select pg_temp.chk('data de fim sem preço promocional: recusada', $q$update public.products set promo_ends_at = now() + interval '1 day' where id = pg_temp.pid(1)$q$, 'ERR=products_promo_window_valid');
select pg_temp.chk('fim antes do início: recusado', $q$update public.products set promo_price = 10, promo_starts_at = now() + interval '2 days', promo_ends_at = now() + interval '1 day' where id = pg_temp.pid(1)$q$, 'ERR=products_promo_window_valid');
select pg_temp.chk('fim igual ao início: recusado', $q$update public.products set promo_price = 10, promo_starts_at = now(), promo_ends_at = now() where id = pg_temp.pid(1)$q$, 'ERR=products_promo_window_valid');
select pg_temp.chk('tirar o preço promocional deixando as datas: recusado', $q$update public.products set promo_price = null where id = pg_temp.pid(5)$q$, 'ERR=products_promo_window_valid');
select pg_temp.chk('baixar o preço de venda abaixo da promoção: recusado', $q$update public.products set sale_price = 15 where id = pg_temp.pid(2)$q$, 'ERR=products_promo_price_valid');
select pg_temp.chk('baixar o preço de venda mantendo a promoção abaixo: ok', $q$with u as (update public.products set sale_price = 25 where id = pg_temp.pid(2) returning 1) select count(*)::text from u$q$, 'OK=1');
select pg_temp.chk('promoção e datas válidas: ok', $q$with u as (update public.products set promo_price = 10, promo_starts_at = now() + interval '1 day', promo_ends_at = now() + interval '2 days' where id = pg_temp.pid(1) returning 1) select count(*)::text from u$q$, 'OK=1');
select pg_temp.chk('tirar tudo de uma vez: ok', $q$with u as (update public.products set promo_price = null, promo_starts_at = null, promo_ends_at = null where id = pg_temp.pid(1) returning 1) select count(*)::text from u$q$, 'OK=1');
update public.products set sale_price = 30 where id = pg_temp.pid(2);

-- ---------------------------------------------------------------- vitrine
select pg_temp.chk('sem promoção: preço normal, sem "de" nem fim', $q$select (pg_temp.vp(1) ->> 'price') || '|' || coalesce(pg_temp.vp(1) ->> 'list_price', '-') || '|' || coalesce(pg_temp.vp(1) ->> 'promo_ends_ms', '-')$q$, 'OK=30.00|-|-');
select pg_temp.chk('promoção sem fim: preço promocional e "de"', $q$select (pg_temp.vp(2) ->> 'price') || '|' || (pg_temp.vp(2) ->> 'list_price') || '|' || coalesce(pg_temp.vp(2) ->> 'promo_ends_ms', '-')$q$, 'OK=20.00|30.00|-');
select pg_temp.chk('promoção agendada para depois: preço normal', $q$select (pg_temp.vp(3) ->> 'price') || '|' || coalesce(pg_temp.vp(3) ->> 'list_price', '-')$q$, 'OK=30.00|-');
select pg_temp.chk('promoção vencida: preço normal', $q$select (pg_temp.vp(4) ->> 'price') || '|' || coalesce(pg_temp.vp(4) ->> 'list_price', '-')$q$, 'OK=30.00|-');
select pg_temp.chk('promoção na janela: preço e "de"', $q$select (pg_temp.vp(5) ->> 'price') || '|' || (pg_temp.vp(5) ->> 'list_price')$q$, 'OK=18.00|30.00');
select pg_temp.chk('o instante em que acaba vai em milissegundos', $q$select (pg_temp.vp(5) ->> 'promo_ends_ms') = ((select (extract(epoch from promo_ends_at) * 1000)::bigint from public.products where id = pg_temp.pid(5)))::text$q$, 'OK=true');
select pg_temp.chk('promoção só com início passado: vale, sem fim', $q$select (pg_temp.vp(6) ->> 'price') || '|' || coalesce(pg_temp.vp(6) ->> 'promo_ends_ms', '-')$q$, 'OK=25.00|-');
select pg_temp.chk('produto inativo não aparece mesmo com promoção', $q$select (pg_temp.vp(9) is null)::text$q$, 'OK=true');
select pg_temp.chk('adicional continua com o preço de venda', $q$select (select (a ->> 'price') from jsonb_array_elements(public.public_catalog_info('loja-pr4') -> 'addons') a where a ->> 'id' = pg_temp.pid(7)::text)$q$, 'OK=2.00');
select pg_temp.chk('chaves de cada produto da vitrine (best_seller veio na 4B)', $q$select string_agg(k, ',' order by k) from jsonb_object_keys(pg_temp.vp(2)) k$q$, 'OK=accepts_addons,best_seller,category,description,id,list_price,name,photo,price,promo_ends_ms,unit');
select pg_temp.chk('a vitrine não entrega as colunas da promoção nem o custo', $q$select (public.public_catalog_info('loja-pr4')::text ~ 'promo_price|promo_starts|promo_ends_at|cost_price')::text$q$, 'OK=false');
select pg_temp.chk('promoção da outra loja não aparece aqui', $q$select (public.public_catalog_info('loja-pr4')::text ~ 'PR Alheio')::text$q$, 'OK=false');
select pg_temp.chk('a outra loja mostra a sua promoção', $q$select (pg_temp.vp(10, 'loja-pr4b') ->> 'price') || '|' || (pg_temp.vp(10, 'loja-pr4b') ->> 'list_price')$q$, 'OK=10.00|40.00');

-- ---------------------------------------------------------------- pedido cobra o preço de agora
select pg_temp.chk('produto sem promoção: 30', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(1, 1)))$q$, 'OK=ok 30.00');
select pg_temp.chk('com promoção: 2 x 20 = 40', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(2, 2)))$q$, 'OK=ok 40.00');
select pg_temp.chk('o item guardado leva o preço promocional', $q$select pg_temp.unit_ultimo()$q$, 'OK=20.00');
select pg_temp.chk('promoção agendada para depois: cobra 30', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(3, 1)))$q$, 'OK=ok 30.00');
select pg_temp.chk('promoção vencida: cobra 30', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(4, 1)))$q$, 'OK=ok 30.00');
select pg_temp.chk('promoção na janela: cobra 18', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(5, 1)))$q$, 'OK=ok 18.00');
select pg_temp.chk('promoção só com início: cobra 25', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(6, 1)))$q$, 'OK=ok 25.00');
select pg_temp.chk('promoção + adicional: 15 + 2 = 17', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(8, 1, null, jsonb_build_array(pg_temp.pid(7)))))$q$, 'OK=ok 17.00');
select pg_temp.chk('produto inativo com promoção: indisponível', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(9, 1)))$q$, 'OK=product_unavailable');
select pg_temp.chk('produto da outra loja: indisponível', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(10, 1)))$q$, 'OK=product_unavailable');
update public.catalog_settings set min_order = 35 where company_id = 'cdcdcdcd-1000-0000-0000-00000000000a';
select pg_temp.chk('pedido mínimo usa o preço promocional: 20 < 35 recusa', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(2, 1)))$q$, 'OK=min_order');
select pg_temp.chk('pedido mínimo: 40 >= 35 passa', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(2, 2)))$q$, 'OK=ok 40.00');
update public.catalog_settings set min_order = 0 where company_id = 'cdcdcdcd-1000-0000-0000-00000000000a';

-- ---------------------------------------------------------------- tela velha: o preço que o cliente viu
select pg_temp.chk('viu 20 e ainda é 20: fecha', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(2, 1, to_jsonb(20.00))))$q$, 'OK=ok 20.00');
select pg_temp.chk('viu 30 e agora é 20 (promoção começou): fecha pelo menor', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(2, 1, to_jsonb(30.00))))$q$, 'OK=ok 20.00');
select pg_temp.chk('viu 20 e agora é 30 (promoção vencida): não fecha, avisa o produto', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(4, 1, to_jsonb(20.00))))$q$, 'OK=price_changed|ended=["PR Vencida"]|changed=[]');
select pg_temp.chk('viu 30 e continua 30: fecha', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(4, 1, to_jsonb(30.00))))$q$, 'OK=ok 30.00');
select pg_temp.chk('sem o campo (página antiga): fecha', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(4, 1)))$q$, 'OK=ok 30.00');
select pg_temp.chk('viu 25 e a promoção é 15 + 2 de adicional: fecha', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(8, 1, to_jsonb(22.00), jsonb_build_array(pg_temp.pid(7)))))$q$, 'OK=ok 17.00');
create temp table antes as select pg_temp.n_pedidos() as n;
grant all on antes to authenticated, anon;
select pg_temp.chk('a recusa não gravou pedido nenhum', $q$select (pg_temp.pedir(jsonb_build_array(pg_temp.it(4, 1, to_jsonb(20.00)))) like 'price_changed%')::text || (pg_temp.n_pedidos() = (select n from antes))::text$q$, 'OK=truetrue');
-- a promoção acaba entre abrir a página e finalizar
select pg_temp.chk('promoção da janela ainda vale', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(5, 1, to_jsonb(18.00))))$q$, 'OK=ok 18.00');
update public.products set promo_ends_at = now() - interval '1 second' where id = pg_temp.pid(5);
select pg_temp.chk('acabou com a tela aberta: não fecha', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(5, 1, to_jsonb(18.00))))$q$, 'OK=price_changed|ended=["PR Janela"]|changed=[]');
select pg_temp.chk('depois de atualizar (viu 30): fecha a 30', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(5, 1, to_jsonb(30.00))))$q$, 'OK=ok 30.00');
-- carrinho misto: um item bom e um velho; nada é gravado
create temp table antes2 as select pg_temp.n_pedidos() as n;
grant all on antes2 to authenticated, anon;
select pg_temp.chk('carrinho misto recusa tudo, sem pedido parcial', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(1, 1, to_jsonb(30.00)), pg_temp.it(5, 1, to_jsonb(18.00)))) || '|' || (pg_temp.n_pedidos() = (select n from antes2))::text$q$, 'OK=price_changed|ended=["PR Janela"]|changed=[]|true');
-- o dono muda o preço normal com a tela aberta (produto sem promoção)
update public.products set sale_price = 35 where id = pg_temp.pid(1);
select pg_temp.chk('preço normal subiu com a tela aberta: avisa como "mudou"', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(1, 1, to_jsonb(30.00))))$q$, 'OK=price_changed|ended=[]|changed=["PR Normal"]');
select pg_temp.chk('preço normal baixou com a tela aberta: fecha pelo menor', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(1, 1, to_jsonb(40.00))))$q$, 'OK=ok 35.00');
update public.products set sale_price = 30 where id = pg_temp.pid(1);
select pg_temp.chk('os dois avisos juntos', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(5, 1, to_jsonb(18.00)), pg_temp.it(4, 1, to_jsonb(20.00))))$q$, 'OK=price_changed|ended=["PR Janela", "PR Vencida"]|changed=[]');
-- formato do preço visto
select pg_temp.chk('preço visto com texto: inválido', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(1, 1, '"abc"'::jsonb)))$q$, 'OK=invalid');
select pg_temp.chk('preço visto negativo: inválido', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(1, 1, to_jsonb(-5))))$q$, 'OK=invalid');
select pg_temp.chk('preço visto com 3 casas: inválido', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(1, 1, to_jsonb(1.234))))$q$, 'OK=invalid');
select pg_temp.chk('preço visto nulo: inválido', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(1, 1, 'null'::jsonb)))$q$, 'OK=invalid');
select pg_temp.chk('preço visto gigante: inválido', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(1, 1, to_jsonb(123456789))))$q$, 'OK=invalid');
select pg_temp.chk('preço visto com 1 casa: aceito', $q$select pg_temp.pedir(jsonb_build_array(pg_temp.it(1, 1, to_jsonb(30.5))))$q$, 'OK=ok 30.00');

-- ---------------------------------------------------------------- quem pode mexer na promoção
update public.products set promo_price = 20 where id = pg_temp.pid(1);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"pr_func","role":"authenticated"}', true);
select pg_temp.chk('funcionário NÃO altera a promoção', $q$with u as (update public.products set promo_price = 5 where id = pg_temp.pid(1) returning 1) select count(*)::text from u$q$, 'ERR=Apenas owner/admin podem alterar a promoção');
select pg_temp.chk('funcionário NÃO tira a promoção', $q$with u as (update public.products set promo_price = null where id = pg_temp.pid(1) returning 1) select count(*)::text from u$q$, 'ERR=Apenas owner/admin podem alterar a promoção');
select pg_temp.chk('funcionário NÃO mexe nas datas da promoção', $q$with u as (update public.products set promo_ends_at = now() + interval '1 day' where id = pg_temp.pid(1) returning 1) select count(*)::text from u$q$, 'ERR=Apenas owner/admin podem alterar a promoção');
select pg_temp.chk('funcionário NÃO cria produto já em promoção', $q$insert into public.products (company_id, name, sale_price, promo_price) values ('cdcdcdcd-1000-0000-0000-00000000000a', 'PR Novo Promo', 30, 20)$q$, 'ERR=Apenas owner/admin podem alterar a promoção');
select pg_temp.chk('funcionário cria produto sem promoção', $q$with i as (insert into public.products (company_id, name, sale_price) values ('cdcdcdcd-1000-0000-0000-00000000000a', 'PR Novo', 30) returning 1) select count(*)::text from i$q$, 'OK=1');
select pg_temp.chk('funcionário AINDA altera o nome do produto em promoção', $q$with u as (update public.products set name = 'PR Normal 2' where id = pg_temp.pid(1) returning 1) select count(*)::text from u$q$, 'OK=1');
select set_config('request.jwt.claims', '{"sub":"pr_owner","role":"authenticated"}', true);
select pg_temp.chk('dono altera a promoção', $q$with u as (update public.products set promo_price = 22, promo_starts_at = now(), promo_ends_at = now() + interval '1 day' where id = pg_temp.pid(1) returning 1) select count(*)::text from u$q$, 'OK=1');
select set_config('request.jwt.claims', '{"sub":"pr_outro","role":"authenticated"}', true);
select pg_temp.chk('dono de outra loja não enxerga nem altera', $q$with u as (update public.products set promo_price = 1 where id = pg_temp.pid(1) returning 1) select count(*)::text from u$q$, 'OK=0');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('a promoção do dono ficou gravada', $q$select promo_price::text from public.products where id = pg_temp.pid(1)$q$, 'OK=22.00');

-- ---------------------------------------------------------------- privilégios
select pg_temp.chk('só o serviço executa o preço de agora', $q$select has_function_privilege('anon', 'public.catalog_effective_price(numeric,numeric,timestamptz,timestamptz,timestamptz)', 'execute')::text || has_function_privilege('authenticated', 'public.catalog_effective_price(numeric,numeric,timestamptz,timestamptz,timestamptz)', 'execute')::text || has_function_privilege('service_role', 'public.catalog_effective_price(numeric,numeric,timestamptz,timestamptz,timestamptz)', 'execute')::text$q$, 'OK=falsefalsetrue');
select pg_temp.chk('visitante e logado não executam a vitrine nem o pedido; o serviço sim', $q$select has_function_privilege('anon', 'public.public_catalog_info(text)', 'execute')::text || has_function_privilege('authenticated', 'public.public_catalog_info(text)', 'execute')::text || has_function_privilege('anon', 'public.public_catalog_order(text,jsonb,text,text,jsonb,uuid,text,boolean,text)', 'execute')::text || has_function_privilege('authenticated', 'public.public_catalog_order(text,jsonb,text,text,jsonb,uuid,text,boolean,text)', 'execute')::text || has_function_privilege('service_role', 'public.public_catalog_order(text,jsonb,text,text,jsonb,uuid,text,boolean,text)', 'execute')::text$q$, 'OK=falsefalsefalsefalsetrue');
select pg_temp.chk('a trava do serviço continua a mesma (função compartilhada intacta)', $q$select (pg_get_functiondef('public.guard_price_cost_change()'::regprocedure) !~ 'promo')::text$q$, 'OK=true');
select pg_temp.chk('só existe uma versão de cada função', $q$select (select count(*) from pg_proc where proname = 'public_catalog_order')::text || (select count(*) from pg_proc where proname = 'public_catalog_info')::text || (select count(*) from pg_proc where proname = 'catalog_effective_price')::text$q$, 'OK=111');

do $$
declare total int; falhas int; lista text;
begin
  select count(*), count(*) filter (where not ok), coalesce(string_agg(case when not ok then n || ' ' || label || ' => ' || got end, E'\n' order by n), '') into total, falhas, lista from r;
  raise exception E'RESULT: % casos, % falhas\n%', total, falhas, lista;
end $$;
rollback;
