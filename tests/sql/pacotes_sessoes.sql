-- =============================================================================
-- Bateria SQL — pacotes de sessões (20261129150000_pacotes_sessoes). Rodar em uma CÓPIA do banco. Transação que termina
-- em erro proposital (RESULT: ...): nada persiste.
-- Atalhos: A = empresa de teste; B = outra empresa. Clientes a e b (em A) e cb (em B). Serviços 1 (50, custo 10, 30 min),
-- 2 (100,10, custo 20, 60 min), 3 (inativo), 4 (50, custo 5, 20 min). Profissional 1 faz tudo (serviço 1: 45 min, R$ 60);
-- profissional 2 só o serviço 1.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('adadadad-0000-0000-0000-000000000001', 'pk_owner', 'PK Dono', 'pk-owner@example.invalid', 'user', 'active'),
  ('adadadad-0000-0000-0000-000000000002', 'pk_func', 'PK Func', 'pk-func@example.invalid', 'user', 'active'),
  ('adadadad-0000-0000-0000-000000000003', 'pk_outro', 'PK Outro', 'pk-outro@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('adadadad-1000-0000-0000-00000000000a', '[PKTEST] A', 'other', 'active'),
  ('adadadad-1000-0000-0000-00000000000b', '[PKTEST] B', 'other', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (id, company_id, user_id, role) values
  ('adadadad-4000-0000-0000-000000000001', 'adadadad-1000-0000-0000-00000000000a', 'adadadad-0000-0000-0000-000000000001', 'owner'),
  ('adadadad-4000-0000-0000-000000000002', 'adadadad-1000-0000-0000-00000000000a', 'adadadad-0000-0000-0000-000000000002', 'employee'),
  ('adadadad-4000-0000-0000-000000000003', 'adadadad-1000-0000-0000-00000000000b', 'adadadad-0000-0000-0000-000000000003', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  select c, (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual'
    from unnest(array['adadadad-1000-0000-0000-00000000000a', 'adadadad-1000-0000-0000-00000000000b']::uuid[]) c;
insert into public.customers (id, company_id, name, status) values
  ('adadadad-3000-0000-0000-0000000000a1', 'adadadad-1000-0000-0000-00000000000a', 'PK Cliente A', 'active'),
  ('adadadad-3000-0000-0000-0000000000a2', 'adadadad-1000-0000-0000-00000000000a', 'PK Cliente B', 'active'),
  ('adadadad-3000-0000-0000-0000000000a3', 'adadadad-1000-0000-0000-00000000000a', 'PK Cliente Inativo', 'inactive'),
  ('adadadad-3000-0000-0000-0000000000b1', 'adadadad-1000-0000-0000-00000000000b', 'PK Cliente Alheio', 'active');
insert into public.services (id, company_id, name, sale_price, cost_price, duration_minutes, status) values
  ('adadadad-2000-0000-0000-000000000001', 'adadadad-1000-0000-0000-00000000000a', 'PK S1', 50, 10, 30, 'active'),
  ('adadadad-2000-0000-0000-000000000002', 'adadadad-1000-0000-0000-00000000000a', 'PK S2', 100.10, 20, 60, 'active'),
  ('adadadad-2000-0000-0000-000000000003', 'adadadad-1000-0000-0000-00000000000a', 'PK Inativo', 10, 0, 10, 'inactive'),
  ('adadadad-2000-0000-0000-000000000004', 'adadadad-1000-0000-0000-00000000000a', 'PK S4', 50, 5, 20, 'active'),
  ('adadadad-2000-0000-0000-00000000000b', 'adadadad-1000-0000-0000-00000000000b', 'PK Alheio', 10, 0, 10, 'active');
-- o banco cria uma ficha profissional para o dono: trocada pelas fichas de ids conhecidos
delete from public.professional_profiles where company_id = 'adadadad-1000-0000-0000-00000000000a';
insert into public.professional_profiles (id, company_id, company_member_id, display_name) values
  ('adadadad-6000-0000-0000-000000000001', 'adadadad-1000-0000-0000-00000000000a', 'adadadad-4000-0000-0000-000000000001', 'PK Pro'),
  ('adadadad-6000-0000-0000-000000000002', 'adadadad-1000-0000-0000-00000000000a', 'adadadad-4000-0000-0000-000000000002', 'PK Pro Só S1');
insert into public.professional_services (professional_id, service_id, duration_override_minutes, price_override) values
  ('adadadad-6000-0000-0000-000000000001', 'adadadad-2000-0000-0000-000000000001', 45, 60),
  ('adadadad-6000-0000-0000-000000000001', 'adadadad-2000-0000-0000-000000000002', null, null),
  ('adadadad-6000-0000-0000-000000000001', 'adadadad-2000-0000-0000-000000000004', null, null),
  ('adadadad-6000-0000-0000-000000000002', 'adadadad-2000-0000-0000-000000000001', null, null);
insert into public.professional_availability (professional_id, weekday, start_time, end_time)
  select p, d, '08:00', '18:00' from generate_series(0, 6) d, unnest(array['adadadad-6000-0000-0000-000000000001', 'adadadad-6000-0000-0000-000000000002']::uuid[]) p;

create temp table r (n serial, label text, ok boolean, got text);
grant all on r to authenticated, anon;
grant all on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.chk(l text, q text, e text) returns void language plpgsql as $$
declare v text; got text;
begin
  begin execute q into v; got := 'OK=' || coalesce(v, 'null');
  exception when others then got := 'ERR=' || sqlerrm; end;
  insert into r(label, got, ok) values (l, left(got, 220), case when e like 'ERR=%' then got like 'ERR=%' and position(substr(e, 5) in got) > 0 else got = e end);
end $$;
create temp table ids (nome text primary key, id uuid);
grant all on ids to authenticated, anon;
insert into ids values ('c_a', 'adadadad-3000-0000-0000-0000000000a1'), ('c_b', 'adadadad-3000-0000-0000-0000000000a2'),
  ('c_inativo', 'adadadad-3000-0000-0000-0000000000a3'), ('c_cb', 'adadadad-3000-0000-0000-0000000000b1');

-- horário daqui a d dias (padrão 7), em São Paulo
create or replace function pg_temp.quando(h text, d int default 7) returns timestamptz language sql stable as $$
  select (((now() at time zone 'America/Sao_Paulo')::date + d) + h::time) at time zone 'America/Sao_Paulo' $$;
create or replace function pg_temp.it(n int, sessoes int) returns jsonb language sql immutable as $$
  select jsonb_build_object('service_id', 'adadadad-2000-0000-0000-00000000000' || n, 'sessions', sessoes) $$;
create or replace function pg_temp.s(n int, q text default null, p text default null) returns jsonb language sql immutable as $$
  select jsonb_strip_nulls(jsonb_build_object('type', 'service', 'id', 'adadadad-2000-0000-0000-00000000000' || n, 'quantity', q, 'unit_price', p)) $$;
create or replace function pg_temp.cred(pkg text, n int) returns text language sql security definer as $$
  select k.id::text from public.customer_package_credits k join ids on ids.id = k.customer_package_id
   where ids.nome = pkg and k.service_id = ('adadadad-2000-0000-0000-00000000000' || n)::uuid $$;
-- sessão do pacote pkg para o serviço n (outro serviço, quantidade ou texto de crédito para os casos de erro)
create or replace function pg_temp.ses(pkg text, n int, svc int default null, q text default '1', credito text default null) returns jsonb language sql stable as $$
  select jsonb_build_object('type', 'service', 'id', 'adadadad-2000-0000-0000-00000000000' || coalesce(svc, n), 'quantity', q,
                            'package_credit_id', coalesce(credito, pg_temp.cred(pkg, n))) $$;
create or replace function pg_temp.modelo(apelido text, titulo text, preco numeric, dias int, itens jsonb, antigo text default null, st public.service_status default 'active') returns text language plpgsql as $$
declare m public.service_packages;
begin
  m := public.save_service_package((select id from ids where ids.nome = antigo), titulo, preco, dias, itens, st);
  insert into ids values (apelido, m.id) on conflict (nome) do update set id = excluded.id;
  return m.name || ' ' || m.price || ' ' || coalesce(m.validity_days::text, '-') || ' ' || (select count(*) from public.service_package_items i where i.package_id = m.id);
end $$;
create or replace function pg_temp.vende(apelido text, cli text, modelo text, preco numeric default null, m public.sale_payment_method default null) returns text language plpgsql as $$
declare v public.customer_packages;
begin
  v := public.sell_customer_package((select id from ids where nome = 'c_' || cli), (select id from ids where nome = vende.modelo), preco, m);
  insert into ids values (apelido, v.id) on conflict (nome) do update set id = excluded.id;
  return v.status || ' ' || v.price || ' dias=' || coalesce((v.expires_on - public.today_sao_paulo())::text, '-');
end $$;
create or replace function pg_temp.cria(apelido text, h text, itens jsonb, pro text default '1', cli text default 'a', d int default 7) returns text language plpgsql as $$
declare a public.appointments;
begin
  a := public.create_appointment_with_items((select id from ids where nome = 'c_' || cli),
         case when pro is null then null else ('adadadad-6000-0000-0000-00000000000' || pro)::uuid end, pg_temp.quando(h, d), itens, null, null);
  insert into ids values (apelido, a.id) on conflict (nome) do update set id = excluded.id;
  return a.price::text || ' ' || a.duration_minutes || ' ' || right(a.service_id::text, 1);
end $$;
create or replace function pg_temp.muda(nome text, itens jsonb) returns text language plpgsql as $$
declare a public.appointments;
begin
  a := public.set_appointment_items((select id from ids i where i.nome = muda.nome), itens, null);
  return a.price::text || ' ' || a.duration_minutes;
end $$;
create or replace function pg_temp.saldo(pkg text, n int) returns text language sql security definer as $$
  select b.used || '/' || b.reserved || '/' || b.remaining from public.customer_package_credit_balances b join ids on ids.id = b.customer_package_id
   where ids.nome = pkg and b.service_id = ('adadadad-2000-0000-0000-00000000000' || n)::uuid $$;
create or replace function pg_temp.estado(nome text) returns text language sql security definer as $$
  select a.status::text || ' ' || a.price || ' venda=' || (a.sale_id is not null) || ' itens=' || (select count(*) from public.appointment_items i where i.appointment_id = a.id)
         || ' sessoes=' || (select count(*) from public.appointment_items i where i.appointment_id = a.id and i.package_credit_id is not null)
    from public.appointments a join ids on ids.id = a.id where ids.nome = estado.nome $$;
create or replace function pg_temp.conclui(nome text, m public.sale_payment_method default null) returns text language sql as $$
  select (public.complete_appointment((select id from ids i where i.nome = conclui.nome), m)).status::text $$;
create or replace function pg_temp.status(nome text, st public.appointment_status) returns text language sql as $$
  select (public.set_appointment_status((select id from ids i where i.nome = status.nome), st, 'teste')).status::text $$;
create or replace function pg_temp.venda_do(nome text) returns text language sql security definer as $$
  select s.status::text || ' ' || s.total_amount || ' custo=' || s.total_cost || ' ' || s.payment_status::text || ' itens=' ||
         (select string_agg(i.description || ' =' || i.total_amount, ' | ' order by i.description) from public.sale_items i where i.sale_id = s.id)
    from public.sales s where s.id = (select sale_id from public.customer_packages p join ids on ids.id = p.id where ids.nome = venda_do.nome) $$;
create or replace function pg_temp.venda_atend(nome text) returns text language sql security definer as $$
  select s.status::text || ' ' || s.total_amount || ' ' || s.payment_status::text || ' itens=' ||
         (select string_agg(i.description || ' =' || i.total_amount, ' | ' order by i.description) from public.sale_items i where i.sale_id = s.id)
    from public.sales s join public.appointments a on a.sale_id = s.id join ids on ids.id = a.id where ids.nome = venda_atend.nome $$;
create or replace function pg_temp.pacote(nome text) returns text language sql security definer as $$
  select p.status || ' ' || coalesce(p.expires_on - public.today_sao_paulo(), -999) from public.customer_packages p join ids on ids.id = p.id where ids.nome = pacote.nome $$;
create or replace function pg_temp.vence_em(nome text, dias int) returns text language plpgsql security definer as $$
begin
  update public.customer_packages p set expires_on = public.today_sao_paulo() + vence_em.dias from ids where ids.id = p.id and ids.nome = vence_em.nome;
  return 'ok';
end $$;
create or replace function pg_temp.contagem() returns text language sql security definer as $$
  select (select count(*) from public.service_packages where company_id = 'adadadad-1000-0000-0000-00000000000a') || ' modelos, ' ||
         (select count(*) from public.customer_packages where company_id = 'adadadad-1000-0000-0000-00000000000a') || ' pacotes, ' ||
         (select count(*) from public.sales where company_id = 'adadadad-1000-0000-0000-00000000000a') || ' vendas, ' ||
         (select count(*) from public.appointments where company_id = 'adadadad-1000-0000-0000-00000000000a') || ' agend' $$;
create or replace function pg_temp.comissao() returns text language sql security definer as $$
  select count(*) || ' ' || coalesce(sum((i ->> 'base')::numeric), 0) || ' ' || coalesce(sum((i ->> 'commission')::numeric), 0)
    from jsonb_array_elements(public.report_commission('adadadad-1000-0000-0000-00000000000a', now() - interval '1 day', now() + interval '90 days') -> 'items') i
   where i ->> 'kind' = 'session' $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"pk_owner","role":"authenticated"}', true);

-- ------------------------------------------------------------------ modelos de pacote
-- 4 sessões do serviço 1 + 2 do serviço 2 por R$ 400, validade 30 dias
select pg_temp.chk('dono cria o modelo', $q$select pg_temp.modelo('m1', 'PK Pacote 4+2', 400, 30, jsonb_build_array(pg_temp.it(1, 4), pg_temp.it(2, 2)))$q$, 'OK=PK Pacote 4+2 400.00 30 2');
select pg_temp.chk('modelo sem validade', $q$select pg_temp.modelo('m2', 'PK Só S1', 90, null, jsonb_build_array(pg_temp.it(1, 2)))$q$, 'OK=PK Só S1 90.00 - 1');
select pg_temp.chk('modelo de três serviços (para os centavos)', $q$select pg_temp.modelo('m3', 'PK Três', 100, 60, jsonb_build_array(pg_temp.it(1, 1), pg_temp.it(2, 1), pg_temp.it(4, 1)))$q$, 'OK=PK Três 100.00 60 3');
select pg_temp.chk('modelo sem validade, serviço 4 (para testar profissional e datas distantes)', $q$select pg_temp.modelo('m5', 'PK Sem validade', 50, null, jsonb_build_array(pg_temp.it(4, 2)))$q$, 'OK=PK Sem validade 50.00 - 1');
select pg_temp.chk('editar troca os serviços', $q$select pg_temp.modelo('m2', 'PK Só S1 v2', 90, 10, jsonb_build_array(pg_temp.it(1, 3)), 'm2')$q$, 'OK=PK Só S1 v2 90.00 10 1');
select pg_temp.chk('nome vazio', $q$select pg_temp.modelo('x', '  ', 10, null, jsonb_build_array(pg_temp.it(1, 1)))$q$, 'ERR=Informe o nome');
select pg_temp.chk('preço negativo', $q$select pg_temp.modelo('x', 'x', -1, null, jsonb_build_array(pg_temp.it(1, 1)))$q$, 'ERR=Preço inválido');
select pg_temp.chk('preço com 3 casas', $q$select pg_temp.modelo('x', 'x', 1.234, null, jsonb_build_array(pg_temp.it(1, 1)))$q$, 'ERR=Preço inválido');
select pg_temp.chk('validade zero', $q$select pg_temp.modelo('x', 'x', 10, 0, jsonb_build_array(pg_temp.it(1, 1)))$q$, 'ERR=Validade');
select pg_temp.chk('sem serviços', $q$select pg_temp.modelo('x', 'x', 10, null, '[]'::jsonb)$q$, 'ERR=de 1 a 20 serviços');
select pg_temp.chk('objeto no lugar da lista', $q$select pg_temp.modelo('x', 'x', 10, null, '{}'::jsonb)$q$, 'ERR=de 1 a 20 serviços');
select pg_temp.chk('21 serviços', $q$select pg_temp.modelo('x', 'x', 10, null, (select jsonb_agg(pg_temp.it(1, 1)) from generate_series(1, 21)))$q$, 'ERR=de 1 a 20 serviços');
select pg_temp.chk('serviço repetido', $q$select pg_temp.modelo('x', 'x', 10, null, jsonb_build_array(pg_temp.it(1, 1), pg_temp.it(1, 2)))$q$, 'ERR=Serviço repetido');
select pg_temp.chk('serviço inativo', $q$select pg_temp.modelo('x', 'x', 10, null, jsonb_build_array(pg_temp.it(3, 1)))$q$, 'ERR=Serviço ativo não encontrado');
select pg_temp.chk('serviço de outra empresa', $q$select pg_temp.modelo('x', 'x', 10, null, jsonb_build_array(pg_temp.it(0, 1) || '{"service_id":"adadadad-2000-0000-0000-00000000000b"}'))$q$, 'ERR=Serviço ativo não encontrado');
select pg_temp.chk('0 sessões', $q$select pg_temp.modelo('x', 'x', 10, null, jsonb_build_array(pg_temp.it(1, 0)))$q$, 'ERR=Sessões');
select pg_temp.chk('100 sessões', $q$select pg_temp.modelo('x', 'x', 10, null, jsonb_build_array(pg_temp.it(1, 100)))$q$, 'ERR=Sessões');
select pg_temp.chk('sessões em texto', $q$select pg_temp.modelo('x', 'x', 10, null, '[{"service_id":"adadadad-2000-0000-0000-000000000001","sessions":"a"}]')$q$, 'ERR=Serviço do pacote inválido');
select pg_temp.chk('item que não é objeto', $q$select pg_temp.modelo('x', 'x', 10, null, '[1]')$q$, 'ERR=Serviço do pacote inválido');
select pg_temp.chk('modelo de outra empresa não é editado', $q$select public.save_service_package(gen_random_uuid(), 'x', 10, null, jsonb_build_array(pg_temp.it(1, 1)))::text$q$, 'ERR=Pacote não encontrado');
select pg_temp.chk('recusas não deixaram sobra', $q$select pg_temp.contagem()$q$, 'OK=4 modelos, 0 pacotes, 0 vendas, 0 agend');
select pg_temp.chk('desativa o modelo m2', $q$select pg_temp.modelo('m2', 'PK Só S1 v2', 90, 10, jsonb_build_array(pg_temp.it(1, 3)), 'm2', 'inactive')$q$, 'OK=PK Só S1 v2 90.00 10 1');
select pg_temp.chk('modelo inativo não vende', $q$select pg_temp.vende('x', 'a', 'm2')$q$, 'ERR=Pacote ativo não encontrado');
select pg_temp.chk('reativa o modelo m2', $q$select pg_temp.modelo('m2', 'PK Só S1 v2', 90, 10, jsonb_build_array(pg_temp.it(1, 3)), 'm2')$q$, 'OK=PK Só S1 v2 90.00 10 1');

select set_config('request.jwt.claims', '{"sub":"pk_func","role":"authenticated"}', true);
select pg_temp.chk('funcionário não cria modelo', $q$select pg_temp.modelo('x', 'x', 10, null, jsonb_build_array(pg_temp.it(1, 1)))$q$, 'ERR=Apenas dono ou administrador');

-- ------------------------------------------------------------------ vender o pacote (funcionário vende)
-- pesos: serviço 1 = 50 × 4 = 200; serviço 2 = 100,10 × 2 = 200,20; total 400,20. Linhas de 199,90 e 200,10 = 400,00.
select pg_temp.chk('funcionário vende, pago no Pix', $q$select pg_temp.vende('p1', 'a', 'm1', null, 'pix')$q$, 'OK=active 400.00 dias=30');
select pg_temp.chk('venda de uma linha por serviço, soma = preço, custo das sessões',
  $q$select pg_temp.venda_do('p1')$q$, 'OK=completed 400.00 custo=80.00 paid itens=Pacote PK Pacote 4+2 — PK S1 (4 sessões) =199.90 | Pacote PK Pacote 4+2 — PK S2 (2 sessões) =200.10');
select pg_temp.chk('saldo do serviço 1', $q$select pg_temp.saldo('p1', 1)$q$, 'OK=0/0/4');
select pg_temp.chk('saldo do serviço 2', $q$select pg_temp.saldo('p1', 2)$q$, 'OK=0/0/2');
select pg_temp.chk('preço combinado e sem pagamento (fica a receber)', $q$select pg_temp.vende('p2', 'a', 'm2', 80)$q$, 'OK=active 80.00 dias=10');
select pg_temp.chk('venda a receber', $q$select pg_temp.venda_do('p2')$q$, 'OK=completed 80.00 custo=30.00 pending itens=Pacote PK Só S1 v2 — PK S1 (3 sessões) =80.00');
select pg_temp.chk('pacote de grátis', $q$select pg_temp.vende('p3', 'b', 'm2', 0)$q$, 'OK=active 0.00 dias=10');
select pg_temp.chk('três serviços: os centavos somam o preço', $q$select pg_temp.vende('p4', 'b', 'm3', null, 'pix')$q$, 'OK=active 100.00 dias=60');
select pg_temp.chk('linhas do pacote de três somam 100,00',
  $q$select sum(k.line_total)::text from public.customer_package_credits k join ids on ids.id = k.customer_package_id where ids.nome = 'p4'$q$, 'OK=100.00');
select pg_temp.chk('pacote sem validade', $q$select pg_temp.vende('p5', 'a', 'm5', null, 'pix')$q$, 'OK=active 50.00 dias=-');
select pg_temp.chk('cliente de outra empresa', $q$select pg_temp.vende('x', 'cb', 'm1')$q$, 'ERR=Cliente inválido');
select pg_temp.chk('cliente inativo', $q$select pg_temp.vende('x', 'inativo', 'm1')$q$, 'ERR=Cliente inválido');
select pg_temp.chk('preço negativo', $q$select pg_temp.vende('x', 'a', 'm1', -5)$q$, 'ERR=Preço inválido');
select pg_temp.chk('valor sem forma de pagamento', $q$select public.sell_customer_package('adadadad-3000-0000-0000-0000000000a1', (select id from ids where nome = 'm1'), null, null, 10)::text$q$, 'ERR=Informe a forma de pagamento');
select pg_temp.chk('modelo inexistente', $q$select public.sell_customer_package('adadadad-3000-0000-0000-0000000000a1', gen_random_uuid())::text$q$, 'ERR=Pacote ativo não encontrado');
select pg_temp.chk('recusas não criaram venda', $q$select pg_temp.contagem()$q$, 'OK=4 modelos, 5 pacotes, 5 vendas, 0 agend');

-- ------------------------------------------------------------------ agendar sessões
select pg_temp.chk('sessão do serviço 1 com a profissional 1: preço 0, 45 min', $q$select pg_temp.cria('a1', '09:00', jsonb_build_array(pg_temp.ses('p1', 1)))$q$, 'OK=0.00 45 1');
select pg_temp.chk('uma reservada, três sobram', $q$select pg_temp.saldo('p1', 1)$q$, 'OK=0/1/3');
select pg_temp.chk('estado do atendimento', $q$select pg_temp.estado('a1')$q$, 'OK=scheduled 0.00 venda=false itens=1 sessoes=1');
select pg_temp.chk('sessão + serviço pago: só o pago soma', $q$select pg_temp.cria('a2', '11:00', jsonb_build_array(pg_temp.ses('p1', 1), pg_temp.s(2)))$q$, 'OK=100.10 105 1');
select pg_temp.chk('duas reservadas', $q$select pg_temp.saldo('p1', 1)$q$, 'OK=0/2/2');
select pg_temp.chk('sem profissional também vale', $q$select pg_temp.cria('a3', '09:00', jsonb_build_array(pg_temp.ses('p1', 2)), null, 'a', 8)$q$, 'OK=0.00 60 2');
select pg_temp.chk('segunda sessão do serviço 2 + serviço pago (sem profissional: preço de tabela)', $q$select pg_temp.cria('a4', '09:00', jsonb_build_array(pg_temp.ses('p1', 2), pg_temp.s(1)), null, 'a', 9)$q$, 'OK=50.00 90 2');
select pg_temp.chk('serviço 2 sem sobra', $q$select pg_temp.saldo('p1', 2)$q$, 'OK=0/2/0');
select pg_temp.chk('terceira sessão do serviço 2 recusada', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p1', 2)), null, 'a', 10)$q$, 'ERR=não tem mais sessões');
select pg_temp.chk('quatro sessões no mesmo pedido, só há três',
  $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p2', 1), pg_temp.ses('p2', 1), pg_temp.ses('p2', 1), pg_temp.ses('p2', 1)), '1', 'a', 8)$q$, 'ERR=não tem mais sessões');
select pg_temp.chk('pacote de outro cliente', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p3', 1)), '1', 'a', 11)$q$, 'ERR=de outro cliente');
select pg_temp.chk('sem cliente', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p2', 1)), '1', null, 11)$q$, 'ERR=Escolha o cliente');
select pg_temp.chk('crédito de um serviço em outro serviço', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p2', 1, 4)), '1', 'a', 11)$q$, 'ERR=outro serviço');
select pg_temp.chk('quantidade 2', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p2', 1, null, '2')), '1', 'a', 11)$q$, 'ERR=quantidade 1');
select pg_temp.chk('crédito que não é uuid', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p2', 1, null, '1', 'zzz')), '1', 'a', 11)$q$, 'ERR=Item inválido');
select pg_temp.chk('crédito inexistente', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p2', 1, null, '1', gen_random_uuid()::text)), '1', 'a', 11)$q$, 'ERR=Pacote não encontrado');
select pg_temp.chk('crédito em produto', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.s(1), '{"type":"product","id":"adadadad-2000-0000-0000-000000000001","package_credit_id":"adadadad-2000-0000-0000-000000000001"}'::jsonb), '1', 'a', 11)$q$, 'ERR=Item inválido');
select pg_temp.chk('profissional que não faz o serviço do pacote', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p5', 4)), '2', 'a', 11)$q$, 'ERR=não está habilitado');
select pg_temp.chk('recusas não deixaram sobra', $q$select pg_temp.contagem()$q$, 'OK=4 modelos, 5 pacotes, 5 vendas, 4 agend');

-- vencimento
select pg_temp.chk('o pacote p2 passa a vencer em 3 dias', $q$select pg_temp.vence_em('p2', 3)$q$, 'OK=ok');
select pg_temp.chk('...dentro da validade', $q$select pg_temp.cria('v1', '09:00', jsonb_build_array(pg_temp.ses('p2', 1)), '1', 'a', 2)$q$, 'OK=0.00 45 1');
select pg_temp.chk('...no último dia', $q$select pg_temp.cria('v2', '12:00', jsonb_build_array(pg_temp.ses('p2', 1)), '1', 'a', 3)$q$, 'OK=0.00 45 1');
select pg_temp.chk('...depois do vencimento', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p2', 1)), '1', 'a', 4)$q$, 'ERR=vencido para esta data');
select pg_temp.chk('funcionário não prorroga', $q$select public.extend_customer_package((select id from ids where nome = 'p2'), public.today_sao_paulo() + 10)::text$q$, 'ERR=Apenas dono ou administrador');

select set_config('request.jwt.claims', '{"sub":"pk_owner","role":"authenticated"}', true);
select pg_temp.chk('dono prorroga', $q$select (public.extend_customer_package((select id from ids where nome = 'p2'), public.today_sao_paulo() + 10)).expires_on - public.today_sao_paulo()$q$, 'OK=10');
select pg_temp.chk('...e agora cabe', $q$select pg_temp.cria('v3', '15:00', jsonb_build_array(pg_temp.ses('p2', 1)), '1', 'a', 4)$q$, 'OK=0.00 45 1');
select pg_temp.chk('data passada recusada', $q$select public.extend_customer_package((select id from ids where nome = 'p2'), public.today_sao_paulo() - 1)::text$q$, 'ERR=data de validade futura');
select pg_temp.chk('pacote sem validade aceita data distante', $q$select pg_temp.cria('s1', '09:00', jsonb_build_array(pg_temp.ses('p5', 4)), '1', 'a', 60)$q$, 'OK=0.00 20 4');
select pg_temp.chk('o saldo do p2 está esgotado: três reservadas', $q$select pg_temp.saldo('p2', 1)$q$, 'OK=0/3/0');

-- trocar a lista: o que o próprio atendimento já reserva não conta contra ele
select pg_temp.chk('regravar a mesma sessão não conta em dobro (saldo do serviço 2 está esgotado)',
  $q$select pg_temp.muda('a3', jsonb_build_array(pg_temp.ses('p1', 2)))$q$, 'OK=0.00 60');
select pg_temp.chk('trocar a sessão por serviço pago libera o saldo', $q$select pg_temp.muda('a3', jsonb_build_array(pg_temp.s(2)))$q$, 'OK=100.10 60');
select pg_temp.chk('saldo voltou', $q$select pg_temp.saldo('p1', 2)$q$, 'OK=0/1/1');
select pg_temp.chk('e volta a usar', $q$select pg_temp.muda('a3', jsonb_build_array(pg_temp.ses('p1', 2)))$q$, 'OK=0.00 60');

-- cancelar devolve; remarcar não muda o saldo
select pg_temp.chk('cancelar o atendimento devolve a sessão', $q$select pg_temp.status('a3', 'cancelled') || ' ' || pg_temp.saldo('p1', 2)$q$, 'OK=cancelled 0/1/1');

-- ------------------------------------------------------------------ concluir
select pg_temp.chk('só sessão: conclui sem venda e sem pagamento', $q$select pg_temp.conclui('a1')$q$, 'OK=completed');
select pg_temp.chk('estado: concluído, sem venda, sessão guardada', $q$select pg_temp.estado('a1')$q$, 'OK=completed 0.00 venda=false itens=1 sessoes=1');
select pg_temp.chk('uma usada', $q$select pg_temp.saldo('p1', 1)$q$, 'OK=1/1/2');
select pg_temp.chk('concluir de novo não muda nada', $q$select pg_temp.conclui('a1', 'pix') || ' ' || pg_temp.saldo('p1', 1) || ' ' || pg_temp.contagem()$q$, 'OK=completed 1/1/2 4 modelos, 5 pacotes, 5 vendas, 8 agend');
select pg_temp.chk('forma de pagamento sem nada a pagar é ignorada, e nenhuma venda nasce', $q$select pg_temp.conclui('v1', 'pix') || ' ' || pg_temp.contagem()$q$, 'OK=completed 4 modelos, 5 pacotes, 5 vendas, 8 agend');
select pg_temp.chk('concluído não aceita mudar a lista', $q$select pg_temp.muda('a1', jsonb_build_array(pg_temp.s(1)))$q$, 'ERR=Só um atendimento agendado');
select pg_temp.chk('sessão + serviço pago: a venda leva só o pago', $q$select pg_temp.conclui('a2', 'pix')$q$, 'OK=completed');
select pg_temp.chk('venda do atendimento', $q$select pg_temp.venda_atend('a2')$q$, 'OK=completed 100.10 paid itens=PK S2 =100.10');
select pg_temp.chk('a sessão foi usada', $q$select pg_temp.saldo('p1', 1)$q$, 'OK=2/0/2');
select pg_temp.chk('cancelar a venda do atendimento reabre com a sessão reservada',
  $q$select (public.cancel_sale((select a.sale_id from public.appointments a join ids on ids.id = a.id where ids.nome = 'a2'), 'teste')).status::text || ' ' || pg_temp.estado('a2') || ' ' || pg_temp.saldo('p1', 1)$q$,
  'OK=cancelled scheduled 100.10 venda=false itens=2 sessoes=1 1/1/2');

-- estornar a sessão (só dono e administrador)
select set_config('request.jwt.claims', '{"sub":"pk_func","role":"authenticated"}', true);
select pg_temp.chk('funcionário não estorna', $q$select public.reopen_package_session((select id from ids where nome = 'a1'))::text$q$, 'ERR=Apenas dono ou administrador');
select set_config('request.jwt.claims', '{"sub":"pk_owner","role":"authenticated"}', true);
select pg_temp.chk('dono estorna a sessão concluída sem venda', $q$select (public.reopen_package_session((select id from ids where nome = 'a1'))).status::text || ' ' || pg_temp.saldo('p1', 1)$q$, 'OK=scheduled 0/2/2');
select pg_temp.chk('não estorna o que está agendado', $q$select public.reopen_package_session((select id from ids where nome = 'a1'))::text$q$, 'ERR=Só um atendimento concluído apenas com sessão');
select pg_temp.chk('conclui de novo', $q$select pg_temp.conclui('a1')$q$, 'OK=completed');

-- falta: não desconta por padrão; quem atende pode descontar
select pg_temp.chk('marca falta', $q$select pg_temp.status('v3', 'no_show') || ' ' || pg_temp.saldo('p2', 1)$q$, 'OK=no_show 1/1/1');
select set_config('request.jwt.claims', '{"sub":"pk_func","role":"authenticated"}', true);
select pg_temp.chk('funcionário desconta a sessão da falta', $q$select public.charge_package_session((select id from ids where nome = 'v3'), true)::text || pg_temp.saldo('p2', 1)$q$, 'OK=2/1/0');
select pg_temp.chk('e desfaz', $q$select public.charge_package_session((select id from ids where nome = 'v3'), false)::text || pg_temp.saldo('p2', 1)$q$, 'OK=1/1/1');
select pg_temp.chk('só vale para falta', $q$select public.charge_package_session((select id from ids where nome = 'v1'), true)::text$q$, 'ERR=Só uma falta');
select pg_temp.chk('falta de atendimento sem pacote', $q$select pg_temp.cria('n1', '10:00', jsonb_build_array(pg_temp.s(1)), '1', 'a', 15) || ' ' || pg_temp.status('n1', 'no_show')$q$, 'OK=60.00 45 1 no_show');
select pg_temp.chk('...não usa sessão', $q$select public.charge_package_session((select id from ids where nome = 'n1'), true)::text$q$, 'ERR=não usa sessão de pacote');
select set_config('request.jwt.claims', '{"sub":"pk_owner","role":"authenticated"}', true);

-- ------------------------------------------------------------------ cancelar a venda do pacote
select pg_temp.chk('pacote com sessão usada: a venda não cancela',
  $q$select (public.cancel_sale((select sale_id from public.customer_packages p join ids on ids.id = p.id where ids.nome = 'p1'), 'teste')).status::text$q$, 'ERR=já tem sessões usadas ou agendadas');
select pg_temp.chk('...e nada mudou', $q$select pg_temp.pacote('p1')$q$, 'OK=active 30');
select pg_temp.chk('pacote sem uso: a venda cancela', $q$select (public.cancel_sale((select sale_id from public.customer_packages p join ids on ids.id = p.id where ids.nome = 'p3'), 'teste')).status::text$q$, 'OK=cancelled');
select pg_temp.chk('o p3 não tinha uso: foi anulado junto', $q$select pg_temp.pacote('p3')$q$, 'OK=cancelled 10');
select pg_temp.chk('pacote anulado não agenda', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p3', 1)), '1', 'b', 12)$q$, 'ERR=encerrado');
select pg_temp.chk('p4 agenda uma sessão', $q$select pg_temp.cria('b1', '09:00', jsonb_build_array(pg_temp.ses('p4', 4)), '1', 'b', 12)$q$, 'OK=0.00 20 4');
select pg_temp.chk('com sessão só agendada a venda também não cancela',
  $q$select (public.cancel_sale((select sale_id from public.customer_packages p join ids on ids.id = p.id where ids.nome = 'p4'), 'teste')).status::text$q$, 'ERR=já tem sessões usadas ou agendadas');

-- ------------------------------------------------------------------ encerrar o saldo
select set_config('request.jwt.claims', '{"sub":"pk_func","role":"authenticated"}', true);
select pg_temp.chk('funcionário não encerra', $q$select public.close_customer_package((select id from ids where nome = 'p4'))::text$q$, 'ERR=Apenas dono ou administrador');
select set_config('request.jwt.claims', '{"sub":"pk_owner","role":"authenticated"}', true);
select pg_temp.chk('com sessão agendada não encerra', $q$select public.close_customer_package((select id from ids where nome = 'p4'), 'acordo')::text$q$, 'ERR=Cancele ou conclua');
select pg_temp.chk('cancela a sessão', $q$select pg_temp.status('b1', 'cancelled')$q$, 'OK=cancelled');
select pg_temp.chk('encerra', $q$select (public.close_customer_package((select id from ids where nome = 'p4'), 'acordo')).status$q$, 'OK=closed');
select pg_temp.chk('encerrado não agenda', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p4', 4)), '1', 'b', 12)$q$, 'ERR=encerrado');
select pg_temp.chk('encerrado não prorroga', $q$select public.extend_customer_package((select id from ids where nome = 'p4'), public.today_sao_paulo() + 5)::text$q$, 'ERR=encerrado');
select pg_temp.chk('encerrado não encerra de novo', $q$select public.close_customer_package((select id from ids where nome = 'p4'))::text$q$, 'ERR=já está encerrado');
select pg_temp.chk('a venda do pacote encerrado sem uso ainda cancela', $q$select (public.cancel_sale((select sale_id from public.customer_packages p join ids on ids.id = p.id where ids.nome = 'p4'), 'teste')).status::text$q$, 'OK=cancelled');
select pg_temp.chk('vende o p6, agenda e conclui uma sessão',
  $q$select pg_temp.vende('p6', 'a', 'm2', 60, 'pix') || ' ' || pg_temp.cria('e1', '09:00', jsonb_build_array(pg_temp.ses('p6', 1)), '1', 'a', 5) || ' ' || pg_temp.conclui('e1')$q$, 'OK=active 60.00 dias=10 0.00 45 1 completed');
select pg_temp.chk('...encerra com a sessão já usada', $q$select (public.close_customer_package((select id from ids where nome = 'p6'))).status$q$, 'OK=closed');
select pg_temp.chk('...e a sessão não volta', $q$select public.reopen_package_session((select id from ids where nome = 'e1'))::text$q$, 'ERR=pacote foi encerrado');

-- ------------------------------------------------------------------ comissão (10% para a profissional 1)
select pg_temp.chk('define comissão', $q$select public.set_commission_rate('adadadad-6000-0000-0000-000000000001', 10, (now() at time zone 'America/Sao_Paulo')::date)::text || 'ok'$q$, 'OK=ok');
-- p1 (pago): serviço 1 vale 199,90 ÷ 4 = 49,98 por sessão; serviço 2 vale 200,10 ÷ 2 = 100,05.
-- Sessões da profissional 1 feitas e quitadas: a1 (serviço 1) e a2 (serviço 1, ficou aberta de novo → não conta), e1 (p6: 60 ÷ 3 = 20,00).
select pg_temp.chk('a venda do pacote não gera comissão',
  $q$select count(*)::text from jsonb_array_elements(public.report_commission('adadadad-1000-0000-0000-00000000000a', now() - interval '1 day', now() + interval '90 days') -> 'items') i where i ->> 'kind' = 'sale' and i ->> 'description' like 'Pacote%'$q$, 'OK=0');
select pg_temp.chk('sessões feitas: a1 (49,98) e e1 (20,00), comissão de 10%', $q$select pg_temp.comissao()$q$, 'OK=2 69.98 7.00');
select pg_temp.chk('mais uma sessão do p1 concluída', $q$select pg_temp.conclui('a2', 'pix') || ' ' || pg_temp.comissao()$q$, 'OK=completed 3 119.96 12.00');
select pg_temp.chk('falta descontada também conta (v3: sessão do p2, não quitado: fica pendente, fora da lista)',
  $q$select public.charge_package_session((select id from ids where nome = 'v3'), true)::text || ' ' || pg_temp.comissao()$q$, 'OK= 3 119.96 12.00');
select pg_temp.chk('pendente: sessão de pacote a receber',
  $q$select (p ->> 'pending_base') from jsonb_array_elements(public.report_commission('adadadad-1000-0000-0000-00000000000a', now() - interval '1 day', now() + interval '90 days') -> 'professionals') p where p ->> 'id' = 'adadadad-6000-0000-0000-000000000001'$q$, 'OK=53.34');

-- ------------------------------------------------------------------ segurança
select pg_temp.chk('gravação direta nos modelos bloqueada', $q$update public.service_packages set price = 0 returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('exclusão direta dos pacotes bloqueada', $q$delete from public.customer_packages returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('inserção direta nos saldos bloqueada', $q$insert into public.customer_package_credits(company_id, customer_package_id, service_id, sale_item_id, sessions, line_total) select company_id, customer_package_id, service_id, sale_item_id, 1, 0 from public.customer_package_credits limit 1$q$, 'ERR=permission denied');
select pg_temp.chk('alteração direta nos itens do pacote bloqueada', $q$update public.service_package_items set sessions = 99 returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('alterar a marca de desconto nos itens bloqueado', $q$update public.appointment_items set package_charged = true returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('conferência interna fechada', $q$select public.appointment_items_prepare('adadadad-1000-0000-0000-00000000000a', null, '[]')::text$q$, 'ERR=permission denied');
select pg_temp.chk('função do gatilho fechada', $q$select public.customer_package_guard_sale_cancel()::text$q$, 'ERR=permission denied');
select set_config('request.jwt.claims', '{"sub":"pk_func","role":"authenticated"}', true);
select pg_temp.chk('funcionário lê os pacotes', $q$select (count(*) > 0)::text from public.customer_packages$q$, 'OK=true');
select pg_temp.chk('funcionário lê a visão de saldos', $q$select (count(*) > 0)::text from public.customer_package_credit_balances$q$, 'OK=true');
select set_config('request.jwt.claims', '{"sub":"pk_outro","role":"authenticated"}', true);
select pg_temp.chk('outra empresa não lê modelos', $q$select count(*)::text from public.service_packages$q$, 'OK=0');
select pg_temp.chk('outra empresa não lê pacotes', $q$select count(*)::text from public.customer_packages$q$, 'OK=0');
select pg_temp.chk('outra empresa não lê saldos', $q$select count(*)::text from public.customer_package_credit_balances$q$, 'OK=0');
select pg_temp.chk('outra empresa não vende meu modelo', $q$select pg_temp.vende('x', 'cb', 'm1')$q$, 'ERR=Pacote ativo não encontrado');
select pg_temp.chk('outra empresa não usa o meu saldo', $q$select pg_temp.cria('x', '09:00', jsonb_build_array(pg_temp.ses('p1', 1)), null, 'cb', 20)$q$, 'ERR=Pacote não encontrado');
select pg_temp.chk('outra empresa não prorroga', $q$select public.extend_customer_package((select id from ids where nome = 'p5'), public.today_sao_paulo() + 5)::text$q$, 'ERR=Pacote não encontrado');
select pg_temp.chk('outra empresa não encerra', $q$select public.close_customer_package((select id from ids where nome = 'p5'))::text$q$, 'ERR=Pacote não encontrado');
select pg_temp.chk('outra empresa não estorna', $q$select public.reopen_package_session((select id from ids where nome = 'a1'))::text$q$, 'ERR=Agendamento não encontrado');
reset role;
set local role anon;
select pg_temp.chk('visitante não vende', $q$select pg_temp.vende('x', 'a', 'm1')$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não cria modelo', $q$select pg_temp.modelo('x', 'x', 1, null, '[]')$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não lê pacotes', $q$select count(*)::text from public.customer_packages$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não lê saldos', $q$select count(*)::text from public.customer_package_credit_balances$q$, 'ERR=permission denied');
reset role;

-- ------------------------------------------------------------------ apagar a empresa leva tudo junto
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('excluir a empresa com pacotes, vendas e sessões',
  $q$with d as (delete from public.companies where id = 'adadadad-1000-0000-0000-00000000000a' returning 1) select count(*)::text from d$q$, 'OK=1');
select pg_temp.chk('sem sobras',
  $q$select (select count(*) from public.service_packages where company_id = 'adadadad-1000-0000-0000-00000000000a') + (select count(*) from public.customer_packages where company_id = 'adadadad-1000-0000-0000-00000000000a')
      + (select count(*) from public.customer_package_credits where company_id = 'adadadad-1000-0000-0000-00000000000a') + (select count(*) from public.appointment_items where company_id = 'adadadad-1000-0000-0000-00000000000a')$q$, 'OK=0');

do $$
declare v text; f int; p int; t int;
begin
  select count(*) filter (where not ok), count(*) filter (where ok), count(*) into f, p, t from r;
  select string_agg(format('#%s %s => %s', n, label, got), ' | ' order by n) into v from r where not ok;
  raise exception 'RESULT: {"fail": %, "pass": %, "total": %} %', f, p, t, coalesce(v, '');
end $$;
