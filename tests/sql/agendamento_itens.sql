-- =============================================================================
-- Bateria SQL — vários serviços e produtos no agendamento (20261128230000_agendamento_itens). Rodar em uma CÓPIA do
-- banco. Transação que termina em erro proposital (RESULT: ...): nada persiste.
-- Atalhos: A = empresa de teste; B = outra empresa. s1 e s2 serviços, p1 (estoque 5) e p2 (sem estoque) produtos.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('acacacac-0000-0000-0000-000000000001', 'ai_owner', 'AI Dono', 'ai-owner@example.invalid', 'user', 'active'),
  ('acacacac-0000-0000-0000-000000000002', 'ai_func', 'AI Func', 'ai-func@example.invalid', 'user', 'active'),
  ('acacacac-0000-0000-0000-000000000003', 'ai_outro', 'AI Outro', 'ai-outro@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('acacacac-1000-0000-0000-00000000000a', '[AITEST] A', 'other', 'active'),
  ('acacacac-1000-0000-0000-00000000000b', '[AITEST] B', 'other', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (id, company_id, user_id, role) values
  ('acacacac-4000-0000-0000-000000000001', 'acacacac-1000-0000-0000-00000000000a', 'acacacac-0000-0000-0000-000000000001', 'owner'),
  ('acacacac-4000-0000-0000-000000000002', 'acacacac-1000-0000-0000-00000000000a', 'acacacac-0000-0000-0000-000000000002', 'employee'),
  ('acacacac-4000-0000-0000-000000000003', 'acacacac-1000-0000-0000-00000000000b', 'acacacac-0000-0000-0000-000000000003', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  select c, (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual'
    from unnest(array['acacacac-1000-0000-0000-00000000000a', 'acacacac-1000-0000-0000-00000000000b']::uuid[]) c;
insert into public.customers (id, company_id, name) values ('acacacac-3000-0000-0000-00000000000a', 'acacacac-1000-0000-0000-00000000000a', 'AI Cliente');
insert into public.services (id, company_id, name, sale_price, cost_price, duration_minutes, status) values
  ('acacacac-2000-0000-0000-000000000001', 'acacacac-1000-0000-0000-00000000000a', 'AI S1', 50, 10, 30, 'active'),
  ('acacacac-2000-0000-0000-000000000002', 'acacacac-1000-0000-0000-00000000000a', 'AI S2', 100.10, 20, 60, 'active'),
  ('acacacac-2000-0000-0000-000000000003', 'acacacac-1000-0000-0000-00000000000a', 'AI Inativo', 10, 0, 10, 'inactive'),
  ('acacacac-2000-0000-0000-00000000000b', 'acacacac-1000-0000-0000-00000000000b', 'AI Alheio', 10, 0, 10, 'active');
insert into public.products (id, company_id, name, sale_price, cost_price, stock_quantity, status) values
  ('acacacac-5000-0000-0000-000000000001', 'acacacac-1000-0000-0000-00000000000a', 'AI P1', 12.35, 5, 5, 'active'),
  ('acacacac-5000-0000-0000-000000000002', 'acacacac-1000-0000-0000-00000000000a', 'AI P2', 10, 1, 0, 'active'),
  ('acacacac-5000-0000-0000-00000000000b', 'acacacac-1000-0000-0000-00000000000b', 'AI Alheio', 10, 1, 9, 'active');
-- o banco cria uma ficha profissional para o dono: trocada pelas fichas de ids conhecidos
delete from public.professional_profiles where company_id = 'acacacac-1000-0000-0000-00000000000a';
insert into public.professional_profiles (id, company_id, company_member_id, display_name) values
  ('acacacac-6000-0000-0000-000000000001', 'acacacac-1000-0000-0000-00000000000a', 'acacacac-4000-0000-0000-000000000001', 'AI Pro'),
  ('acacacac-6000-0000-0000-000000000002', 'acacacac-1000-0000-0000-00000000000a', 'acacacac-4000-0000-0000-000000000002', 'AI Pro Só S1');
insert into public.professional_services (professional_id, service_id, duration_override_minutes, price_override) values
  ('acacacac-6000-0000-0000-000000000001', 'acacacac-2000-0000-0000-000000000001', 45, 60),
  ('acacacac-6000-0000-0000-000000000001', 'acacacac-2000-0000-0000-000000000002', null, null),
  ('acacacac-6000-0000-0000-000000000002', 'acacacac-2000-0000-0000-000000000001', null, null);
insert into public.professional_availability (professional_id, weekday, start_time, end_time)
  select 'acacacac-6000-0000-0000-000000000001', d, '08:00', '18:00' from generate_series(0, 6) d;

create temp table r (n serial, label text, ok boolean, got text);
grant all on r to authenticated, anon;
grant all on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.chk(l text, q text, e text) returns void language plpgsql as $$
declare v text; got text;
begin
  begin execute q into v; got := 'OK=' || coalesce(v, 'null');
  exception when others then got := 'ERR=' || sqlerrm; end;
  insert into r(label, got, ok) values (l, left(got, 200), case when e like 'ERR=%' then got like 'ERR=%' and position(substr(e, 5) in got) > 0 else got = e end);
end $$;
-- horário daqui a 7 dias, em São Paulo
create or replace function pg_temp.quando(h text) returns timestamptz language sql stable as $$
  select (((now() at time zone 'America/Sao_Paulo')::date + 7) + h::time) at time zone 'America/Sao_Paulo' $$;
create or replace function pg_temp.s(n int, q text default null, p text default null) returns jsonb language sql immutable as $$
  select jsonb_strip_nulls(jsonb_build_object('type', 'service', 'id', 'acacacac-2000-0000-0000-00000000000' || n, 'quantity', q, 'unit_price', p)) $$;
create or replace function pg_temp.p(n int, q text default null, p text default null) returns jsonb language sql immutable as $$
  select jsonb_strip_nulls(jsonb_build_object('type', 'product', 'id', 'acacacac-5000-0000-0000-00000000000' || n, 'quantity', q, 'unit_price', p)) $$;
create temp table ids (nome text primary key, id uuid);
grant all on ids to authenticated, anon;
create or replace function pg_temp.cria(apelido text, h text, itens jsonb, pro text default '1', dur int default null) returns text language plpgsql as $$
declare a public.appointments;
begin
  a := public.create_appointment_with_items('acacacac-3000-0000-0000-00000000000a',
         case when pro is null then null else ('acacacac-6000-0000-0000-00000000000' || pro)::uuid end, pg_temp.quando(h), itens, dur, null);
  insert into ids values (apelido, a.id) on conflict (nome) do update set id = excluded.id;
  return a.price::text || ' ' || a.duration_minutes || ' ' || right(a.service_id::text, 1);
end $$;
create or replace function pg_temp.muda(nome text, itens jsonb, dur int default null) returns text language plpgsql as $$
declare a public.appointments;
begin
  a := public.set_appointment_items((select id from ids i where i.nome = muda.nome), itens, dur);
  return a.price::text || ' ' || a.duration_minutes || ' ' || right(a.service_id::text, 1);
end $$;
create or replace function pg_temp.estado(nome text) returns text language sql security definer as $$
  select a.status::text || ' ' || a.price || ' ' || a.duration_minutes || ' itens=' || (select count(*) from public.appointment_items i where i.appointment_id = a.id)
    from public.appointments a join ids on ids.id = a.id where ids.nome = estado.nome $$;
create or replace function pg_temp.conclui(nome text, m public.sale_payment_method default null) returns text language sql as $$
  select (public.complete_appointment((select id from ids i where i.nome = conclui.nome), m)).status::text $$;
create or replace function pg_temp.venda(nome text) returns text language sql security definer as $$
  select s.status::text || ' ' || s.total_amount || ' custo=' || s.total_cost || ' ' || s.payment_status::text || ' itens=' ||
         (select string_agg(i.description || ' x' || i.quantity || ' =' || i.total_amount, ', ' order by i.description) from public.sale_items i where i.sale_id = s.id)
    from public.sales s join public.appointments a on a.sale_id = s.id join ids on ids.id = a.id where ids.nome = venda.nome $$;
create or replace function pg_temp.estoque() returns text language sql security definer as $$
  select stock_quantity::text from public.products where id = 'acacacac-5000-0000-0000-000000000001' $$;
create or replace function pg_temp.contagem() returns text language sql security definer as $$
  select (select count(*) from public.appointments where company_id = 'acacacac-1000-0000-0000-00000000000a') || ' agend, ' ||
         (select count(*) from public.appointment_items where company_id = 'acacacac-1000-0000-0000-00000000000a') || ' itens, ' ||
         (select count(*) from public.sales where company_id = 'acacacac-1000-0000-0000-00000000000a') || ' vendas' $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ai_owner","role":"authenticated"}', true);

-- ------------------------------------------------------------------ criar
-- s1 (profissional: 60 e 45 min) + 2x s2 (100,10 e 60 min) + 3x p1 (12,35)
select pg_temp.chk('cria com lista: soma preço e duração; primeiro serviço é o principal',
  $q$select pg_temp.cria('a', '09:00', jsonb_build_array(pg_temp.s(1), pg_temp.s(2, '2'), pg_temp.p(1, '3')))$q$, 'OK=297.25 165 1');
select pg_temp.chk('três itens guardados', $q$select pg_temp.estado('a')$q$, 'OK=scheduled 297.25 165 itens=3');
select pg_temp.chk('estoque não baixa ao agendar', $q$select pg_temp.estoque()$q$, 'OK=5.000');
select pg_temp.chk('produto antes: o principal continua sendo o serviço; preço e duração informados valem',
  $q$select pg_temp.cria('b', '14:00', jsonb_build_array(pg_temp.p(1, '1', '10'), pg_temp.s(1, '1', '0')), '1', 50)$q$, 'OK=10.00 50 1');
select pg_temp.chk('quantidade fracionada de produto arredonda por linha',
  $q$select pg_temp.cria('c', '16:00', jsonb_build_array(pg_temp.s(1, '1', '0.10'), pg_temp.p(1, '0.333', '10')), '1', 15)$q$, 'OK=3.43 15 1');

select pg_temp.chk('lista vazia recusada', $q$select pg_temp.cria('x', '08:00', '[]'::jsonb)$q$, 'ERR=Informe os itens');
select pg_temp.chk('objeto no lugar da lista recusado', $q$select pg_temp.cria('x', '08:00', '{}'::jsonb)$q$, 'ERR=Informe os itens');
select pg_temp.chk('só produto recusado', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.p(1)))$q$, 'ERR=pelo menos um serviço');
select pg_temp.chk('21 itens recusados', $q$select pg_temp.cria('x', '08:00', (select jsonb_agg(pg_temp.s(1)) from generate_series(1, 21)))$q$, 'ERR=no máximo 20 itens');
select pg_temp.chk('tipo inválido', $q$select pg_temp.cria('x', '08:00', '[{"type":"outro","id":"acacacac-2000-0000-0000-000000000001"}]')$q$, 'ERR=Item inválido');
select pg_temp.chk('id que não é uuid', $q$select pg_temp.cria('x', '08:00', '[{"type":"service","id":"1; drop"}]')$q$, 'ERR=Item inválido');
select pg_temp.chk('item que não é objeto', $q$select pg_temp.cria('x', '08:00', '[1]')$q$, 'ERR=Item inválido');
select pg_temp.chk('preço negativo', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(1, '1', '-1')))$q$, 'ERR=Preço inválido');
select pg_temp.chk('preço com 3 casas', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(1, '1', '1.234')))$q$, 'ERR=Preço inválido');
select pg_temp.chk('serviço com fração', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(1, '1.5')))$q$, 'ERR=sem fração');
select pg_temp.chk('quantidade zero', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(1, '0')))$q$, 'ERR=Quantidade inválida');
select pg_temp.chk('serviço de outra empresa', $q$select pg_temp.cria('x', '08:00', '[{"type":"service","id":"acacacac-2000-0000-0000-00000000000b"}]', null)$q$, 'ERR=Serviço ativo não encontrado');
select pg_temp.chk('produto de outra empresa', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(1), '{"type":"product","id":"acacacac-5000-0000-0000-00000000000b"}'::jsonb))$q$, 'ERR=Produto ativo não encontrado');
select pg_temp.chk('serviço inativo', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(3)), null)$q$, 'ERR=Serviço ativo não encontrado');
select pg_temp.chk('profissional não faz um dos serviços', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(1), pg_temp.s(2)), '2')$q$, 'ERR=não está habilitado para "AI S2"');
select pg_temp.chk('duração fora do limite', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(1)), '1', 1441)$q$, 'ERR=de 1 a 1440');
select pg_temp.chk('total absurdo', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(1, '20', '999999999')))$q$, 'ERR=passa do limite');
select pg_temp.chk('conflito de horário vale para a duração somada', $q$select pg_temp.cria('x', '11:30', jsonb_build_array(pg_temp.s(1)))$q$, 'ERR=já possui agendamento');
select pg_temp.chk('nenhuma recusa deixou sobra', $q$select pg_temp.contagem()$q$, 'OK=3 agend, 7 itens, 0 vendas');

