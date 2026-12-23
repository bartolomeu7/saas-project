-- Controlar estoque por produto (20261223000000). Roda SOMENTE em TEST ou base temporária; termina em erro proposital.
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('eeeeeeee-0000-0000-0000-0000000000b1', 'ce_owner', 'CE Dono', 'ce1@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('eeeeeeee-1000-0000-0000-0000000000b1', '[CE] Lanchonete', 'snack_bar', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('eeeeeeee-1000-0000-0000-0000000000b1', 'eeeeeeee-0000-0000-0000-0000000000b1', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  values ('eeeeeeee-1000-0000-0000-0000000000b1', (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual');

-- A = lanche feito na hora (sem controle, saldo 0); B = refrigerante (controla, saldo 10)
insert into public.products (id, company_id, name, sale_price, cost_price, stock_quantity, tracks_stock) values
  ('eeeeeeee-3000-0000-0000-0000000000b1', 'eeeeeeee-1000-0000-0000-0000000000b1', 'CE Lanche', 20, 8, 0, false),
  ('eeeeeeee-3000-0000-0000-0000000000b2', 'eeeeeeee-1000-0000-0000-0000000000b1', 'CE Refri', 6, 3, 10, true);
insert into public.products (id, company_id, name, sale_price, cost_price, stock_quantity) values
  ('eeeeeeee-3000-0000-0000-0000000000b3', 'eeeeeeee-1000-0000-0000-0000000000b1', 'CE Padrão', 5, 2, 4);

insert into public.sales (id, company_id, user_id)
  select s::uuid, 'eeeeeeee-1000-0000-0000-0000000000b1', 'eeeeeeee-0000-0000-0000-0000000000b1'
  from unnest(array['eeeeeeee-5000-0000-0000-0000000000b1','eeeeeeee-5000-0000-0000-0000000000b2','eeeeeeee-5000-0000-0000-0000000000b3',
                    'eeeeeeee-5000-0000-0000-0000000000b4','eeeeeeee-5000-0000-0000-0000000000b5']) s;
-- b1: 3 lanches (sem saldo) | b2: 2 lanches + 4 refris | b3: 5 padrão (saldo 4) | b4: 2 refris | b5: 2 lanches
insert into public.sale_items (company_id, sale_id, item_type, product_id, description, quantity, unit_price, unit_cost, discount_amount, subtotal, total_amount)
  select 'eeeeeeee-1000-0000-0000-0000000000b1', s::uuid, 'product', p::uuid, 'item', q, 10, 4, 0, 10 * q, 10 * q
  from (values
    ('eeeeeeee-5000-0000-0000-0000000000b1', 'eeeeeeee-3000-0000-0000-0000000000b1', 3),
    ('eeeeeeee-5000-0000-0000-0000000000b2', 'eeeeeeee-3000-0000-0000-0000000000b1', 2),
    ('eeeeeeee-5000-0000-0000-0000000000b2', 'eeeeeeee-3000-0000-0000-0000000000b2', 4),
    ('eeeeeeee-5000-0000-0000-0000000000b3', 'eeeeeeee-3000-0000-0000-0000000000b3', 5),
    ('eeeeeeee-5000-0000-0000-0000000000b4', 'eeeeeeee-3000-0000-0000-0000000000b2', 2),
    ('eeeeeeee-5000-0000-0000-0000000000b5', 'eeeeeeee-3000-0000-0000-0000000000b1', 2)) v(s, p, q);

create temp table r (n serial, caso text, resultado text, ok boolean);

select set_config('request.jwt.claims', '{"sub":"ce_owner","role":"authenticated"}', true);

