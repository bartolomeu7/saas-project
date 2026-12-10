-- Mesmo produto em duas linhas (20261210120000). Roda SOMENTE em TEST ou base temporária; termina em erro proposital.
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('eeeeeeee-0000-0000-0000-0000000000a1', 'lr_owner', 'LR Dono', 'lr1@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('eeeeeeee-1000-0000-0000-0000000000a1', '[LR] Empresa', 'bakery', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('eeeeeeee-1000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000a1', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  values ('eeeeeeee-1000-0000-0000-0000000000a1', (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual');
insert into public.products (id, company_id, name, sale_price, cost_price, stock_quantity) values
  ('eeeeeeee-3000-0000-0000-0000000000a1', 'eeeeeeee-1000-0000-0000-0000000000a1', 'LR Produto', 30, 12, 10);
-- venda 1: 3 + 4 unidades (cabe); venda 2: 6 + 6 (não cabe)
insert into public.sales (id, company_id, user_id) values
  ('eeeeeeee-5000-0000-0000-0000000000a1', 'eeeeeeee-1000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000a1'),
  ('eeeeeeee-5000-0000-0000-0000000000a2', 'eeeeeeee-1000-0000-0000-0000000000a1', 'eeeeeeee-0000-0000-0000-0000000000a1');
insert into public.sale_items (company_id, sale_id, item_type, product_id, description, quantity, unit_price, unit_cost, discount_amount, subtotal, total_amount)
  select 'eeeeeeee-1000-0000-0000-0000000000a1', s::uuid, 'product', 'eeeeeeee-3000-0000-0000-0000000000a1', 'LR Produto', q, 30, 12, 0, 30 * q, 30 * q
  from (values ('eeeeeeee-5000-0000-0000-0000000000a1', 3), ('eeeeeeee-5000-0000-0000-0000000000a1', 4),
               ('eeeeeeee-5000-0000-0000-0000000000a2', 6), ('eeeeeeee-5000-0000-0000-0000000000a2', 6)) v(s, q);

create temp table r (n serial, caso text, resultado text, ok boolean);

select set_config('request.jwt.claims', '{"sub":"lr_owner","role":"authenticated"}', true);

do $$
declare v_stock numeric; v_msg text;
begin
  perform public.complete_sale('eeeeeeee-5000-0000-0000-0000000000a1');
  select stock_quantity into v_stock from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000a1';
  insert into r(caso, resultado, ok) values ('01 conclui somando as linhas', v_stock::text, v_stock = 3);
  insert into r(caso, resultado, ok)
    select '02 um movimento com a soma', count(*) || '|' || sum(quantity), count(*) = 1 and sum(quantity) = 7
    from public.stock_movements where reference_id = 'eeeeeeee-5000-0000-0000-0000000000a1';

  perform public.cancel_sale('eeeeeeee-5000-0000-0000-0000000000a1', 'teste');
  select stock_quantity into v_stock from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000a1';
  insert into r(caso, resultado, ok) values ('03 cancelar devolve tudo', v_stock::text, v_stock = 10);

  begin
    perform public.complete_sale('eeeeeeee-5000-0000-0000-0000000000a2');
    v_msg := 'concluiu';
  exception when others then v_msg := sqlerrm;
  end;
  select stock_quantity into v_stock from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000a1';
  insert into r(caso, resultado, ok) values ('04 soma acima do estoque é recusada', v_msg || ' | ' || v_stock, v_msg like 'Estoque insuficiente%' and v_stock = 10);
end $$;

do $$
declare v text;
begin
  select string_agg(case when ok then 'OK  ' else 'FALHA ' end || caso || ' = ' || resultado, E'\n' order by n) into v from r;
  raise exception E'RESULTADO (% falhas)\n%', (select count(*) from r where not ok), v;
end $$;
rollback;