select set_config('request.jwt.claims', '{"sub":"ai_func","role":"authenticated"}', true);
select pg_temp.chk('funcionário cria e define preço (como hoje)',
  $q$select pg_temp.cria('f', '09:00', jsonb_build_array(pg_temp.s(1, '1', '45')), '2')$q$, 'OK=45.00 30 1');

-- ------------------------------------------------------------------ alterar a lista
select set_config('request.jwt.claims', '{"sub":"ai_owner","role":"authenticated"}', true);
-- d: 12:00–12:45; b começa 14:00
select pg_temp.chk('atendimento d criado', $q$select pg_temp.cria('d', '12:00', jsonb_build_array(pg_temp.s(1)))$q$, 'OK=60.00 45 1');
select pg_temp.chk('acrescenta produto: muda o preço, não a duração',
  $q$select pg_temp.muda('d', jsonb_build_array(pg_temp.s(1), pg_temp.p(1, '2')))$q$, 'OK=84.70 45 1');
select pg_temp.chk('alongar até encostar no próximo é aceito',
  $q$select pg_temp.muda('d', jsonb_build_array(pg_temp.s(1), pg_temp.p(1, '2')), 120)$q$, 'OK=84.70 120 1');
select pg_temp.chk('alongar por cima do próximo é recusado',
  $q$select pg_temp.muda('d', jsonb_build_array(pg_temp.s(1), pg_temp.s(2, '2')))$q$, 'ERR=já possui agendamento');
