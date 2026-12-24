-- =============================================================================
-- Bateria SQL — regras do pedido no catálogo (20261228000000_catalog_rules): horário de funcionamento, receber fechada,
-- pedido mínimo e formas de pagamento. Rodar em uma CÓPIA do banco, DEPOIS da migration.
-- Transação que termina em erro proposital (RESULT: ...): nada persiste.
-- Empresa A: dono (1) e funcionário (2), um produto de R$ 25,50. Empresa B: outro dono (3).
-- 2026-12-21 é segunda-feira; 23 = quarta; 26 = sábado; 27 = domingo.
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
-- horário a partir de texto: 7 itens (domingo → sábado) separados por vírgula; "-" = fechado, "18:00>23:00" = abre e fecha
create or replace function pg_temp.hrs(spec text) returns jsonb language sql as $$
  select jsonb_agg(case when p = '-' then 'null'::jsonb else jsonb_build_object('open', split_part(p, '>', 1), 'close', split_part(p, '>', 2)) end order by i)
    from unnest(string_to_array(spec, ',')) with ordinality t(p, i) $$;
-- estado do horário num instante, em texto: "open closes|opens dias weekday"
create or replace function pg_temp.estado(spec text, agora text) returns text language sql as $$
  select concat_ws(' ', s ->> 'open', s ->> 'closes', s ->> 'opens', s ->> 'days', s ->> 'weekday')
    from (select public.catalog_hours_state(pg_temp.hrs(spec), agora::timestamp) s) x $$;
-- mesmo horário todos os dias, relativo a agora (Brasília): abre em agora+a e fecha em agora+f
create or replace function pg_temp.hoje(a interval, f interval) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('open', to_char((now() at time zone 'America/Sao_Paulo' + a)::time, 'HH24:MI'), 'close', to_char((now() at time zone 'America/Sao_Paulo' + f)::time, 'HH24:MI')))
    from generate_series(1, 7) $$;
-- salva (9º parâmetro = regras) e devolve o que ficou gravado
create or replace function pg_temp.salvar(store jsonb) returns text language plpgsql as $$
begin perform public.save_catalog_settings(true, 'loja-ct', '', 'disabled', 0, '[]', null, null, store); return 'salvo'; end $$;
create or replace function pg_temp.regras() returns text language sql security definer as $$
  select coalesce(jsonb_array_length(hours)::text, 'nulo') || ' ' || accept_when_closed || ' ' || min_order || ' ' || payment_methods::text
    from public.catalog_settings where company_id = 'cacacaca-1000-0000-0000-00000000000a' $$;
create or replace function pg_temp.vitrine(chave text) returns text language sql security definer as $$
  select coalesce(public.public_catalog_info('loja-ct') ->> chave, 'nulo') $$;
-- pedido; devolve "ok" ou o código de erro
-- cada pedido usa um telefone novo (o banco limita 5 por hora por telefone)
create temp sequence fone_seq;
create or replace function pg_temp.pedir(qtd text default '1', pag text default 'pix', fone text default null) returns text language plpgsql security definer as $$
declare x jsonb;
begin
  fone := coalesce(fone, '1198888' || lpad(nextval('pg_temp.fone_seq')::text, 4, '0'));
  x := public.public_catalog_order('loja-ct', jsonb_build_array(jsonb_build_object('product_id', 'cacacaca-2000-0000-0000-000000000001', 'quantity', qtd)),
         'Maria da Silva', fone, jsonb_build_object('street', 'Rua A', 'number', '10', 'neighborhood', 'Centro'), null, pag, true, null);
  if (x ->> 'ok')::boolean then return 'ok'; end if;
  return x ->> 'code' || coalesce(' ' || (x ->> 'min'), '');
end $$;

