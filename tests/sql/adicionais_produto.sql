-- Adicionais do produto (20261225000000). Roda SOMENTE em TEST ou base temporária; termina em erro proposital.
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('adadadad-0000-0000-0000-0000000000b1', 'ad_owner', 'AD Dono', 'ad1@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('adadadad-1000-0000-0000-0000000000b1', '[AD] Açaí', 'snack_bar', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('adadadad-1000-0000-0000-0000000000b1', 'adadadad-0000-0000-0000-0000000000b1', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  values ('adadadad-1000-0000-0000-0000000000b1', (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual');
insert into public.products (id, company_id, name, sale_price, cost_price, stock_quantity, tracks_stock) values
  ('adadadad-3000-0000-0000-0000000000b1', 'adadadad-1000-0000-0000-0000000000b1', 'AD Açaí 500ml', 22, 8, 0, false),
  ('adadadad-3000-0000-0000-0000000000b2', 'adadadad-1000-0000-0000-0000000000b1', 'AD Granola', 2, 0.5, 0, false);
insert into public.products (id, company_id, name, sale_price, cost_price, stock_quantity, tracks_stock) values
  ('adadadad-3000-0000-0000-0000000000b3', 'adadadad-1000-0000-0000-0000000000b1', 'AD Refri com saldo', 6, 3, 10, true);

create temp table r (n serial, caso text, resultado text, ok boolean);
select set_config('request.jwt.claims', '{"sub":"ad_owner","role":"authenticated"}', true);

do $$
declare v_msg text; v_n bigint; v_a boolean; v_b boolean;
begin
  -- 01 produto novo não é adicional nem oferece adicionais
  select is_addon, accepts_addons into v_a, v_b from public.products where id = 'adadadad-3000-0000-0000-0000000000b1';
  insert into r(caso, resultado, ok) values ('01 padrão: nenhum marcador', v_a || '|' || v_b, not v_a and not v_b);

  -- 02 o dono (authenticated) marca os dois produtos pelo UPDATE direto
  begin
    set local role authenticated;
    update public.products set accepts_addons = true where id = 'adadadad-3000-0000-0000-0000000000b1';
    get diagnostics v_n = row_count;
    update public.products set is_addon = true where id = 'adadadad-3000-0000-0000-0000000000b2';
    v_msg := 'ok';
  exception when others then v_msg := sqlerrm; v_n := -1;
  end;
  reset role;
  perform set_config('request.jwt.claims', '{"sub":"ad_owner","role":"authenticated"}', true);
  select accepts_addons into v_a from public.products where id = 'adadadad-3000-0000-0000-0000000000b1';
  select is_addon into v_b from public.products where id = 'adadadad-3000-0000-0000-0000000000b2';
  insert into r(caso, resultado, ok) values ('02 dono marca aceita/é adicional', v_msg || '|' || v_a || '|' || v_b, v_msg = 'ok' and v_a and v_b);

  -- 03 um adicional não pode aceitar adicionais
  begin
    update public.products set accepts_addons = true where id = 'adadadad-3000-0000-0000-0000000000b2';
    v_msg := 'aceitou';
  exception when others then v_msg := sqlerrm;
  end;
  insert into r(caso, resultado, ok) values ('03 adicional não aceita adicionais', v_msg, v_msg like '%products_addon_not_accepts_addons%');

  -- 04 e o contrário: quem aceita adicionais não vira adicional
  begin
    update public.products set is_addon = true where id = 'adadadad-3000-0000-0000-0000000000b1';
    v_msg := 'aceitou';
  exception when others then v_msg := sqlerrm;
  end;
  insert into r(caso, resultado, ok) values ('04 quem aceita não vira adicional', v_msg, v_msg like '%products_addon_not_accepts_addons%');

  -- 05 produto que controla estoque não vira adicional (o saldo sumiria sem registro)
  begin
    update public.products set is_addon = true where id = 'adadadad-3000-0000-0000-0000000000b3';
    v_msg := 'aceitou';
  exception when others then v_msg := sqlerrm;
  end;
  insert into r(caso, resultado, ok) values ('05 com controle de estoque não vira adicional', v_msg, v_msg like '%products_addon_no_stock_control%');

  -- 06 adicional não volta a controlar estoque
  begin
    update public.products set tracks_stock = true where id = 'adadadad-3000-0000-0000-0000000000b2';
    v_msg := 'aceitou';
  exception when others then v_msg := sqlerrm;
  end;
  insert into r(caso, resultado, ok) values ('06 adicional não passa a controlar estoque', v_msg, v_msg like '%products_addon_no_stock_control%');

  -- 07 cadastrar já como adicional controlando estoque também é recusado
  begin
    insert into public.products (company_id, name, sale_price, is_addon, tracks_stock) values ('adadadad-1000-0000-0000-0000000000b1', 'AD Bacon', 3, true, true);
    v_msg := 'aceitou';
  exception when others then v_msg := sqlerrm;
  end;
  insert into r(caso, resultado, ok) values ('07 cadastro de adicional com controle é recusado', v_msg, v_msg like '%products_addon_no_stock_control%');
end $$;

do $$
declare v text;
begin
  select string_agg(case when ok then 'OK  ' else 'FALHA ' end || caso || ' = ' || resultado, E'\n' order by n) into v from r;
  raise exception E'RESULTADO (% falhas)\n%', (select count(*) from r where not ok), v;
end $$;
rollback;