select pg_temp.chk('recusa não mudou nada', $q$select pg_temp.estado('d')$q$, 'OK=scheduled 84.70 120 itens=2');
select pg_temp.chk('fim do dia criado', $q$select pg_temp.cria('e', '17:00', jsonb_build_array(pg_temp.s(1)))$q$, 'OK=60.00 45 1');
select pg_temp.chk('alongar além do expediente é recusado',
  $q$select pg_temp.muda('e', jsonb_build_array(pg_temp.s(1)), 90)$q$, 'ERR=fora da disponibilidade');
select pg_temp.chk('encurtar é aceito', $q$select pg_temp.muda('e', jsonb_build_array(pg_temp.s(1)), 20)$q$, 'OK=60.00 20 1');
select pg_temp.chk('fim acompanha a duração', $q$select (extract(epoch from a.ends_at - a.starts_at) / 60)::int::text from public.appointments a join ids on ids.id = a.id where ids.nome = 'e'$q$, 'OK=20');
select pg_temp.chk('lista inválida não apaga a anterior', $q$select pg_temp.muda('d', '[]'::jsonb)$q$, 'ERR=Informe os itens');
select pg_temp.chk('continua igual', $q$select pg_temp.estado('d')$q$, 'OK=scheduled 84.70 120 itens=2');
select pg_temp.chk('histórico guarda antes e depois', $q$select count(*)::text from public.audit_logs where company_id = 'acacacac-1000-0000-0000-00000000000a' and action = 'appointment.items_set'$q$, 'OK=3');

reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.products set status = 'inactive' where id = 'acacacac-5000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ai_owner","role":"authenticated"}', true);
select pg_temp.chk('produto desativado que já está na lista continua aceito',
  $q$select pg_temp.muda('d', jsonb_build_array(pg_temp.s(1), pg_temp.p(1, '1')), 120)$q$, 'OK=72.35 120 1');
select pg_temp.chk('mas não entra em outro atendimento',
  $q$select pg_temp.muda('e', jsonb_build_array(pg_temp.s(1), pg_temp.p(1)), 20)$q$, 'ERR=Produto ativo não encontrado');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.products set status = 'active' where id = 'acacacac-5000-0000-0000-000000000001';
-- atendimento antigo, sem itens
insert into public.appointments (id, company_id, service_id, starts_at, ends_at, duration_minutes, price, status)
  values ('acacacac-7000-0000-0000-000000000001', 'acacacac-1000-0000-0000-00000000000a', 'acacacac-2000-0000-0000-000000000003', pg_temp.quando('08:00'), pg_temp.quando('08:10'), 10, 10, 'scheduled');
insert into ids values ('antigo', 'acacacac-7000-0000-0000-000000000001');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ai_owner","role":"authenticated"}', true);
select pg_temp.chk('atendimento antigo vira lista, mantendo o serviço já desativado',
  $q$select pg_temp.muda('antigo', jsonb_build_array(pg_temp.s(3), pg_temp.p(1)))$q$, 'OK=22.35 10 3');