-- ---------------------------------------------------------------- função do horário (puro)
-- seg a sáb, 18h às 23h; domingo fechado
select pg_temp.chk('quarta 19h: aberta ate 23h', $q$select pg_temp.estado('-,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00', '2026-12-23 19:00')$q$, 'OK=true 23:00');
select pg_temp.chk('quarta 17:59: abre hoje 18h', $q$select pg_temp.estado('-,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00', '2026-12-23 17:59')$q$, 'OK=false 18:00 0 3');
select pg_temp.chk('quarta 18:00 em ponto: ja aberta', $q$select pg_temp.estado('-,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00', '2026-12-23 18:00')$q$, 'OK=true 23:00');
select pg_temp.chk('quarta 22:59:59 ainda aberta', $q$select pg_temp.estado('-,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00', '2026-12-23 22:59:59')$q$, 'OK=true 23:00');
select pg_temp.chk('quarta 23:00 em ponto: fechada, abre amanha', $q$select pg_temp.estado('-,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00', '2026-12-23 23:00')$q$, 'OK=false 18:00 1 4');
select pg_temp.chk('sabado 23:30: pula o domingo fechado, abre segunda', $q$select pg_temp.estado('-,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00', '2026-12-26 23:30')$q$, 'OK=false 18:00 2 1');
select pg_temp.chk('domingo fechado o dia todo: abre segunda', $q$select pg_temp.estado('-,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00', '2026-12-27 20:00')$q$, 'OK=false 18:00 1 1');
-- sexta e sábado, 18h às 2h (vira a meia-noite)
select pg_temp.chk('sabado 01:00: ainda no turno de sexta', $q$select pg_temp.estado('-,-,-,-,-,18:00>02:00,18:00>02:00', '2026-12-26 01:00')$q$, 'OK=true 02:00');
select pg_temp.chk('sabado 02:00 em ponto: fechada, abre hoje 18h', $q$select pg_temp.estado('-,-,-,-,-,18:00>02:00,18:00>02:00', '2026-12-26 02:00')$q$, 'OK=false 18:00 0 6');
select pg_temp.chk('sabado 23:00: aberta ate 2h', $q$select pg_temp.estado('-,-,-,-,-,18:00>02:00,18:00>02:00', '2026-12-26 23:00')$q$, 'OK=true 02:00');
select pg_temp.chk('domingo 01:59: turno de sabado', $q$select pg_temp.estado('-,-,-,-,-,18:00>02:00,18:00>02:00', '2026-12-27 01:59')$q$, 'OK=true 02:00');
select pg_temp.chk('domingo 02:00: fechada, so abre sexta', $q$select pg_temp.estado('-,-,-,-,-,18:00>02:00,18:00>02:00', '2026-12-27 02:00')$q$, 'OK=false 18:00 5 5');
select pg_temp.chk('quinta 01:00: sem turno de quarta, fechada', $q$select pg_temp.estado('-,-,-,-,-,18:00>02:00,18:00>02:00', '2026-12-24 01:00')$q$, 'OK=false 18:00 1 5');
select pg_temp.chk('fechamento 00:00 = meia-noite: 23:59 aberta', $q$select pg_temp.estado('18:00>00:00,18:00>00:00,18:00>00:00,18:00>00:00,18:00>00:00,18:00>00:00,18:00>00:00', '2026-12-23 23:59')$q$, 'OK=true 00:00');
select pg_temp.chk('fechamento 00:00: meia-noite em ponto fechada', $q$select pg_temp.estado('18:00>00:00,18:00>00:00,18:00>00:00,18:00>00:00,18:00>00:00,18:00>00:00,18:00>00:00', '2026-12-24 00:00')$q$, 'OK=false 18:00 0 4');
-- so quarta, 10h as 12h
select pg_temp.chk('um dia so: passou do horario, abre na semana que vem', $q$select pg_temp.estado('-,-,-,10:00>12:00,-,-,-', '2026-12-23 13:00')$q$, 'OK=false 10:00 7 3');
select pg_temp.chk('um dia so, de manha: abre hoje', $q$select pg_temp.estado('-,-,-,10:00>12:00,-,-,-', '2026-12-23 09:00')$q$, 'OK=false 10:00 0 3');
select pg_temp.chk('sem horario: nao configurado', $q$select public.catalog_hours_state(null, '2026-12-23 19:00')::text$q$, 'OK={"configured": false}');
select pg_temp.chk('horario que nao e lista: nao configurado', $q$select public.catalog_hours_state('{"a":1}', '2026-12-23 19:00') ->> 'configured'$q$, 'OK=false');

