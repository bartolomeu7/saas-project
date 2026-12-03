-- Bateria SQL — cortesia (20261202220000). Roda SOMENTE no TEST; termina em erro proposital.
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('ffffffff-0000-0000-0000-0000000000c1', 'ct_owner', 'CT Dono', 'ct1@example.invalid', 'user', 'active'),
  ('ffffffff-0000-0000-0000-0000000000c2', 'ct_emp', 'CT Funcionario', 'ct2@example.invalid', 'user', 'active'),
  ('ffffffff-0000-0000-0000-0000000000c3', 'ct_other', 'CT Outro Dono', 'ct3@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('ffffffff-1000-0000-0000-0000000000c1', '[CT] Empresa', 'bakery', 'active'),
  ('ffffffff-1000-0000-0000-0000000000c3', '[CT] Outra', 'bakery', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('ffffffff-1000-0000-0000-0000000000c1', 'ffffffff-0000-0000-0000-0000000000c1', 'owner'),
  ('ffffffff-1000-0000-0000-0000000000c1', 'ffffffff-0000-0000-0000-0000000000c2', 'employee'),
  ('ffffffff-1000-0000-0000-0000000000c3', 'ffffffff-0000-0000-0000-0000000000c3', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  select c, (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual'
    from unnest(array['ffffffff-1000-0000-0000-0000000000c1', 'ffffffff-1000-0000-0000-0000000000c3']::uuid[]) c;
insert into public.services (id, company_id, name, sale_price, cost_price) values
  ('ffffffff-2000-0000-0000-0000000000c1', 'ffffffff-1000-0000-0000-0000000000c1', 'CT Servico', 100, 10);
insert into public.products (id, company_id, name, sale_price, cost_price, stock_quantity) values
  ('ffffffff-3000-0000-0000-0000000000c1', 'ffffffff-1000-0000-0000-0000000000c1', 'CT Produto', 30, 12, 10);
insert into public.customers (id, company_id, name, birth_date) values
  ('ffffffff-4000-0000-0000-0000000000c1', 'ffffffff-1000-0000-0000-0000000000c1', 'CT Cliente', current_date - interval '30 years');
insert into public.loyalty_settings (company_id, enabled, grant_on, points_per_currency_unit, first_purchase_bonus_points, birthday_bonus_points, min_purchase_amount_for_points)
  values ('ffffffff-1000-0000-0000-0000000000c1', true, 'completion', 1, 50, 20, 0)
  on conflict (company_id) do update set enabled = true, grant_on = 'completion', points_per_currency_unit = 1, first_purchase_bonus_points = 50, birthday_bonus_points = 20, min_purchase_amount_for_points = 0;
insert into public.appointments (id, company_id, customer_id, service_id, starts_at, ends_at, duration_minutes, price, status) values
  ('ffffffff-7000-0000-0000-0000000000c1', 'ffffffff-1000-0000-0000-0000000000c1', 'ffffffff-4000-0000-0000-0000000000c1', 'ffffffff-2000-0000-0000-0000000000c1', now() - interval '3 hours', now() - interval '2 hours', 60, 100, 'scheduled'),
  ('ffffffff-7000-0000-0000-0000000000c2', 'ffffffff-1000-0000-0000-0000000000c1', 'ffffffff-4000-0000-0000-0000000000c1', 'ffffffff-2000-0000-0000-0000000000c1', now() - interval '5 hours', now() - interval '4 hours', 60, 100, 'scheduled');
-- venda avulsa em rascunho: 2 produtos de 30
insert into public.sales (id, company_id, customer_id, user_id) values
  ('ffffffff-5000-0000-0000-0000000000c1', 'ffffffff-1000-0000-0000-0000000000c1', 'ffffffff-4000-0000-0000-0000000000c1', 'ffffffff-0000-0000-0000-0000000000c1');
insert into public.sale_items (company_id, sale_id, item_type, product_id, description, quantity, unit_price, unit_cost, discount_amount, subtotal, total_amount) values
  ('ffffffff-1000-0000-0000-0000000000c1', 'ffffffff-5000-0000-0000-0000000000c1', 'product', 'ffffffff-3000-0000-0000-0000000000c1', 'CT Produto', 2, 30, 12, 0, 60, 60);

create temp table r (n serial, caso text, resultado text, ok boolean);
grant all on r to authenticated;
grant all on sequence r_n_seq to authenticated;

-- executa como o usuário e devolve 'ok' ou a mensagem de erro
create function pg_temp.como(p_user text, p_sql text) returns text language plpgsql as $$
declare v text := 'ok';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    execute p_sql;
  exception when others then v := sqlerrm;
  end;
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return v;
end $$;

insert into r(caso, resultado, ok)
select '01 funcionário não dá cortesia', x, x like 'Só o dono ou o gerente%' from (select pg_temp.como('ct_emp', $q$select public.complete_appointment('ffffffff-7000-0000-0000-0000000000c1', null, null, 'amiga da casa')$q$) x) t;
insert into r(caso, resultado, ok)
select '02 recusa do funcionário não deixa venda nem conclui', a.status::text || '|' || coalesce(a.sale_id::text, 'sem venda') || '|' || (select count(*) from public.sales where company_id = a.company_id), a.status = 'scheduled' and a.sale_id is null and (select count(*) from public.sales where company_id = a.company_id) = 1
  from public.appointments a where a.id = 'ffffffff-7000-0000-0000-0000000000c1';
insert into r(caso, resultado, ok)
select '03 dono de outra empresa não alcança a venda', x, x = 'Venda não encontrada.' from (select pg_temp.como('ct_other', $q$select public.complete_sale_as_courtesy('ffffffff-5000-0000-0000-0000000000c1', 'tentativa')$q$) x) t;
insert into r(caso, resultado, ok)
select '04 motivo curto recusado', x, x like 'Informe o motivo%' from (select pg_temp.como('ct_owner', $q$select public.complete_sale_as_courtesy('ffffffff-5000-0000-0000-0000000000c1', '  a ')$q$) x) t;
insert into r(caso, resultado, ok)
select '05 cortesia com forma de pagamento recusada', x, x = 'Cortesia não tem pagamento.' from (select pg_temp.como('ct_owner', $q$select public.complete_appointment('ffffffff-7000-0000-0000-0000000000c1', 'pix', null, 'amiga da casa')$q$) x) t;

insert into r(caso, resultado, ok)
select '06 dono conclui atendimento como cortesia', x, x = 'ok' from (select pg_temp.como('ct_owner', $q$select public.complete_appointment('ffffffff-7000-0000-0000-0000000000c1', null, null, 'amiga da casa')$q$) x) t;
insert into r(caso, resultado, ok)
select '07 venda cortesia: total 0, valor de tabela 100, motivo guardado', concat_ws('|', s.status, s.subtotal, s.discount_amount, s.total_amount, s.payment_status, s.courtesy_reason), s.status::text = 'courtesy' and s.subtotal = 100 and s.discount_amount = 100 and s.total_amount = 0 and s.payment_status = 'paid' and s.courtesy_reason = 'amiga da casa' and a.status = 'completed'
  from public.appointments a join public.sales s on s.id = a.sale_id where a.id = 'ffffffff-7000-0000-0000-0000000000c1';
insert into r(caso, resultado, ok)
select '08 sem pagamento, caixa, financeiro nem pontos', concat_ws('|', p, f, l), p = 0 and f = 0 and l = 0
  from (select (select count(*) from public.sale_payments where company_id = 'ffffffff-1000-0000-0000-0000000000c1') p,
               (select count(*) from public.financial_entries where company_id = 'ffffffff-1000-0000-0000-0000000000c1') f,
               (select count(*) from public.loyalty_transactions where company_id = 'ffffffff-1000-0000-0000-0000000000c1') l) t;

insert into r(caso, resultado, ok)
select '09 venda avulsa vira cortesia', x, x = 'ok' from (select pg_temp.como('ct_owner', $q$select public.complete_sale_as_courtesy('ffffffff-5000-0000-0000-0000000000c1', 'brinde de inauguracao')$q$) x) t;
insert into r(caso, resultado, ok)
select '10 estoque baixa', stock_quantity::text, stock_quantity = 8 from public.products where id = 'ffffffff-3000-0000-0000-0000000000c1';
insert into r(caso, resultado, ok)
select '11 não aceita pagamento depois', x, x like '%excede o saldo%' from (select pg_temp.como('ct_owner', $q$select public.add_sale_payment('ffffffff-5000-0000-0000-0000000000c1', 'pix', 10, null)$q$) x) t;
insert into r(caso, resultado, ok)
select '12 usuário não escreve o motivo direto', x, x like '%permission denied%' from (select pg_temp.como('ct_owner', $q$update public.sales set courtesy_reason = 'forjado' where id = 'ffffffff-5000-0000-0000-0000000000c1'$q$) x) t;

-- relatórios
insert into r(caso, resultado, ok)
select '13 resumo: fora da receita, aparece em cortesias', concat_ws('|', j->>'revenue', j->>'completed_sales', j->>'receivable', j->>'courtesy_count', j->>'courtesy_value'),
       (j->>'revenue')::numeric = 0 and (j->>'completed_sales')::int = 0 and (j->>'receivable')::numeric = 0 and (j->>'courtesy_count')::int = 2 and (j->>'courtesy_value')::numeric = 160
  from (select public.report_summary('ffffffff-1000-0000-0000-0000000000c1', now() - interval '1 day', now() + interval '1 day', now() + interval '1 day') j) t;
insert into r(caso, resultado, ok)
select '14 vendas, clientes e comissão não contam a cortesia', concat_ws('|', v->>'sales', v->>'discounts', c#>>'{new,sales}', m->>'items_total'),
       (v->>'sales')::int = 0 and (v->>'discounts')::numeric = 0 and coalesce((c#>>'{new,sales}')::int, 0) = 0 and (m->>'items_total')::int = 0
  from (select public.report_sales('ffffffff-1000-0000-0000-0000000000c1', now() - interval '1 day', now() + interval '1 day') v,
               public.report_customers('ffffffff-1000-0000-0000-0000000000c1', now() - interval '1 day', now() + interval '1 day') c,
               public.report_commission('ffffffff-1000-0000-0000-0000000000c1', now() - interval '1 day', now() + interval '1 day') m) t;

-- cancelar
insert into r(caso, resultado, ok)
select '15 cancelar cortesia do atendimento', x, x = 'ok' from (select pg_temp.como('ct_owner', $q$select public.cancel_sale((select sale_id from public.appointments where id = 'ffffffff-7000-0000-0000-0000000000c1'), 'engano')$q$) x) t;
insert into r(caso, resultado, ok)
select '16 atendimento reabre', status::text || '|' || coalesce(sale_id::text, 'sem venda'), status = 'scheduled' and sale_id is null from public.appointments where id = 'ffffffff-7000-0000-0000-0000000000c1';
insert into r(caso, resultado, ok)
select '17 cancelar cortesia com produto', x, x = 'ok' from (select pg_temp.como('ct_owner', $q$select public.cancel_sale('ffffffff-5000-0000-0000-0000000000c1', 'engano')$q$) x) t;
insert into r(caso, resultado, ok)
select '18 estoque volta, sem pontos estornados', p.stock_quantity::text || '|' || (select count(*) from public.loyalty_transactions where company_id = p.company_id), p.stock_quantity = 10 and not exists (select 1 from public.loyalty_transactions where company_id = p.company_id)
  from public.products p where p.id = 'ffffffff-3000-0000-0000-0000000000c1';

-- o caminho normal continua igual (chamada antiga, 1 argumento, e com pagamento)
insert into r(caso, resultado, ok)
select '19 conclusão normal com Pix continua', x, x = 'ok' from (select pg_temp.como('ct_emp', $q$select public.complete_appointment(p_appointment_id => 'ffffffff-7000-0000-0000-0000000000c2', p_method => 'pix', p_amount => null)$q$) x) t;
insert into r(caso, resultado, ok)
select '20 normal: concluída, paga e com pontos', concat_ws('|', s.status, s.total_amount, s.payment_status, (select count(*) from public.loyalty_transactions where reference_id = s.id)),
       s.status = 'completed' and s.total_amount = 100 and s.payment_status = 'paid' and exists (select 1 from public.loyalty_transactions where reference_id = s.id)
  from public.appointments a join public.sales s on s.id = a.sale_id where a.id = 'ffffffff-7000-0000-0000-0000000000c2';

insert into r(caso, resultado, ok)
select '21 anon não executa', concat_ws('/', has_function_privilege('anon', 'public.complete_sale_as_courtesy(uuid,text)', 'execute'), has_function_privilege('anon', 'public.complete_appointment(uuid,public.sale_payment_method,numeric,text,boolean,boolean)', 'execute')),
  not has_function_privilege('anon', 'public.complete_sale_as_courtesy(uuid,text)', 'execute') and not has_function_privilege('anon', 'public.complete_appointment(uuid,public.sale_payment_method,numeric,text,boolean,boolean)', 'execute');

do $result$
declare v jsonb;
begin
  select jsonb_build_object('total', count(*), 'pass', count(*) filter (where ok), 'fail', count(*) filter (where ok is not true),
           'falhas', coalesce(jsonb_agg(jsonb_build_object('caso', caso, 'resultado', resultado) order by n) filter (where ok is not true), '[]'::jsonb))
    into v from r;
  raise exception 'RESULT: %', v;
end $result$;