do $$
declare v_a numeric; v_b numeric; v_msg text; v_n bigint;
begin
  -- 01 produto novo controla estoque por padrão
  insert into r(caso, resultado, ok)
    select '01 padrão controla estoque', tracks_stock::text, tracks_stock from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000b3';

  -- 02 vende sem saldo e não baixa nem registra movimento
  perform public.complete_sale('eeeeeeee-5000-0000-0000-0000000000b1');
  select stock_quantity into v_a from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000b1';
  select count(*) into v_n from public.stock_movements where reference_id = 'eeeeeeee-5000-0000-0000-0000000000b1';
  insert into r(caso, resultado, ok) values ('02 sem controle vende sem saldo', v_a || '|' || v_n, v_a = 0 and v_n = 0);

  -- 03 cancelar devolve nada
  perform public.cancel_sale('eeeeeeee-5000-0000-0000-0000000000b1', 'teste');
  select stock_quantity into v_a from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000b1';
  select count(*) into v_n from public.stock_movements where reference_id = 'eeeeeeee-5000-0000-0000-0000000000b1';
  insert into r(caso, resultado, ok) values ('03 cancelar sem controle não mexe no saldo', v_a || '|' || v_n, v_a = 0 and v_n = 0);

  -- 04 venda mista: só o refri baixa; cancelar devolve só o refri
  perform public.complete_sale('eeeeeeee-5000-0000-0000-0000000000b2');
  select stock_quantity into v_a from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000b1';
  select stock_quantity into v_b from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000b2';
  insert into r(caso, resultado, ok) values ('04 mista baixa só o que controla', v_a || '|' || v_b, v_a = 0 and v_b = 6);
  perform public.cancel_sale('eeeeeeee-5000-0000-0000-0000000000b2', 'teste');
  select stock_quantity into v_a from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000b1';
  select stock_quantity into v_b from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000b2';
  insert into r(caso, resultado, ok) values ('05 mista devolve só o que baixou', v_a || '|' || v_b, v_a = 0 and v_b = 10);

  -- 06 quem controla continua sendo barrado sem saldo
  begin
    perform public.complete_sale('eeeeeeee-5000-0000-0000-0000000000b3');
    v_msg := 'concluiu';
  exception when others then v_msg := sqlerrm;
  end;
  insert into r(caso, resultado, ok) values ('06 controlado sem saldo é recusado', v_msg, v_msg like 'Estoque insuficiente%');

  -- 07 vendeu controlando e depois parou de controlar: cancelar ainda devolve (o movimento existe)
  perform public.complete_sale('eeeeeeee-5000-0000-0000-0000000000b4');
  update public.products set tracks_stock = false where id = 'eeeeeeee-3000-0000-0000-0000000000b2';
  perform public.cancel_sale('eeeeeeee-5000-0000-0000-0000000000b4', 'teste');
  select stock_quantity into v_b from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000b2';
  insert into r(caso, resultado, ok) values ('07 parou de controlar depois: devolve o que baixou', v_b::text, v_b = 10);

  -- 08 vendeu sem controle e depois passou a controlar: cancelar não inventa saldo
  perform public.complete_sale('eeeeeeee-5000-0000-0000-0000000000b5');
  update public.products set tracks_stock = true where id = 'eeeeeeee-3000-0000-0000-0000000000b1';
  perform public.cancel_sale('eeeeeeee-5000-0000-0000-0000000000b5', 'teste');
  select stock_quantity into v_a from public.products where id = 'eeeeeeee-3000-0000-0000-0000000000b1';
  insert into r(caso, resultado, ok) values ('08 passou a controlar depois: não inventa saldo', v_a::text, v_a = 0);

  -- 09 o dono (papel authenticated) salva produto existente com show_in_catalog e tracks_stock
  begin
    set local role authenticated;
    update public.products set show_in_catalog = false, tracks_stock = false where id = 'eeeeeeee-3000-0000-0000-0000000000b3';
    get diagnostics v_n = row_count;
    reset role;
    v_msg := 'linhas: ' || v_n;
  exception when others then
    reset role;
    v_msg := sqlerrm; v_n := -1;
  end;
  insert into r(caso, resultado, ok) values ('09 dono salva show_in_catalog e tracks_stock', v_msg, v_n = 1);
end $$;

do $$
declare v text;
begin
  select string_agg(case when ok then 'OK  ' else 'FALHA ' end || caso || ' = ' || resultado, E'\n' order by n) into v from r;
  raise exception E'RESULTADO (% falhas)\n%', (select count(*) from r where not ok), v;
end $$;
rollback;