-- ---------------------------------------------------------------- dono salva as regras
set local role authenticated;
select pg_temp.como(1);
select pg_temp.chk('primeiro salvar sem regras: tudo como antes', $q$select pg_temp.salvar(null) || ' ' || pg_temp.regras()$q$, 'OK=salvo nulo false 0.00 {pix,dinheiro,cartao_entrega}');
select pg_temp.chk('salva horario, mínimo, formas e receber fechada', $q$select pg_temp.salvar(jsonb_build_object('hours', pg_temp.hrs('-,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00,18:00>23:00'), 'accept_when_closed', true, 'min_order', '20.50', 'payment_methods', jsonb_build_array('dinheiro', 'pix', 'pix'))) || ' ' || pg_temp.regras()$q$, 'OK=salvo 7 true 20.50 {pix,dinheiro}');
select pg_temp.chk('salvar sem regras (null) nao mexe nas regras', $q$select pg_temp.salvar(null) || ' ' || pg_temp.regras()$q$, 'OK=salvo 7 true 20.50 {pix,dinheiro}');
select pg_temp.chk('so uma chave: muda o minimo e deixa o resto', $q$select pg_temp.salvar('{"min_order": "0"}') || ' ' || pg_temp.regras()$q$, 'OK=salvo 7 true 0.00 {pix,dinheiro}');
select pg_temp.chk('hours null apaga o horario', $q$select pg_temp.salvar('{"hours": null}') || ' ' || pg_temp.regras()$q$, 'OK=salvo nulo true 0.00 {pix,dinheiro}');
select pg_temp.chk('objeto vazio nao muda nada', $q$select pg_temp.salvar('{}') || ' ' || pg_temp.regras()$q$, 'OK=salvo nulo true 0.00 {pix,dinheiro}');
select pg_temp.chk('formas na ordem de sempre', $q$select pg_temp.salvar('{"payment_methods": ["cartao_entrega", "pix"]}') || ' ' || pg_temp.regras()$q$, 'OK=salvo nulo true 0.00 {pix,cartao_entrega}');
select pg_temp.chk('segunda com campo extra: salva', $q$select pg_temp.salvar('{"hours": [null,{"open":"08:00","close":"12:00","x":1},null,null,null,null,null]}')$q$, 'OK=salvo');
select pg_temp.chk('guarda so abre e fecha (descarta o resto)', $q$select (hours -> 1)::text from public.catalog_settings where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK={"open": "08:00", "close": "12:00"}');
select pg_temp.chk('horario com 6 dias', $q$select pg_temp.salvar('{"hours": [null,null,null,null,null,{"open":"08:00","close":"12:00"}]}')$q$, 'ERR=Horário inválido');
select pg_temp.chk('horario com 8 dias', $q$select pg_temp.salvar('{"hours": [null,null,null,null,null,null,{"open":"08:00","close":"12:00"},null]}')$q$, 'ERR=Horário inválido');
select pg_temp.chk('horario sem nenhum dia aberto', $q$select pg_temp.salvar('{"hours": [null,null,null,null,null,null,null]}')$q$, 'ERR=Horário inválido');
select pg_temp.chk('hora 25:00', $q$select pg_temp.salvar('{"hours": [null,{"open":"25:00","close":"12:00"},null,null,null,null,null]}')$q$, 'ERR=Horário inválido');
select pg_temp.chk('hora sem zero (8:00)', $q$select pg_temp.salvar('{"hours": [null,{"open":"8:00","close":"12:00"},null,null,null,null,null]}')$q$, 'ERR=Horário inválido');
select pg_temp.chk('abre e fecha na mesma hora', $q$select pg_temp.salvar('{"hours": [null,{"open":"08:00","close":"08:00"},null,null,null,null,null]}')$q$, 'ERR=Horário inválido');
select pg_temp.chk('dia sem fechamento', $q$select pg_temp.salvar('{"hours": [null,{"open":"08:00"},null,null,null,null,null]}')$q$, 'ERR=Horário inválido');
select pg_temp.chk('dia que nao e objeto', $q$select pg_temp.salvar('{"hours": [null,"08:00-12:00",null,null,null,null,null]}')$q$, 'ERR=Horário inválido');
select pg_temp.chk('horario que nao e lista', $q$select pg_temp.salvar('{"hours": {"seg": 1}}')$q$, 'ERR=Horário inválido');
select pg_temp.chk('minimo negativo', $q$select pg_temp.salvar('{"min_order": "-1"}')$q$, 'ERR=Pedido mínimo inválido');
select pg_temp.chk('minimo acima de 10 mil', $q$select pg_temp.salvar('{"min_order": "10000.01"}')$q$, 'ERR=Pedido mínimo inválido');
select pg_temp.chk('minimo exatamente 10 mil', $q$select pg_temp.salvar('{"min_order": "10000"}')$q$, 'OK=salvo');
select pg_temp.chk('minimo com 3 casas', $q$select pg_temp.salvar('{"min_order": "1.005"}')$q$, 'ERR=Pedido mínimo inválido');
select pg_temp.chk('minimo em notacao cientifica', $q$select pg_temp.salvar('{"min_order": "1e3"}')$q$, 'ERR=Pedido mínimo inválido');
select pg_temp.chk('minimo texto', $q$select pg_temp.salvar('{"min_order": "abc"}')$q$, 'ERR=Pedido mínimo inválido');
select pg_temp.chk('minimo nulo', $q$select pg_temp.salvar('{"min_order": null}')$q$, 'ERR=Pedido mínimo inválido');
select pg_temp.chk('receber fechada que nao e booleano', $q$select pg_temp.salvar('{"accept_when_closed": "true"}')$q$, 'ERR=Regras da loja inválidas');
select pg_temp.chk('nenhuma forma de pagamento', $q$select pg_temp.salvar('{"payment_methods": []}')$q$, 'ERR=Marque pelo menos uma forma');
select pg_temp.chk('forma desconhecida', $q$select pg_temp.salvar('{"payment_methods": ["pix", "boleto"]}')$q$, 'ERR=Forma de pagamento inválida');
select pg_temp.chk('forma que nao e texto', $q$select pg_temp.salvar('{"payment_methods": [1]}')$q$, 'ERR=Forma de pagamento inválida');
select pg_temp.chk('formas que nao e lista', $q$select pg_temp.salvar('{"payment_methods": "pix"}')$q$, 'ERR=Forma de pagamento inválida');
select pg_temp.chk('regras que nao e objeto', $q$select pg_temp.salvar('[1]')$q$, 'ERR=Regras da loja inválidas');
select pg_temp.chk('recusas nao mudaram o que estava salvo', $q$select pg_temp.regras()$q$, 'OK=7 true 10000.00 {pix,cartao_entrega}');
select pg_temp.chk('chamada antiga (8 parametros) continua valendo e nao mexe nas regras', $q$select (public.save_catalog_settings(true, 'loja-ct', '', 'disabled', 0, '[]', null, 'automotiva')).style || ' ' || pg_temp.regras()$q$, 'OK=automotiva 7 true 10000.00 {pix,cartao_entrega}');
select pg_temp.chk('chamada antiga (7 parametros) tambem', $q$select (public.save_catalog_settings(true, 'loja-ct', '', 'disabled', 0, '[]', '#2b0f18')).slug$q$, 'OK=loja-ct');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- ---------------------------------------------------------------- vitrine
update public.catalog_settings set hours = null, accept_when_closed = false, min_order = 0, payment_methods = '{pix,dinheiro,cartao_entrega}' where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('vitrine sem horario: nao configurado', $q$select pg_temp.vitrine('hours_state')$q$, 'OK={"configured": false}');
select pg_temp.chk('vitrine sem horario: hours nulo', $q$select pg_temp.vitrine('hours')$q$, 'OK=nulo');
select pg_temp.chk('vitrine devolve minimo e formas', $q$select pg_temp.vitrine('min_order') || ' ' || pg_temp.vitrine('payments') || ' ' || pg_temp.vitrine('accept_when_closed')$q$, 'OK=0.00 ["pix", "dinheiro", "cartao_entrega"] false');
update public.catalog_settings set hours = pg_temp.hoje(interval '-1 hour', interval '1 hour'), min_order = 30, payment_methods = '{dinheiro}' where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('vitrine com horario: aberta agora', $q$select (public.public_catalog_info('loja-ct') -> 'hours_state' ->> 'open') || ' ' || pg_temp.vitrine('min_order') || ' ' || pg_temp.vitrine('payments')$q$, 'OK=true 30.00 ["dinheiro"]');
update public.catalog_settings set hours = pg_temp.hoje(interval '1 hour', interval '2 hours') where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('vitrine com horario: fechada agora', $q$select (public.public_catalog_info('loja-ct') -> 'hours_state' ->> 'open') || ' ' || ((public.public_catalog_info('loja-ct') -> 'hours_state') ? 'opens')::text$q$, 'OK=false true');
select pg_temp.chk('vitrine continua com produtos, adicionais, entrega e estilo', $q$select (jsonb_array_length(i -> 'products'))::text || ' ' || (i ? 'addons')::text || ' ' || (i ? 'delivery')::text || ' ' || (i ? 'style')::text from public.public_catalog_info('loja-ct') i$q$, 'OK=1 true true true');

-- ---------------------------------------------------------------- pedido: horário
update public.catalog_settings set min_order = 0, payment_methods = '{pix,dinheiro,cartao_entrega}' where company_id = 'cacacaca-1000-0000-0000-00000000000a';
create temp table antes as select count(*) n from public.catalog_orders;
select pg_temp.chk('fechada agora: pedido recusado', $q$select pg_temp.pedir()$q$, 'OK=outside_hours');
select pg_temp.chk('fechada: a regra vem antes da conferencia dos dados', $q$select pg_temp.pedir('1', 'pix', '123')$q$, 'OK=outside_hours');
update public.catalog_settings set accept_when_closed = true where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('fechada mas a loja recebe mesmo assim: entra', $q$select pg_temp.pedir()$q$, 'OK=ok');
update public.catalog_settings set accept_when_closed = false, hours = pg_temp.hoje(interval '-1 hour', interval '1 hour') where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('aberta agora: entra', $q$select pg_temp.pedir()$q$, 'OK=ok');
update public.catalog_settings set hours = pg_temp.hoje(interval '-3 hours', interval '-1 hour') where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('ja fechou (fechou ha 1h): recusado', $q$select pg_temp.pedir()$q$, 'OK=outside_hours');
update public.catalog_settings set hours = null where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('sem horario cadastrado: sempre recebe', $q$select pg_temp.pedir()$q$, 'OK=ok');

-- ---------------------------------------------------------------- pedido: mínimo
update public.catalog_settings set min_order = 30 where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('abaixo do minimo: recusa e diz o minimo', $q$select pg_temp.pedir('1')$q$, 'OK=min_order 30.00');
select pg_temp.chk('acima do minimo: entra', $q$select pg_temp.pedir('2')$q$, 'OK=ok');
update public.catalog_settings set min_order = 25.50 where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('exatamente o minimo: entra', $q$select pg_temp.pedir('1')$q$, 'OK=ok');
update public.catalog_settings set min_order = 25.51 where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('um centavo abaixo: recusa', $q$select pg_temp.pedir('1')$q$, 'OK=min_order 25.51');
update public.catalog_settings set min_order = 30, delivery_fee_type = 'fixed', delivery_fee_value = 10 where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('a taxa de entrega nao conta para o minimo (25,50 + 10 > 30)', $q$select pg_temp.pedir('1')$q$, 'OK=min_order 30.00');
update public.catalog_settings set min_order = 0, delivery_fee_type = 'disabled', delivery_fee_value = 0 where company_id = 'cacacaca-1000-0000-0000-00000000000a';

-- ---------------------------------------------------------------- pedido: formas de pagamento
update public.catalog_settings set payment_methods = '{pix,dinheiro}' where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('forma aceita: entra', $q$select pg_temp.pedir('1', 'dinheiro')$q$, 'OK=ok');
select pg_temp.chk('forma que a loja nao aceita', $q$select pg_temp.pedir('1', 'cartao_entrega')$q$, 'OK=payment');
select pg_temp.chk('forma desconhecida continua invalida', $q$select pg_temp.pedir('1', 'boleto')$q$, 'OK=invalid');
update public.catalog_settings set payment_methods = '{cartao_entrega}' where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('so cartao: pix recusado', $q$select pg_temp.pedir('1', 'pix')$q$, 'OK=payment');
select pg_temp.chk('so cartao: cartao entra', $q$select pg_temp.pedir('1', 'cartao_entrega')$q$, 'OK=ok');
select pg_temp.chk('pedidos recusados nao gravaram nada (gravados: 7 = fechada+aceita, aberta, sem horario, acima, exato, dinheiro, cartao)', $q$select (count(*) - (select n from antes))::text from public.catalog_orders$q$, 'OK=7');

-- ---------------------------------------------------------------- quem não pode
update public.catalog_settings set hours = pg_temp.hrs('-,08:00>12:00,-,-,-,-,-'), min_order = 5, payment_methods = '{pix}' where company_id = 'cacacaca-1000-0000-0000-00000000000a';
set local role authenticated;
select pg_temp.como(2);
select pg_temp.chk('funcionario nao muda as regras', $q$select pg_temp.salvar('{"min_order": "99"}')$q$, 'ERR=');
select pg_temp.chk('funcionario nao grava direto na tabela', $q$update public.catalog_settings set min_order = 99 where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'ERR=permission denied');
select pg_temp.como(3);
select pg_temp.chk('outra empresa nao enxerga as regras', $q$select count(*)::text from public.catalog_settings where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK=0');
select pg_temp.chk('outra empresa nao salva nas regras da loja A', $q$select pg_temp.salvar('{"min_order": "99"}')$q$, 'ERR=');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('regras do dono ficaram como estavam', $q$select pg_temp.regras()$q$, 'OK=7 false 5.00 {pix}');

-- ---------------------------------------------------------------- visitante e colunas
set local role anon;
select pg_temp.chk('visitante nao executa a vitrine', $q$select public.public_catalog_info('loja-ct')::text$q$, 'ERR=permission denied');
select pg_temp.chk('visitante nao salva', $q$select pg_temp.salvar('{"min_order": "1"}')$q$, 'ERR=permission denied');
select pg_temp.chk('visitante nao executa a funcao do horario', $q$select public.catalog_hours_state(null, now()::timestamp)::text$q$, 'ERR=permission denied');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('coluna: horario com 3 dias', $q$update public.catalog_settings set hours = '[null,null,null]' where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'ERR=catalog_settings_hours_check');
select pg_temp.chk('coluna: minimo negativo', $q$update public.catalog_settings set min_order = -1 where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'ERR=catalog_settings_min_order_check');
select pg_temp.chk('coluna: sem nenhuma forma', $q$update public.catalog_settings set payment_methods = '{}' where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'ERR=catalog_settings_payment_methods_check');
select pg_temp.chk('coluna: forma desconhecida', $q$update public.catalog_settings set payment_methods = '{pix,boleto}' where company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'ERR=catalog_settings_payment_methods_check');
select pg_temp.chk('anon nao executa salvar', $q$select has_function_privilege('anon', 'public.save_catalog_settings(boolean,text,text,text,numeric,jsonb,text,text,jsonb)', 'execute')::text$q$, 'OK=false');
select pg_temp.chk('logado executa salvar', $q$select has_function_privilege('authenticated', 'public.save_catalog_settings(boolean,text,text,text,numeric,jsonb,text,text,jsonb)', 'execute')::text$q$, 'OK=true');
select pg_temp.chk('logado nao executa a funcao do horario', $q$select has_function_privilege('authenticated', 'public.catalog_hours_state(jsonb,timestamp)', 'execute')::text$q$, 'OK=false');
select pg_temp.chk('so existe uma versao de salvar', $q$select count(*)::text from pg_proc where proname = 'save_catalog_settings'$q$, 'OK=1');

do $$
declare total int; falhas int; lista text;
begin
  select count(*), count(*) filter (where not ok), coalesce(string_agg(case when not ok then n || ' ' || label || ' => ' || got end, E'\n' order by n), '') into total, falhas, lista from r;
  raise exception E'RESULT: % casos, % falhas\n%', total, falhas, lista;
end $$;
rollback;
