-- =============================================================================
-- Bateria SQL — "Sobre a loja" no catálogo (20261229000000_catalog_store_info): tempo estimado, endereço da empresa (só se a loja mandar
-- mostrar) e o dia da semana de hoje. Rodar em uma CÓPIA do banco, DEPOIS da migration.
-- Transação que termina em erro proposital (RESULT: ...): nada persiste.
-- Empresa A: dono (1) e funcionário (2), sem endereço cadastrado no começo. Empresa B: outro dono (3), com endereço.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('cacacaca-0000-0000-0000-000000000001', 'ct_owner', 'CT Dono', 'ct-owner@example.invalid', 'user', 'active'),
  ('cacacaca-0000-0000-0000-000000000002', 'ct_func', 'CT Func', 'ct-func@example.invalid', 'user', 'active'),
  ('cacacaca-0000-0000-0000-000000000003', 'ct_outro', 'CT Outro', 'ct-outro@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('cacacaca-1000-0000-0000-00000000000a', '[CTTEST] Loja', 'other', 'active');
insert into public.companies (id, name, business_type, status, address, address_number, neighborhood, city, state, phone, document) values
  ('cacacaca-1000-0000-0000-00000000000b', '[CTTEST] B', 'other', 'active', 'Rua do Outro', '99', 'Bairro B', 'Cidade B', 'SP', '11999990000', '12345678000190');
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
-- salva (9º parâmetro = regras) e devolve "salvo"
create or replace function pg_temp.salvar(store jsonb) returns text language plpgsql as $$
begin perform public.save_catalog_settings(true, 'loja-ct', '', 'disabled', 0, '[]', null, null, store); return 'salvo'; end $$;
-- o que ficou gravado, em texto: "min-max mostrar"
create or replace function pg_temp.dados() returns text language sql security definer as $$
  select coalesce(eta_min::text, 'nulo') || '-' || coalesce(eta_max::text, 'nulo') || ' ' || show_address
    from public.catalog_settings where company_id = 'cacacaca-1000-0000-0000-00000000000a' $$;
create or replace function pg_temp.regras2a() returns text language sql security definer as $$
  select min_order || ' ' || payment_methods::text from public.catalog_settings where company_id = 'cacacaca-1000-0000-0000-00000000000a' $$;
create or replace function pg_temp.vitrine(chave text) returns text language sql security definer as $$
  select coalesce(public.public_catalog_info('loja-ct') ->> chave, 'nulo') $$;

-- ---------------------------------------------------------------- dono salva o tempo estimado
set local role authenticated;
select pg_temp.como(1);
select pg_temp.chk('primeiro salvar sem regras: sem tempo e sem endereco', $q$select pg_temp.salvar(null) || ' ' || pg_temp.dados()$q$, 'OK=salvo nulo-nulo false');
select pg_temp.chk('salva tempo 30 a 45', $q$select pg_temp.salvar('{"eta": {"min": 30, "max": 45}}') || ' ' || pg_temp.dados()$q$, 'OK=salvo 30-45 false');
select pg_temp.chk('tempo com minimo igual ao maximo', $q$select pg_temp.salvar('{"eta": {"min": "40", "max": "40"}}') || ' ' || pg_temp.dados()$q$, 'OK=salvo 40-40 false');
select pg_temp.chk('limites 1 e 600', $q$select pg_temp.salvar('{"eta": {"min": 1, "max": 600}}') || ' ' || pg_temp.dados()$q$, 'OK=salvo 1-600 false');
select pg_temp.chk('eta null apaga o tempo', $q$select pg_temp.salvar('{"eta": null}') || ' ' || pg_temp.dados()$q$, 'OK=salvo nulo-nulo false');
select pg_temp.chk('minimo zero', $q$select pg_temp.salvar('{"eta": {"min": 0, "max": 10}}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('maximo menor que o minimo', $q$select pg_temp.salvar('{"eta": {"min": 50, "max": 40}}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('maximo 601', $q$select pg_temp.salvar('{"eta": {"min": 10, "max": 601}}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('sem o maximo', $q$select pg_temp.salvar('{"eta": {"min": 10}}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('sem o minimo', $q$select pg_temp.salvar('{"eta": {"max": 10}}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('texto no lugar do numero', $q$select pg_temp.salvar('{"eta": {"min": "abc", "max": "10"}}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('notacao cientifica', $q$select pg_temp.salvar('{"eta": {"min": "1e1", "max": "20"}}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('com casa decimal', $q$select pg_temp.salvar('{"eta": {"min": 30.5, "max": 45}}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('4 digitos', $q$select pg_temp.salvar('{"eta": {"min": 1000, "max": 1000}}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('negativo', $q$select pg_temp.salvar('{"eta": {"min": -5, "max": 10}}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('eta que e lista', $q$select pg_temp.salvar('{"eta": [30, 45]}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('eta que e numero', $q$select pg_temp.salvar('{"eta": 30}')$q$, 'ERR=Tempo estimado inválido');
select pg_temp.chk('recusas nao mudaram o que estava salvo', $q$select pg_temp.dados()$q$, 'OK=nulo-nulo false');

-- ---------------------------------------------------------------- endereço: só com rua e cidade no cadastro da empresa
select pg_temp.chk('mostrar endereco sem endereco na empresa', $q$select pg_temp.salvar('{"show_address": true}')$q$, 'ERR=Cadastre a rua e a cidade');
select pg_temp.chk('nao mostrar endereco sempre pode', $q$select pg_temp.salvar('{"show_address": false}') || ' ' || pg_temp.dados()$q$, 'OK=salvo nulo-nulo false');
select pg_temp.chk('show_address que nao e booleano', $q$select pg_temp.salvar('{"show_address": "true"}')$q$, 'ERR=Regras da loja inválidas');
select pg_temp.chk('show_address nulo', $q$select pg_temp.salvar('{"show_address": null}')$q$, 'ERR=Regras da loja inválidas');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.companies set address = 'Rua das Flores' where id = 'cacacaca-1000-0000-0000-00000000000a';
set local role authenticated;
select pg_temp.como(1);
select pg_temp.chk('so a rua, sem cidade: ainda recusa', $q$select pg_temp.salvar('{"show_address": true}')$q$, 'ERR=Cadastre a rua e a cidade');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.companies set address_number = '10', complement = 'Sala 2', neighborhood = 'Centro', city = 'Campinas', state = 'SP', phone = '19988887777', document = '98765432000100' where id = 'cacacaca-1000-0000-0000-00000000000a';
set local role authenticated;
select pg_temp.como(1);
select pg_temp.chk('com rua e cidade: mostra', $q$select pg_temp.salvar('{"show_address": true}') || ' ' || pg_temp.dados()$q$, 'OK=salvo nulo-nulo true');
select pg_temp.chk('mudar so o tempo nao desliga o endereco', $q$select pg_temp.salvar('{"eta": {"min": 20, "max": 30}}') || ' ' || pg_temp.dados()$q$, 'OK=salvo 20-30 true');
select pg_temp.chk('mudar so o endereco nao apaga o tempo', $q$select pg_temp.salvar('{"show_address": false}') || ' ' || pg_temp.dados()$q$, 'OK=salvo 20-30 false');
select pg_temp.chk('salvar sem regras (null) nao mexe em nada', $q$select pg_temp.salvar(null) || ' ' || pg_temp.dados()$q$, 'OK=salvo 20-30 false');
select pg_temp.chk('regras antigas (2A) continuam: minimo e pagamentos juntos com o tempo', $q$select pg_temp.salvar('{"min_order": "10", "payment_methods": ["pix"], "eta": {"min": 15, "max": 25}}') || ' ' || pg_temp.dados()$q$, 'OK=salvo 15-25 false');
select pg_temp.chk('regras antigas (2A) gravadas junto', $q$select pg_temp.regras2a()$q$, 'OK=10.00 {pix}');
select pg_temp.chk('chamada antiga (8 parametros) nao mexe', $q$select (public.save_catalog_settings(true, 'loja-ct', '', 'disabled', 0, '[]', null, null)).slug || ' ' || pg_temp.dados()$q$, 'OK=loja-ct 15-25 false');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- ---------------------------------------------------------------- vitrine
select pg_temp.chk('vitrine devolve o tempo', $q$select pg_temp.vitrine('eta')$q$, 'OK={"max": 25, "min": 15}');
select pg_temp.chk('endereco desligado: vitrine nao devolve', $q$select pg_temp.vitrine('address')$q$, 'OK=nulo');
update public.catalog_settings set show_address = true, eta_min = null, eta_max = null where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('sem tempo: eta nulo', $q$select pg_temp.vitrine('eta')$q$, 'OK=nulo');
select pg_temp.chk('endereco ligado: vitrine devolve a rua', $q$select public.public_catalog_info('loja-ct') -> 'address' ->> 'street'$q$, 'OK=Rua das Flores');
select pg_temp.chk('endereco: so os campos de endereco (sem telefone nem documento)', $q$select string_agg(k, ',' order by k) from jsonb_object_keys(public.public_catalog_info('loja-ct') -> 'address') k$q$, 'OK=city,complement,neighborhood,number,state,street');
select pg_temp.chk('endereco completo', $q$select concat_ws('|', a ->> 'street', a ->> 'number', a ->> 'complement', a ->> 'neighborhood', a ->> 'city', a ->> 'state') from (select public.public_catalog_info('loja-ct') -> 'address' a) x$q$, 'OK=Rua das Flores|10|Sala 2|Centro|Campinas|SP');
select pg_temp.chk('vitrine nao vaza telefone nem documento da empresa', $q$select (public.public_catalog_info('loja-ct')::text ~ '19988887777|98765432000100|12345678000190|11999990000')::text$q$, 'OK=false');
select pg_temp.chk('endereco da outra empresa nao aparece', $q$select (public.public_catalog_info('loja-ct')::text ~ 'Rua do Outro|Cidade B')::text$q$, 'OK=false');
update public.companies set address = '  ' where id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('rua apagada no cadastro depois: vitrine some com o endereco', $q$select pg_temp.vitrine('address')$q$, 'OK=nulo');
update public.companies set address = 'Rua das Flores' where id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('hoje = dia da semana de Brasilia', $q$select (public.public_catalog_info('loja-ct') ->> 'today') || ' ' || extract(dow from now() at time zone 'America/Sao_Paulo')::integer$q$, 'OK=' || extract(dow from now() at time zone 'America/Sao_Paulo')::integer || ' ' || extract(dow from now() at time zone 'America/Sao_Paulo')::integer);
select pg_temp.chk('vitrine continua com horario, minimo, pagamentos, estilo, produtos e entrega', $q$select (i ? 'hours')::text || (i ? 'hours_state')::text || (i ? 'min_order')::text || (i ? 'payments')::text || (i ? 'style')::text || (i ? 'addons')::text || (i ? 'delivery')::text || jsonb_array_length(i -> 'products') from public.public_catalog_info('loja-ct') i$q$, 'OK=truetruetruetruetruetruetrue1');
update public.catalog_settings set enabled = false where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('catalogo desligado: vitrine nula (sem endereco)', $q$select coalesce(public.public_catalog_info('loja-ct')::text, 'nulo')$q$, 'OK=nulo');
update public.catalog_settings set enabled = true where company_id = 'cacacaca-1000-0000-0000-00000000000a';

-- ---------------------------------------------------------------- quem não pode
set local role authenticated;
select pg_temp.como(2);
select pg_temp.chk('funcionario nao muda o tempo', $q$select pg_temp.salvar('{"eta": {"min": 5, "max": 6}}')$q$, 'ERR=');
select pg_temp.chk('funcionario nao grava direto na tabela', $q$update public.catalog_settings set show_address = false where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'ERR=permission denied');
select pg_temp.como(3);
select pg_temp.chk('outra empresa nao salva na loja A', $q$select pg_temp.salvar('{"show_address": true}')$q$, 'ERR=');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('nada mudou com as tentativas', $q$select pg_temp.dados()$q$, 'OK=nulo-nulo true');

-- ---------------------------------------------------------------- visitante e colunas
set local role anon;
select pg_temp.chk('visitante nao executa a vitrine', $q$select public.public_catalog_info('loja-ct')::text$q$, 'ERR=permission denied');
select pg_temp.chk('visitante nao salva', $q$select pg_temp.salvar('{"eta": {"min": 5, "max": 6}}')$q$, 'ERR=permission denied');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('coluna: so o minimo', $q$with u as (update public.catalog_settings set eta_min = 10, eta_max = null where company_id = 'cacacaca-1000-0000-0000-00000000000a' returning 1) select count(*)::text from u$q$, 'ERR=catalog_settings_eta_check');
select pg_temp.chk('coluna: maximo menor', $q$with u as (update public.catalog_settings set eta_min = 10, eta_max = 5 where company_id = 'cacacaca-1000-0000-0000-00000000000a' returning 1) select count(*)::text from u$q$, 'ERR=catalog_settings_eta_check');
select pg_temp.chk('coluna: minimo zero', $q$with u as (update public.catalog_settings set eta_min = 0, eta_max = 5 where company_id = 'cacacaca-1000-0000-0000-00000000000a' returning 1) select count(*)::text from u$q$, 'ERR=catalog_settings_eta_check');
select pg_temp.chk('coluna: acima de 600', $q$with u as (update public.catalog_settings set eta_min = 10, eta_max = 601 where company_id = 'cacacaca-1000-0000-0000-00000000000a' returning 1) select count(*)::text from u$q$, 'ERR=catalog_settings_eta_check');
select pg_temp.chk('anon nao executa salvar', $q$select has_function_privilege('anon', 'public.save_catalog_settings(boolean,text,text,text,numeric,jsonb,text,text,jsonb)', 'execute')::text$q$, 'OK=false');
select pg_temp.chk('logado executa salvar', $q$select has_function_privilege('authenticated', 'public.save_catalog_settings(boolean,text,text,text,numeric,jsonb,text,text,jsonb)', 'execute')::text$q$, 'OK=true');
select pg_temp.chk('so existe uma versao de salvar', $q$select count(*)::text from pg_proc where proname = 'save_catalog_settings'$q$, 'OK=1');
select pg_temp.chk('so existe uma versao da vitrine', $q$select count(*)::text from pg_proc where proname = 'public_catalog_info'$q$, 'OK=1');

do $$
declare total int; falhas int; lista text;
begin
  select count(*), count(*) filter (where not ok), coalesce(string_agg(case when not ok then n || ' ' || label || ' => ' || got end, E'\n' order by n), '') into total, falhas, lista from r;
  raise exception E'RESULT: % casos, % falhas\n%', total, falhas, lista;
end $$;
rollback;
