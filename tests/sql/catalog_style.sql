-- =============================================================================
-- Bateria SQL — estilo da loja no catálogo (20261227000000_catalog_style). Rodar em uma CÓPIA do banco, DEPOIS da migration.
-- Transação que termina em erro proposital (RESULT: ...): nada persiste.
-- Empresa A: dono (1) e funcionário (2). Empresa B: outro dono (3), sem catálogo ligado.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('cacacaca-0000-0000-0000-000000000001', 'ct_owner', 'CT Dono', 'ct-owner@example.invalid', 'user', 'active'),
  ('cacacaca-0000-0000-0000-000000000002', 'ct_func', 'CT Func', 'ct-func@example.invalid', 'user', 'active'),
  ('cacacaca-0000-0000-0000-000000000003', 'ct_outro', 'CT Outro', 'ct-outro@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('cacacaca-1000-0000-0000-00000000000a', '[CTTEST] Loja', 'other', 'active'),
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
  ('cacacaca-2000-0000-0000-000000000001', 'cacacaca-1000-0000-0000-00000000000a', 'CT Bolo', 25.50, 'active');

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
create or replace function pg_temp.como(quem int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', (array['ct_owner', 'ct_func', 'ct_outro'])[quem])::text, true);
end $$;
-- salva com o estilo (8º parâmetro) e devolve o que ficou gravado
create or replace function pg_temp.salvar(estilo text) returns text language plpgsql as $$
begin return coalesce((public.save_catalog_settings(true, 'loja-ct', '', 'disabled', 0, '[]', null, estilo)).style, 'nulo'); end $$;
create or replace function pg_temp.vitrine() returns text language sql security definer as $$
  select coalesce(public.public_catalog_info('loja-ct') ->> 'style', 'nulo') $$;

-- ---------------------------------------------------------------- dono salva
set local role authenticated;
select pg_temp.como(1);
select pg_temp.chk('primeiro salvar sem estilo: automatico', $q$select pg_temp.salvar(null)$q$, 'OK=nulo');
select pg_temp.chk('salva um estilo', $q$select pg_temp.salvar('hamburgueria')$q$, 'OK=hamburgueria');
select pg_temp.chk('troca de estilo', $q$select pg_temp.salvar('automotiva')$q$, 'OK=automotiva');
select pg_temp.chk('estilo que nao existe', $q$select pg_temp.salvar('foguete')$q$, 'ERR=Estilo da loja inválido');
select pg_temp.chk('estilo vazio nao vale (o app manda null)', $q$select pg_temp.salvar('')$q$, 'ERR=Estilo da loja inválido');
select pg_temp.chk('estilo com maiuscula', $q$select pg_temp.salvar('Acai')$q$, 'ERR=Estilo da loja inválido');
select pg_temp.chk('recusa nao apaga o estilo anterior', $q$select style from public.catalog_settings where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK=automotiva');
select pg_temp.chk('chamada antiga (7 parametros) continua valendo', $q$select (public.save_catalog_settings(true, 'loja-ct', '', 'disabled', 0, '[]', '#2b0f18')).slug$q$, 'OK=loja-ct');
select pg_temp.chk('chamada antiga volta ao automatico e mantem a cor', $q$select coalesce(style, 'nulo') || ' ' || background_color from public.catalog_settings where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK=nulo #2b0f18');
select pg_temp.chk('volta ao automatico com null', $q$select pg_temp.salvar('pizzaria') || ' ' || (select pg_temp.salvar(null))$q$, 'OK=pizzaria nulo');
select pg_temp.chk('todos os 12 estilos passam', $q$select count(*)::text from unnest(array['acai','hamburgueria','pizzaria','lanchonete','padaria','mercadinho','roupas','salao','lava_rapido','automotiva','construcao','generico']) s where pg_temp.salvar(s) = s$q$, 'OK=12');
select pg_temp.chk('dono le o estilo pelo painel', $q$select style from public.catalog_settings where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK=generico');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- ---------------------------------------------------------------- vitrine
select pg_temp.chk('vitrine devolve o estilo', $q$select pg_temp.vitrine()$q$, 'OK=generico');
select pg_temp.chk('vitrine continua com produtos e adicionais', $q$select (jsonb_array_length(i -> 'products'))::text || ' ' || (i ? 'addons')::text || ' ' || (i ? 'delivery')::text from public.public_catalog_info('loja-ct') i$q$, 'OK=1 true true');
update public.catalog_settings set enabled = false where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('catalogo desligado continua invisivel', $q$select coalesce(public.public_catalog_info('loja-ct')::text, 'nulo')$q$, 'OK=nulo');
update public.catalog_settings set enabled = true where company_id = 'cacacaca-1000-0000-0000-00000000000a';

-- ---------------------------------------------------------------- quem não pode
update public.catalog_settings set style = 'padaria' where company_id = 'cacacaca-1000-0000-0000-00000000000a';
set local role authenticated;
select pg_temp.como(2);
select pg_temp.chk('funcionario nao muda o estilo', $q$select pg_temp.salvar('salao')$q$, 'ERR=');
select pg_temp.chk('funcionario nao grava direto na tabela', $q$update public.catalog_settings set style = 'salao' where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'ERR=permission denied');
select pg_temp.como(3);
select pg_temp.chk('outra empresa nao enxerga o estilo', $q$select count(*)::text from public.catalog_settings where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK=0');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('estilo do dono ficou como estava', $q$select style from public.catalog_settings where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK=padaria');

-- ---------------------------------------------------------------- visitante e coluna
set local role anon;
select pg_temp.chk('visitante nao executa a vitrine', $q$select public.public_catalog_info('loja-ct')::text$q$, 'ERR=permission denied');
select pg_temp.chk('visitante nao salva', $q$select pg_temp.salvar('acai')$q$, 'ERR=permission denied');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('coluna rejeita valor fora da lista mesmo por fora da funcao', $q$update public.catalog_settings set style = 'xyz' where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'ERR=catalog_settings_style_check');
select pg_temp.chk('anon nao executa salvar', $q$select has_function_privilege('anon', 'public.save_catalog_settings(boolean,text,text,text,numeric,jsonb,text,text,jsonb)', 'execute')::text$q$, 'OK=false');
select pg_temp.chk('logado executa salvar', $q$select has_function_privilege('authenticated', 'public.save_catalog_settings(boolean,text,text,text,numeric,jsonb,text,text,jsonb)', 'execute')::text$q$, 'OK=true');
select pg_temp.chk('so existe uma versao de salvar', $q$select count(*)::text from pg_proc where proname = 'save_catalog_settings'$q$, 'OK=1');

do $$
declare total int; falhas int; lista text;
begin
  select count(*), count(*) filter (where not ok), coalesce(string_agg(case when not ok then n || ' ' || label || ' => ' || got end, E'\n' order by n), '') into total, falhas, lista from r;
  raise exception E'RESULT: % casos, % falhas\n%', total, falhas, lista;
end $$;
rollback;