-- ------------------------------------------------------------------ concluir
select pg_temp.chk('conclui com a lista, pago no Pix', $q$select pg_temp.conclui('a', 'pix')$q$, 'OK=completed');
select pg_temp.chk('venda com todos os itens, total igual ao do atendimento e custo somado',
  $q$select pg_temp.venda('a')$q$, 'OK=completed 297.25 custo=65.00 paid itens=AI P1 x3.000 =37.05, AI S1 x1.000 =60.00, AI S2 x2.000 =200.20');
select pg_temp.chk('estoque baixou ao concluir', $q$select pg_temp.estoque()$q$, 'OK=2.000');
select pg_temp.chk('movimento de estoque registrado', $q$select count(*)::text from public.stock_movements where company_id = 'acacacac-1000-0000-0000-00000000000a' and source = 'sale'$q$, 'OK=1');
select pg_temp.chk('concluir de novo não duplica', $q$select pg_temp.conclui('a', 'pix') || ' ' || pg_temp.estoque()$q$, 'OK=completed 2.000');
select pg_temp.chk('concluído não aceita mudar a lista', $q$select pg_temp.muda('a', jsonb_build_array(pg_temp.s(1)))$q$, 'ERR=Só um atendimento agendado');

select pg_temp.chk('acrescenta produto sem estoque no d',
  $q$select pg_temp.muda('d', jsonb_build_array(pg_temp.s(1), pg_temp.p(1, '1'), pg_temp.p(2, '1')), 120)$q$, 'OK=82.35 120 1');
select pg_temp.chk('sem estoque não conclui e diz o produto', $q$select pg_temp.conclui('d', 'pix')$q$, 'ERR=Estoque insuficiente para "AI P2"');
select pg_temp.chk('nada ficou pela metade', $q$select pg_temp.estado('d') || ' | estoque ' || pg_temp.estoque() || ' | ' || pg_temp.contagem()$q$,
  'OK=scheduled 82.35 120 itens=3 | estoque 2.000 | 7 agend, 14 itens, 1 vendas');

select pg_temp.chk('conclui c sem pagamento', $q$select pg_temp.conclui('c')$q$, 'OK=completed');
select pg_temp.chk('centavos batem na venda', $q$select pg_temp.venda('c')$q$, 'OK=completed 3.43 custo=11.67 pending itens=AI P1 x0.333 =3.33, AI S1 x1.000 =0.10');
select pg_temp.chk('estoque fracionado', $q$select pg_temp.estoque()$q$, 'OK=1.667');
select pg_temp.chk('cancelar a venda', $q$select (public.cancel_sale((select a.sale_id from public.appointments a join ids on ids.id = a.id where ids.nome = 'c'), 'teste')).status::text$q$, 'OK=cancelled');
select pg_temp.chk('cancelamento devolve o estoque e reabre com a lista', $q$select pg_temp.estado('c') || ' | ' || pg_temp.estoque()$q$, 'OK=scheduled 3.43 15 itens=2 | 2.000');
select pg_temp.chk('conclui de novo depois do cancelamento', $q$select pg_temp.conclui('c') || ' ' || pg_temp.estoque()$q$, 'OK=completed 1.667');

