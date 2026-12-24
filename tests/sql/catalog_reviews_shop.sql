-- =============================================================================
-- Bateria SQL — avaliações na vitrine (20261231000000_catalog_reviews_shop): só as APROVADAS entram na média, nas barras e na lista
-- (20 mais recentes), sem vazar nada além de nome curto, nota, comentário, resposta e dia. Rodar em uma CÓPIA do banco, DEPOIS das
-- migrations 20261230000000 e 20261231000000. Transação que termina em erro proposital (RESULT: ...): nada persiste.
-- Empresa A (loja-rv3, muitas avaliações) e empresa B (loja-rv3b, só para provar que uma não mistura com a outra).
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('cbcbcbcb-0000-0000-0000-000000000001', 'cv_owner', 'CV Dono', 'cv-owner@example.invalid', 'user', 'active'),
  ('cbcbcbcb-0000-0000-0000-000000000002', 'cv_outro', 'CV Outro', 'cv-outro@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('cbcbcbcb-1000-0000-0000-00000000000a', '[CVTEST] Loja A', 'other', 'active'),
  ('cbcbcbcb-1000-0000-0000-00000000000b', '[CVTEST] Loja B', 'other', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('cbcbcbcb-1000-0000-0000-00000000000a', 'cbcbcbcb-0000-0000-0000-000000000001', 'owner'),
  ('cbcbcbcb-1000-0000-0000-00000000000b', 'cbcbcbcb-0000-0000-0000-000000000002', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  select c, (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual'
    from unnest(array['cbcbcbcb-1000-0000-0000-00000000000a', 'cbcbcbcb-1000-0000-0000-00000000000b']::uuid[]) c;
insert into public.catalog_settings (company_id, enabled, slug) values
  ('cbcbcbcb-1000-0000-0000-00000000000a', true, 'loja-rv3'),
  ('cbcbcbcb-1000-0000-0000-00000000000b', true, 'loja-rv3b');
insert into public.catalog_orders (company_id, number, customer_name, customer_phone, customer_address, subtotal, delivery_fee, total, payment_method, consent_at, status)
  select 'cbcbcbcb-1000-0000-0000-00000000000a', n, 'Cliente ' || n, '5511999990' || lpad(n::text, 3, '0'), '{}'::jsonb, 20, 0, 20, 'pix', now(), 'concluido' from generate_series(1, 40) n;
insert into public.catalog_orders (company_id, number, customer_name, customer_phone, customer_address, subtotal, delivery_fee, total, payment_method, consent_at, status)
  select 'cbcbcbcb-1000-0000-0000-00000000000b', n, 'Cliente B' || n, '5511888880' || lpad(n::text, 3, '0'), '{}'::jsonb, 20, 0, 20, 'pix', now(), 'concluido' from generate_series(1, 5) n;

create temp table r (n serial, label text, ok boolean, got text);
grant all on r to anon, authenticated, service_role;
grant all on sequence r_n_seq to anon, authenticated, service_role;
create or replace function pg_temp.chk(l text, q text, e text) returns void language plpgsql as $$
declare v text; got text;
begin
  begin execute q into v; got := 'OK=' || coalesce(v, 'null');
  exception when others then got := 'ERR=' || sqlerrm; end;
  insert into r(label, got, ok) values (l, left(got, 240), case when e like 'ERR=%' then got like 'ERR=%' and position(substr(e, 5) in got) > 0 else got = e end);
end $$;
-- adiciona uma avaliação ao pedido n da empresa A (b = true: B); st = situação; quando = created_at
create or replace function pg_temp.add(n int, stars int, st text, quando timestamptz, autor text, comentario text default null, resposta text default null, b boolean default false) returns void language sql as $$
  insert into public.catalog_reviews (company_id, order_id, stars, comment, author, status, reply, replied_at, consent_at, created_at)
  select o.company_id, o.id, stars, comentario, autor, st, resposta, case when resposta is null then null else quando end, now(), quando
    from public.catalog_orders o where o.number = n and o.company_id = case when b then 'cbcbcbcb-1000-0000-0000-00000000000b'::uuid else 'cbcbcbcb-1000-0000-0000-00000000000a'::uuid end $$;
create or replace function pg_temp.set_status(n int, st text) returns void language sql as $$
  update public.catalog_reviews r set status = st from public.catalog_orders o where r.order_id = o.id and o.number = n and o.company_id = 'cbcbcbcb-1000-0000-0000-00000000000a' $$;
create or replace function pg_temp.vit(slug text) returns jsonb language sql as $$ select public.public_catalog_info(slug) $$;
create or replace function pg_temp.rv(slug text) returns jsonb language sql as $$ select public.public_catalog_info(slug) -> 'reviews' $$;
create or replace function pg_temp.datas(slug text) returns text language sql as $$
  select string_agg(e ->> 'date', ',') from jsonb_array_elements(public.public_catalog_info(slug) -> 'reviews' -> 'list') e $$;
create or replace function pg_temp.keys(j jsonb) returns text language sql as $$ select string_agg(k, ',' order by k) from jsonb_object_keys(j) k $$;

-- ---------------------------------------------------------------- sem nada aprovado
select pg_temp.chk('sem avaliação nenhuma: reviews é nulo', $q$select jsonb_typeof(pg_temp.vit('loja-rv3') -> 'reviews')$q$, 'OK=null');
select pg_temp.add(1, 5, 'pending', '2026-12-24 10:00+00', 'Pen D.', 'PENDENTE-SECRETO');
select pg_temp.add(2, 1, 'hidden', '2026-12-24 10:00+00', 'Ocu L.', 'OCULTO-SECRETO', 'RESPOSTA-OCULTA');
select pg_temp.chk('só pendente e oculta: continua nulo', $q$select jsonb_typeof(pg_temp.vit('loja-rv3') -> 'reviews')$q$, 'OK=null');
select pg_temp.chk('pendente e oculta não aparecem em lugar nenhum da vitrine', $q$select (pg_temp.vit('loja-rv3')::text ~ 'PENDENTE-SECRETO|OCULTO-SECRETO|RESPOSTA-OCULTA|Pen D|Ocu L')::text$q$, 'OK=false');

-- ---------------------------------------------------------------- uma aprovada
select pg_temp.add(3, 5, 'approved', '2026-12-24 12:00+00', 'Maria S.', 'Ótimo!');
select pg_temp.chk('uma aprovada: quantidade e média', $q$select (pg_temp.rv('loja-rv3') ->> 'count') || '|' || (pg_temp.rv('loja-rv3') ->> 'avg')$q$, 'OK=1|5.0');
select pg_temp.chk('uma aprovada: barras de 1 a 5 estrelas', $q$select (pg_temp.rv('loja-rv3') -> 'distribution')::text$q$, 'OK=[0, 0, 0, 0, 1]');
select pg_temp.chk('uma aprovada: item da lista', $q$select (pg_temp.rv('loja-rv3') -> 'list' -> 0)::text$q$, 'OK={"date": "2026-12-24", "name": "Maria S.", "reply": null, "stars": 5, "comment": "Ótimo!"}');
select pg_temp.chk('pendente e oculta continuam de fora', $q$select jsonb_array_length(pg_temp.rv('loja-rv3') -> 'list')::text$q$, 'OK=1');

-- ---------------------------------------------------------------- média, barras e ordem
select pg_temp.add(4, 4, 'approved', '2026-12-23 12:00+00', 'João P.', 'Bom');
select pg_temp.chk('5 e 4: média 4,5 (arredonda a uma casa)', $q$select (pg_temp.rv('loja-rv3') ->> 'avg') || '|' || (pg_temp.rv('loja-rv3') ->> 'count')$q$, 'OK=4.5|2');
select pg_temp.add(5, 4, 'approved', '2026-12-22 12:00+00', 'Ana L.');
select pg_temp.chk('5, 4 e 4: média 4,3', $q$select pg_temp.rv('loja-rv3') ->> 'avg'$q$, 'OK=4.3');
select pg_temp.chk('comentário ausente fica nulo, com a chave presente', $q$select (e -> 'comment')::text from jsonb_array_elements(pg_temp.rv('loja-rv3') -> 'list') e where e ->> 'name' = 'Ana L.'$q$, 'OK=null');
-- 01:30 UTC de 24/12 ainda é noite de 23/12 em Brasília
select pg_temp.add(7, 3, 'approved', '2026-12-24 01:30+00', 'Rita C.', 'Mais ou menos');
select pg_temp.chk('lista: mais nova primeiro; o dia é o de Brasília', $q$select pg_temp.datas('loja-rv3')$q$, 'OK=2026-12-24,2026-12-23,2026-12-23,2026-12-22');
select pg_temp.chk('barras com 5, 4, 4 e 3 estrelas', $q$select (pg_temp.rv('loja-rv3') -> 'distribution')::text$q$, 'OK=[0, 0, 1, 2, 1]');
select pg_temp.chk('média 4,0 com 4 avaliações', $q$select (pg_temp.rv('loja-rv3') ->> 'avg') || '|' || (pg_temp.rv('loja-rv3') ->> 'count')$q$, 'OK=4.0|4');

-- ---------------------------------------------------------------- resposta, ocultar e voltar a aprovar
update public.catalog_reviews r set reply = 'Obrigado!', replied_at = now() from public.catalog_orders o where r.order_id = o.id and o.number = 4 and o.company_id = 'cbcbcbcb-1000-0000-0000-00000000000a';
select pg_temp.chk('a resposta da loja vai junto da avaliação aprovada', $q$select e ->> 'reply' from jsonb_array_elements(pg_temp.rv('loja-rv3') -> 'list') e where e ->> 'name' = 'João P.'$q$, 'OK=Obrigado!');
select pg_temp.chk('quem não tem resposta vem com resposta nula', $q$select (e -> 'reply')::text from jsonb_array_elements(pg_temp.rv('loja-rv3') -> 'list') e where e ->> 'name' = 'Maria S.'$q$, 'OK=null');
select pg_temp.set_status(3, 'hidden');
select pg_temp.chk('ocultar tira da loja na hora: contagem, média e barras', $q$select (pg_temp.rv('loja-rv3') ->> 'count') || '|' || (pg_temp.rv('loja-rv3') ->> 'avg') || '|' || (pg_temp.rv('loja-rv3') -> 'distribution')::text$q$, 'OK=3|3.7|[0, 0, 1, 2, 0]');
select pg_temp.chk('ocultar tira da lista', $q$select count(*)::text from jsonb_array_elements(pg_temp.rv('loja-rv3') -> 'list') e where e ->> 'name' = 'Maria S.'$q$, 'OK=0');
select pg_temp.set_status(3, 'pending');
select pg_temp.chk('voltar a pendente também tira', $q$select pg_temp.rv('loja-rv3') ->> 'count'$q$, 'OK=3');
select pg_temp.set_status(3, 'approved');
select pg_temp.chk('aprovar de novo devolve', $q$select (pg_temp.rv('loja-rv3') ->> 'count') || '|' || (pg_temp.rv('loja-rv3') ->> 'avg')$q$, 'OK=4|4.0');

-- ---------------------------------------------------------------- empresa B não se mistura
select pg_temp.add(1, 5, 'approved', '2026-12-21 12:00+00', 'Bia M.', null, null, true);
select pg_temp.add(2, 5, 'approved', '2026-12-21 13:00+00', 'Caio N.', null, null, true);
select pg_temp.add(3, 4, 'approved', '2026-12-21 14:00+00', 'Duda O.', null, null, true);
select pg_temp.add(4, 5, 'approved', '2026-12-21 15:00+00', 'Zé "O" <b>', 'Texto <b>negrito</b> & "aspas"', null, true);
select pg_temp.chk('B: contagem, média (4,75 sobe para 4,8) e barras', $q$select (pg_temp.rv('loja-rv3b') ->> 'count') || '|' || (pg_temp.rv('loja-rv3b') ->> 'avg') || '|' || (pg_temp.rv('loja-rv3b') -> 'distribution')::text$q$, 'OK=4|4.8|[0, 0, 0, 1, 3]');
select pg_temp.chk('B: texto com HTML e aspas volta exatamente como foi gravado', $q$select (e ->> 'name') || ' / ' || (e ->> 'comment') from jsonb_array_elements(pg_temp.rv('loja-rv3b') -> 'list') e where e ->> 'stars' = '5' and e ->> 'comment' is not null$q$, 'OK=Zé "O" <b> / Texto <b>negrito</b> & "aspas"');
select pg_temp.chk('A não ganhou nada da B', $q$select pg_temp.rv('loja-rv3') ->> 'count'$q$, 'OK=4');
select pg_temp.chk('nomes da B não aparecem na A e os da A não aparecem na B', $q$select ((pg_temp.rv('loja-rv3')::text ~ 'Bia M|Caio N|Duda O') or (pg_temp.rv('loja-rv3b')::text ~ 'Maria S|João P|Ana L|Rita C'))::text$q$, 'OK=false');

-- ---------------------------------------------------------------- limite de 20 na lista (a contagem e a média usam todas)
insert into public.catalog_reviews (company_id, order_id, stars, comment, author, status, consent_at, created_at)
  select o.company_id, o.id, 5, null, 'Lote ' || (o.number - 10), 'approved', now(), '2026-12-19 12:00+00'::timestamptz + ((o.number - 10) || ' minutes')::interval
    from public.catalog_orders o where o.company_id = 'cbcbcbcb-1000-0000-0000-00000000000a' and o.number between 11 and 30;
select pg_temp.chk('com 24 aprovadas: a contagem, a média e as barras usam todas', $q$select (pg_temp.rv('loja-rv3') ->> 'count') || '|' || (pg_temp.rv('loja-rv3') ->> 'avg') || '|' || (pg_temp.rv('loja-rv3') -> 'distribution')::text$q$, 'OK=24|4.8|[0, 0, 1, 2, 21]');
select pg_temp.chk('a lista traz só as 20 mais recentes', $q$select jsonb_array_length(pg_temp.rv('loja-rv3') -> 'list')::text$q$, 'OK=20');
select pg_temp.chk('as 4 mais antigas ficaram de fora', $q$select count(*)::text from jsonb_array_elements(pg_temp.rv('loja-rv3') -> 'list') e where e ->> 'name' in ('Lote 1', 'Lote 2', 'Lote 3', 'Lote 4')$q$, 'OK=0');
select pg_temp.chk('a mais recente do lote entrou', $q$select count(*)::text from jsonb_array_elements(pg_temp.rv('loja-rv3') -> 'list') e where e ->> 'name' in ('Lote 5', 'Lote 20')$q$, 'OK=2');
select pg_temp.chk('as 4 do começo (mais novas) entraram', $q$select count(*)::text from jsonb_array_elements(pg_temp.rv('loja-rv3') -> 'list') e where e ->> 'name' in ('Maria S.', 'João P.', 'Ana L.', 'Rita C.')$q$, 'OK=4');

-- ---------------------------------------------------------------- o que nunca sai
select pg_temp.chk('chaves de reviews', $q$select pg_temp.keys(pg_temp.rv('loja-rv3'))$q$, 'OK=avg,count,distribution,list');
select pg_temp.chk('chaves de cada item da lista', $q$select pg_temp.keys(pg_temp.rv('loja-rv3') -> 'list' -> 0)$q$, 'OK=comment,date,name,reply,stars');
update public.catalog_reviews set ip_hash = repeat('e', 64) where status = 'approved';
select pg_temp.chk('a vitrine inteira não tem telefone, código do link, marca da conexão, pedido nem quem moderou', $q$select (select count(*) from public.catalog_orders o where position(o.review_token::text in pg_temp.vit('loja-rv3')::text) > 0 or position(o.customer_phone in pg_temp.vit('loja-rv3')::text) > 0)::text || (pg_temp.vit('loja-rv3')::text ~ 'eeeeeeeeeeeeeeee|order_id|moderated|consent_at|ip_hash|review_token')::text$q$, 'OK=0false');
select pg_temp.chk('o resto da vitrine continua igual (16 chaves, a nova é reviews)', $q$select pg_temp.keys(pg_temp.vit('loja-rv3'))$q$, 'OK=accept_when_closed,addons,address,background,company,delivery,eta,hours,hours_state,min_order,payments,products,reviews,style,today,whatsapp');

-- ---------------------------------------------------------------- catálogo desligado e privilégios
update public.catalog_settings set enabled = false where company_id = 'cbcbcbcb-1000-0000-0000-00000000000a';
select pg_temp.chk('catálogo desligado: a vitrine não responde (avaliações não vazam)', $q$select coalesce(pg_temp.vit('loja-rv3')::text, 'nulo')$q$, 'OK=nulo');
update public.catalog_settings set enabled = true where company_id = 'cbcbcbcb-1000-0000-0000-00000000000a';
select pg_temp.chk('só existe uma versão da função', $q$select count(*)::text from pg_proc where proname = 'public_catalog_info'$q$, 'OK=1');
select pg_temp.chk('continua SECURITY DEFINER, STABLE e com caminho de busca fixo', $q$select prosecdef::text || provolatile::text || (select (exists (select 1 from unnest(proconfig) c where c like 'search_path=%'))::text) from pg_proc where proname = 'public_catalog_info'$q$, 'OK=trues' || 'true');
select pg_temp.chk('só o serviço executa (visitante e logado não)', $q$select has_function_privilege('anon', 'public.public_catalog_info(text)', 'execute')::text || has_function_privilege('authenticated', 'public.public_catalog_info(text)', 'execute')::text || has_function_privilege('service_role', 'public.public_catalog_info(text)', 'execute')::text$q$, 'OK=falsefalsetrue');
set local role anon;
select pg_temp.chk('visitante direto no banco: recusado', $q$select public.public_catalog_info('loja-rv3')::text$q$, 'ERR=permission denied');
reset role;

do $$
declare total int; falhas int; lista text;
begin
  select count(*), count(*) filter (where not ok), coalesce(string_agg(case when not ok then n || ' ' || label || ' => ' || got end, E'\n' order by n), '') into total, falhas, lista from r;
  raise exception E'RESULT: % casos, % falhas\n%', total, falhas, lista;
end $$;
rollback;
