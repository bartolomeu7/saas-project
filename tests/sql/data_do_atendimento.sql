-- Bateria SQL — data do atendimento (20261203150000). Roda SOMENTE no TEST; termina em erro proposital.
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('ffffffff-0000-0000-0000-0000000000e1', 'dt_owner', 'DT Dono', 'dt1@example.invalid', 'user', 'active'),
  ('ffffffff-0000-0000-0000-0000000000e2', 'dt_emp', 'DT Funcionario', 'dt2@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('ffffffff-1000-0000-0000-0000000000e1', '[DT] Empresa', 'bakery', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('ffffffff-1000-0000-0000-0000000000e1', 'ffffffff-0000-0000-0000-0000000000e1', 'owner'),
  ('ffffffff-1000-0000-0000-0000000000e1', 'ffffffff-0000-0000-0000-0000000000e2', 'employee');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  values ('ffffffff-1000-0000-0000-0000000000e1', (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual');
insert into public.services (id, company_id, name, sale_price, cost_price) values
  ('ffffffff-2000-0000-0000-0000000000e1', 'ffffffff-1000-0000-0000-0000000000e1', 'DT Servico', 100, 10);
insert into public.customers (id, company_id, name) values ('ffffffff-4000-0000-0000-0000000000e1', 'ffffffff-1000-0000-0000-0000000000e1', 'DT Cliente');
insert into public.loyalty_settings (company_id, enabled, grant_on, points_per_currency_unit, min_purchase_amount_for_points, points_expire, points_expire_after_days)
  values ('ffffffff-1000-0000-0000-0000000000e1', true, 'completion', 1, 0, true, 100)
  on conflict (company_id) do update set enabled = true, grant_on = 'completion', points_per_currency_unit = 1, min_purchase_amount_for_points = 0, points_expire = true, points_expire_after_days = 100;
insert into public.cash_registers (company_id, status, opening_balance, opened_by)
  values ('ffffffff-1000-0000-0000-0000000000e1', 'open', 0, 'ffffffff-0000-0000-0000-0000000000e1');

-- atendimentos: 1..5 há 3 dias, 6 há 61 dias, 7 hoje
insert into public.appointments (id, company_id, customer_id, service_id, starts_at, ends_at, duration_minutes, price, status)
select ('ffffffff-7000-0000-0000-0000000000e' || n)::uuid, 'ffffffff-1000-0000-0000-0000000000e1', 'ffffffff-4000-0000-0000-0000000000e1', 'ffffffff-2000-0000-0000-0000000000e1',
       t, t + interval '30 minutes', 30, 100, 'scheduled'
  from (select n, ((public.today_sao_paulo() - case n when 6 then 61 when 7 then 0 else 3 end)::timestamp + time '10:00' + (n || ' minutes')::interval * 40) at time zone 'America/Sao_Paulo' as t
          from generate_series(1, 7) n) x;

create temp table r (n serial, caso text, resultado text, ok boolean);
grant all on r to authenticated;
grant all on sequence r_n_seq to authenticated;
create function pg_temp.como(p_user text, p_sql text) returns text language plpgsql as $$
declare x text := 'ok';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin execute p_sql; exception when others then x := sqlerrm; end;
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return x;
end $$;
create function pg_temp.concluir(p_user text, p_n int, p_args text) returns text language sql as $$
  select pg_temp.como(p_user, format('select public.complete_appointment(%L, %s)', 'ffffffff-7000-0000-0000-0000000000e' || p_n, p_args))
$$;
-- dia (São Paulo) da venda, do pagamento e do lançamento financeiro de um atendimento, em dias atrás
create function pg_temp.dias(p_n int) returns text language sql as $$
  select concat_ws('|',
    public.today_sao_paulo() - (s.sold_at at time zone 'America/Sao_Paulo')::date,
    public.today_sao_paulo() - (s.completed_at at time zone 'America/Sao_Paulo')::date,
    coalesce((public.today_sao_paulo() - (p.paid_at at time zone 'America/Sao_Paulo')::date)::text, '-'),
    coalesce((public.today_sao_paulo() - f.occurred_on)::text, '-'),
    (select count(*) from public.cash_movements m where m.sale_payment_id = p.id), s.payment_status, s.status)
  from public.appointments a join public.sales s on s.id = a.sale_id
  left join public.sale_payments p on p.sale_id = s.id
  left join public.financial_entries f on f.source_id = p.id and f.source_type = 'sale_payment'
 where a.id = ('ffffffff-7000-0000-0000-0000000000e' || p_n)::uuid
$$;
create function pg_temp.chk(p_caso text, p_got text, p_want text) returns void language sql as $$
  insert into r(caso, resultado, ok) values (p_caso, p_got, p_got like p_want)
$$;

select pg_temp.chk('01 funcionário não usa a data antiga', pg_temp.concluir('dt_emp', 1, 'p_at_service_date => true'), 'Só o dono ou o gerente%');
select pg_temp.chk('02 hoje não é dia anterior', pg_temp.concluir('dt_owner', 7, 'p_at_service_date => true'), '%dias anteriores%');
select pg_temp.chk('03 mais de 60 dias recusa', pg_temp.concluir('dt_owner', 6, 'p_at_service_date => true'), '%mais de 60 dias%');

select pg_temp.chk('04 dono conclui na data, recebido no dia (Pix)', pg_temp.concluir('dt_owner', 1, $a$p_method => 'pix', p_at_service_date => true$a$), 'ok');
select pg_temp.chk('05 venda, pagamento e financeiro há 3 dias; fora do caixa', pg_temp.dias(1), '3|3|3|3|0|paid|completed');
select pg_temp.chk('06 pontos contam a validade da data do atendimento',
  (select (public.today_sao_paulo() + 97 - (expires_at at time zone 'America/Sao_Paulo')::date)::text from public.loyalty_transactions l join public.appointments a on a.sale_id = l.reference_id
    where a.id = 'ffffffff-7000-0000-0000-0000000000e1' and l.source = 'sale'), '0');

select pg_temp.chk('07 dinheiro no dia do atendimento', pg_temp.concluir('dt_owner', 2, $a$p_method => 'cash', p_at_service_date => true$a$), 'ok');
select pg_temp.chk('08 não entra no caixa aberto hoje', pg_temp.dias(2), '3|3|3|3|0|paid|completed');

select pg_temp.chk('09 venda antiga, recebido hoje', pg_temp.concluir('dt_owner', 3, $a$p_method => 'cash', p_at_service_date => true, p_paid_today => true$a$), 'ok');
select pg_temp.chk('10 venda há 3 dias; dinheiro hoje e no caixa', pg_temp.dias(3), '3|3|0|0|1|paid|completed');

select pg_temp.chk('11 cobrar depois na data do atendimento', pg_temp.concluir('dt_owner', 4, 'p_at_service_date => true'), 'ok');
select pg_temp.chk('12 a receber com data antiga (vencida)', pg_temp.dias(4) || '/' ||
  (select j ->> 'receivable_overdue' from (select public.report_summary('ffffffff-1000-0000-0000-0000000000e1', now() - interval '1 day', now(), now()) j) t), '3|3|-|-|0|pending|completed/1');

select pg_temp.chk('13 sem a opção continua como antes', pg_temp.concluir('dt_emp', 5, $a$p_method => 'pix'$a$), 'ok');
select pg_temp.chk('14 tudo com a data de hoje e no caixa', pg_temp.dias(5), '0|0|0|0|1|paid|completed');

select pg_temp.chk('15 faturamento do dia do atendimento', (select concat_ws('|', j ->> 'revenue', j ->> 'completed_sales') from (select public.report_summary('ffffffff-1000-0000-0000-0000000000e1',
    ((public.today_sao_paulo() - 3)::timestamp) at time zone 'America/Sao_Paulo', ((public.today_sao_paulo() - 2)::timestamp) at time zone 'America/Sao_Paulo', now()) j) t), '400.00|4');

select pg_temp.chk('16 cancelar a venda antiga em dinheiro', pg_temp.como('dt_owner', $q$select public.cancel_sale((select sale_id from public.appointments where id = 'ffffffff-7000-0000-0000-0000000000e2'), 'teste')$q$), 'ok');
select pg_temp.chk('17 estorno não tira do caixa o que não entrou', (select count(*)::text from public.cash_movements where company_id = 'ffffffff-1000-0000-0000-0000000000e1' and direction = 'out'), '0');

select pg_temp.chk('18 a marca não vaza: pagamento seguinte na mesma transação é de agora',
  pg_temp.como('dt_owner', $q$select public.add_sale_payment((select sale_id from public.appointments where id = 'ffffffff-7000-0000-0000-0000000000e4'), 'cash', 100, null)$q$) || '|' || pg_temp.dias(4), 'ok|3|3|0|0|1|paid|completed');

select pg_temp.chk('19 permissões da função', concat_ws('/',
    has_function_privilege('anon', 'public.complete_appointment(uuid,public.sale_payment_method,numeric,text,boolean,boolean)', 'execute'),
    has_function_privilege('authenticated', 'public.complete_appointment(uuid,public.sale_payment_method,numeric,text,boolean,boolean)', 'execute'),
    has_function_privilege('authenticated', 'public.apply_service_date_to_sale()', 'execute')), 'f/t/f');

do $result$
declare v jsonb;
begin
  select jsonb_build_object('total', count(*), 'pass', count(*) filter (where ok), 'fail', count(*) filter (where ok is not true),
           'falhas', coalesce(jsonb_agg(jsonb_build_object('caso', caso, 'resultado', resultado) order by n) filter (where ok is not true), '[]'::jsonb))
    into v from r;
  raise exception 'RESULT: %', v;
end $result$;