-- ------------------------------------------------------------------ comissão (10% sobre serviços)
select pg_temp.chk('define comissão', $q$select public.set_commission_rate('acacacac-6000-0000-0000-000000000001', 10, (now() at time zone 'America/Sao_Paulo')::date)::text || 'ok'$q$, 'OK=ok');
select pg_temp.chk('comissão sobre os dois serviços pagos, sem o produto',
  $q$select (p ->> 'services') || ' ' || (p ->> 'base') || ' ' || (p ->> 'commission')
       from jsonb_array_elements(public.report_commission('acacacac-1000-0000-0000-00000000000a', now() - interval '1 day', now() + interval '1 day') -> 'professionals') p
      where p ->> 'id' = 'acacacac-6000-0000-0000-000000000001'$q$, 'OK=2 260.20 26.02');

-- ------------------------------------------------------------------ segurança
select pg_temp.chk('alteração direta bloqueada', $q$update public.appointment_items set unit_price = 0 returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('exclusão direta bloqueada', $q$delete from public.appointment_items returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('inserção direta bloqueada', $q$insert into public.appointment_items(company_id, appointment_id, item_type, service_id, description, quantity, unit_price, position) select company_id, id, 'service', service_id, 'x', 1, 0, 19 from public.appointments limit 1 returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('função interna de conferência fechada', $q$select public.appointment_items_prepare('acacacac-1000-0000-0000-00000000000a', null, '[]')::text$q$, 'ERR=permission denied');
select pg_temp.chk('função interna de gravação fechada', $q$select public.appointment_items_store('acacacac-1000-0000-0000-00000000000a', gen_random_uuid(), '[]')::text$q$, 'ERR=permission denied');
select set_config('request.jwt.claims', '{"sub":"ai_func","role":"authenticated"}', true);
select pg_temp.chk('funcionário lê a lista', $q$select (count(*) > 0)::text from public.appointment_items$q$, 'OK=true');
select pg_temp.chk('funcionário altera a lista', $q$select pg_temp.muda('f', jsonb_build_array(pg_temp.s(1), pg_temp.p(1)))$q$, 'OK=62.35 30 1');
select set_config('request.jwt.claims', '{"sub":"ai_outro","role":"authenticated"}', true);
select pg_temp.chk('outra empresa não lê', $q$select count(*)::text from public.appointment_items$q$, 'OK=0');
select pg_temp.chk('outra empresa não altera', $q$select pg_temp.muda('d', jsonb_build_array(pg_temp.s(1)))$q$, 'ERR=Agendamento não encontrado');
select pg_temp.chk('outra empresa não cria com meus itens', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(1)), null)$q$, 'ERR=Serviço ativo não encontrado');
reset role;
set local role anon;
select pg_temp.chk('visitante não cria', $q$select pg_temp.cria('x', '08:00', jsonb_build_array(pg_temp.s(1)))$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não altera', $q$select pg_temp.muda('d', jsonb_build_array(pg_temp.s(1)))$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não lê', $q$select count(*)::text from public.appointment_items$q$, 'ERR=permission denied');
reset role;

-- apagar a empresa leva os itens junto (exclusão de conta)
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('excluir o atendimento leva os itens',
  $q$with d as (delete from public.appointments where id = (select id from ids where nome = 'f') returning 1) select count(*)::text from d$q$, 'OK=1');
select pg_temp.chk('sem itens órfãos', $q$select count(*)::text from public.appointment_items i where not exists (select 1 from public.appointments a where a.id = i.appointment_id)$q$, 'OK=0');

do $$
declare v text; f int; p int; t int;
begin
  select count(*) filter (where not ok), count(*) filter (where ok), count(*) into f, p, t from r;
  select string_agg(format('#%s %s => %s', n, label, got), ' | ' order by n) into v from r where not ok;
  raise exception 'RESULT: {"fail": %, "pass": %, "total": %} %', f, p, t, coalesce(v, '');
end $$;
