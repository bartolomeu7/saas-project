-- =============================================================================
-- Bateria SQL — selo "Mais pedido" no catálogo (20261231020000_catalog_top_sellers): a vitrine devolve best_seller em cada produto.
-- Regra: nos últimos 30 dias, cada pedido online (qualquer etapa) ou venda de balcão concluída conta UMA vez por produto (quantidade e linhas repetidas
-- não somam); só vale com pelo menos 5 pedidos; ficam os 3 primeiros (empate: nome); só com mais de 3 produtos visíveis na vitrine.
-- Rodar em uma CÓPIA do banco, DEPOIS das migrations anteriores e da 20261231020000. Transação que termina em erro proposital (RESULT: ...): nada persiste.
-- Loja A (loja-mp): regra completa. B (loja-mpb): isolamento. C (loja-mpc): limiar e janela de 30 dias. E (loja-mpe): trava de "mais de 3 produtos".
-- Atenção: dentro da transação now() não anda; os pedidos e vendas recebem datas explícitas (dias atrás) e as janelas de teste ficam 1 minuto de cada lado do limite.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('dadadada-0000-0000-0000-000000000001', 'mp_owner', 'MP Dono', 'mp-owner@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status)
  select ('dadadada-1000-0000-0000-00000000000' || c)::uuid, '[MPTEST] Loja ' || c, 'other', 'active' from generate_series(1, 5) c;
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  select ('dadadada-1000-0000-0000-00000000000' || c)::uuid, (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual'
    from generate_series(1, 5) c;
insert into public.catalog_settings (company_id, enabled, slug) values
  ('dadadada-1000-0000-0000-000000000001', true, 'loja-mp'),
  ('dadadada-1000-0000-0000-000000000002', true, 'loja-mpb'),
  ('dadadada-1000-0000-0000-000000000003', true, 'loja-mpc'),
  ('dadadada-1000-0000-0000-000000000005', true, 'loja-mpe');
insert into public.services (id, company_id, name) values ('dadadada-4000-0000-0000-000000000001', 'dadadada-1000-0000-0000-000000000001', 'MP Servico');

-- id do produto: loja (1 = A, 2 = B, 3 = C, 5 = E) + número
create or replace function pg_temp.pid(c int, n int) returns uuid language sql as $$ select ('dadadada-2000-0000-000' || c || '-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.cid(c int) returns uuid language sql as $$ select ('dadadada-1000-0000-0000-00000000000' || c)::uuid $$;

-- loja A: 6 na vitrine; Inativo, Oculto e Adicional nunca aparecem
insert into public.products (id, company_id, name, sale_price, status, tracks_stock, is_addon, accepts_addons, show_in_catalog) values
  (pg_temp.pid(1, 1), pg_temp.cid(1), 'MP Alfa',      30, 'active',   false, false, false, true),
  (pg_temp.pid(1, 2), pg_temp.cid(1), 'MP Beta',      30, 'active',   false, false, false, true),
  (pg_temp.pid(1, 3), pg_temp.cid(1), 'MP Gama',      30, 'active',   false, false, false, true),
  (pg_temp.pid(1, 4), pg_temp.cid(1), 'MP Delta',     30, 'active',   false, false, false, true),
  (pg_temp.pid(1, 5), pg_temp.cid(1), 'MP Epsilon',   30, 'active',   false, false, false, true),
  (pg_temp.pid(1, 6), pg_temp.cid(1), 'MP Zeta',      30, 'active',   false, false, false, true),
  (pg_temp.pid(1, 7), pg_temp.cid(1), 'MP Inativo',   30, 'inactive', false, false, false, true),
  (pg_temp.pid(1, 8), pg_temp.cid(1), 'MP Oculto',    30, 'active',   false, false, false, false),
  (pg_temp.pid(1, 9), pg_temp.cid(1), 'MP Adicional',  2, 'active',   false, true,  false, true);
-- loja B: 4 na vitrine, sem pedido nenhum no começo
insert into public.products (id, company_id, name, sale_price, status, tracks_stock, is_addon, accepts_addons, show_in_catalog)
  select pg_temp.pid(2, n), pg_temp.cid(2), 'MP Alheio' || n, 30, 'active', false, false, false, true from generate_series(1, 4) n;
-- loja C: 5 na vitrine
insert into public.products (id, company_id, name, sale_price, status, tracks_stock, is_addon, accepts_addons, show_in_catalog)
  select pg_temp.pid(3, n), pg_temp.cid(3), 'MP C' || n, 30, 'active', false, false, false, true from generate_series(1, 5) n;
-- loja E: 3 na vitrine (E1..E3) + inativo, oculto e adicional (E4..E6)
insert into public.products (id, company_id, name, sale_price, status, tracks_stock, is_addon, accepts_addons, show_in_catalog) values
  (pg_temp.pid(5, 1), pg_temp.cid(5), 'MP E1', 30, 'active',   false, false, false, true),
  (pg_temp.pid(5, 2), pg_temp.cid(5), 'MP E2', 30, 'active',   false, false, false, true),
  (pg_temp.pid(5, 3), pg_temp.cid(5), 'MP E3', 30, 'active',   false, false, false, true),
  (pg_temp.pid(5, 4), pg_temp.cid(5), 'MP E4', 30, 'inactive', false, false, false, true),
  (pg_temp.pid(5, 5), pg_temp.cid(5), 'MP E5', 30, 'active',   false, false, false, false),
  (pg_temp.pid(5, 6), pg_temp.cid(5), 'MP E6',  2, 'active',   false, true,  false, true);

create temp table r (n serial, label text, ok boolean, got text);
create or replace function pg_temp.chk(l text, q text, e text) returns void language plpgsql as $$
declare v text; got text;
begin
  begin execute q into v; got := 'OK=' || coalesce(v, 'null');
  exception when others then got := 'ERR=' || sqlerrm; end;
  insert into r(label, got, ok) values (l, left(got, 240), case when e like 'ERR=%' then got like 'ERR=%' and position(substr(e, 5) in got) > 0 else got = e end);
end $$;
create temp sequence nseq;
-- p_qtd pedidos online do produto, feitos p_days dias atrás, cada um com p_lines linhas de quantidade p_quantity (p_prod nulo = linha de produto apagado)
create or replace function pg_temp.pedido(p_company uuid, p_prod uuid, p_qtd int, p_days numeric, p_status text default 'concluido', p_lines int default 1, p_quantity int default 1) returns void language plpgsql as $$
declare i int; l int; v uuid;
begin
  for i in 1..p_qtd loop
    insert into public.catalog_orders (company_id, number, customer_name, customer_phone, customer_address, subtotal, delivery_fee, total, payment_method, consent_at, status, created_at)
    values (p_company, nextval('pg_temp.nseq'), 'Cliente', '5511999990000', '{}'::jsonb, 20, 0, 20, 'pix', now(), p_status, now() - make_interval(secs => p_days * 86400))
    returning id into v;
    for l in 1..p_lines loop
      insert into public.catalog_order_items (order_id, company_id, product_id, name, unit, quantity, unit_price) values (v, p_company, p_prod, 'Item', 'un', p_quantity, 20);
    end loop;
  end loop;
end $$;
-- p_qtd vendas de balcão do produto (ou do serviço MP Servico, se p_tipo = 'service'), p_days dias atrás, no estado p_status; p_com_servico põe uma segunda linha de serviço na mesma venda
create or replace function pg_temp.venda(p_company uuid, p_prod uuid, p_qtd int, p_days numeric, p_status text default 'completed', p_tipo text default 'product', p_com_servico boolean default false) returns void language plpgsql as $$
declare i int; v uuid;
begin
  for i in 1..p_qtd loop
    insert into public.sales (company_id, user_id, status, subtotal, total_amount, sold_at)
    values (p_company, 'dadadada-0000-0000-0000-000000000001', 'draft', 20, 20, now() - make_interval(secs => p_days * 86400)) returning id into v;
    if p_tipo = 'product' then
      insert into public.sale_items (company_id, sale_id, item_type, product_id, description, quantity, unit_price, subtotal, total_amount) values (p_company, v, 'product', p_prod, 'Item', 1, 20, 20, 20);
    end if;
    if p_tipo = 'service' or p_com_servico then
      insert into public.sale_items (company_id, sale_id, item_type, service_id, description, quantity, unit_price, subtotal, total_amount) values (p_company, v, 'service', 'dadadada-4000-0000-0000-000000000001', 'Servico', 1, 20, 20, 20);
    end if;
    if p_status = 'completed' then update public.sales set status = 'completed', completed_at = sold_at where id = v;
    elsif p_status = 'cancelled' then update public.sales set status = 'cancelled', cancelled_at = sold_at, cancelled_reason = 'teste' where id = v;
    end if;
  end loop;
end $$;
-- nomes dos produtos com o selo na loja, em ordem alfabética (vazio = nenhum)
create or replace function pg_temp.top(slug text) returns text language sql as $$
  select coalesce(string_agg(p ->> 'name', ',' order by p ->> 'name'), '') from jsonb_array_elements(public.public_catalog_info(slug) -> 'products') p where (p ->> 'best_seller')::boolean $$;

-- ---------------------------------------------------------------- dados da loja A (estado S0)
-- Alfa 10 (6 online em 3 etapas + 4 vendas), Beta 7, Gama 5 (limite), Delta 5 (só vendas), Epsilon 4 (abaixo do limite)
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 1), 2, 5, 'novo');
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 1), 2, 5, 'em_producao');
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 1), 2, 5, 'concluido');
select pg_temp.venda(pg_temp.cid(1), pg_temp.pid(1, 1), 4, 5);
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 2), 7, 5);
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 3), 5, 5);
select pg_temp.venda(pg_temp.cid(1), pg_temp.pid(1, 4), 5, 5);
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 5), 4, 5);
-- Zeta: nada que conte (pedidos de 45 dias atrás, vendas em rascunho, canceladas e de 40 dias atrás, e 8 pedidos de OUTRA loja com o id dele)
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 6), 8, 45);
select pg_temp.venda(pg_temp.cid(1), pg_temp.pid(1, 6), 6, 5, 'draft');
select pg_temp.venda(pg_temp.cid(1), pg_temp.pid(1, 6), 6, 5, 'cancelled');
select pg_temp.venda(pg_temp.cid(1), pg_temp.pid(1, 6), 6, 40);
select pg_temp.pedido(pg_temp.cid(2), pg_temp.pid(1, 6), 8, 5);
-- fora da vitrine, mesmo com muitos pedidos
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 7), 10, 5);
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 8), 10, 5);
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 9), 10, 5);
-- serviço e linha de produto apagado (product_id nulo) não contam nem quebram
select pg_temp.venda(pg_temp.cid(1), null, 30, 5, 'completed', 'service');
select pg_temp.pedido(pg_temp.cid(1), null, 10, 5);

-- ---------------------------------------------------------------- regra completa (loja A)
select pg_temp.chk('S0: os 3 do topo; Delta ganha o empate de 5 com Gama pela ordem alfabética', $q$select pg_temp.top('loja-mp')$q$, 'OK=MP Alfa,MP Beta,MP Delta');
select pg_temp.chk('Zeta (nada que conte) e Epsilon (4 pedidos) sem selo', $q$select (select (p ->> 'best_seller') from jsonb_array_elements(public.public_catalog_info('loja-mp') -> 'products') p where p ->> 'name' = 'MP Zeta') || (select (p ->> 'best_seller') from jsonb_array_elements(public.public_catalog_info('loja-mp') -> 'products') p where p ->> 'name' = 'MP Epsilon')$q$, 'OK=falsefalse');
select pg_temp.chk('todo produto traz best_seller verdadeiro ou falso (nunca nulo)', $q$select (count(*) = 6 and bool_and(jsonb_typeof(p -> 'best_seller') = 'boolean'))::text from jsonb_array_elements(public.public_catalog_info('loja-mp') -> 'products') p$q$, 'OK=true');
select pg_temp.chk('inativo, oculto e adicional não aparecem na lista de produtos', $q$select count(*)::text from jsonb_array_elements(public.public_catalog_info('loja-mp') -> 'products') p where p ->> 'name' in ('MP Inativo', 'MP Oculto', 'MP Adicional')$q$, 'OK=0');

-- um pedido com 4 linhas do mesmo produto e quantidade 99 vale UM pedido: Epsilon vai a 5 e perde o empate para Delta
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 5), 1, 5, 'concluido', 4, 99);
select pg_temp.chk('quatro linhas e quantidade 99 num só pedido contam 1 (Epsilon = 5, não passa Beta)', $q$select pg_temp.top('loja-mp')$q$, 'OK=MP Alfa,MP Beta,MP Delta');
-- venda com produto e serviço juntos conta o produto uma vez (Gama 5 + 1 = 6, passa Delta mas não Beta)
select pg_temp.venda(pg_temp.cid(1), pg_temp.pid(1, 3), 1, 5, 'completed', 'product', true);
select pg_temp.chk('venda com produto + serviço conta o produto uma vez (Gama = 6: entra no lugar de Delta)', $q$select pg_temp.top('loja-mp')$q$, 'OK=MP Alfa,MP Beta,MP Gama');
-- três pedidos a mais para Gama (9): passa Beta, mas o conjunto é o mesmo; Beta ainda tem 7 e Delta/Epsilon ficam fora
select pg_temp.pedido(pg_temp.cid(1), pg_temp.pid(1, 3), 3, 5);
select pg_temp.chk('Gama = 9: o topo continua Alfa, Beta e Gama', $q$select pg_temp.top('loja-mp')$q$, 'OK=MP Alfa,MP Beta,MP Gama');
-- produto que sai da vitrine libera a vaga para o seguinte
update public.products set show_in_catalog = false where id = pg_temp.pid(1, 1);
select pg_temp.chk('Alfa escondido da loja: a vaga vai para o 4º (Delta ganha de Epsilon pelo nome)', $q$select pg_temp.top('loja-mp')$q$, 'OK=MP Beta,MP Delta,MP Gama');
update public.products set status = 'inactive' where id = pg_temp.pid(1, 2);
select pg_temp.chk('Beta inativo também sai: entram Delta e Epsilon (empatados em 5)', $q$select pg_temp.top('loja-mp')$q$, 'OK=MP Delta,MP Epsilon,MP Gama');
update public.products set show_in_catalog = true where id = pg_temp.pid(1, 1);
update public.products set status = 'active' where id = pg_temp.pid(1, 2);
select pg_temp.chk('tudo de volta: o topo volta a Alfa, Beta e Gama', $q$select pg_temp.top('loja-mp')$q$, 'OK=MP Alfa,MP Beta,MP Gama');
-- o selo convive com a promoção
update public.products set promo_price = 20 where id = pg_temp.pid(1, 1);
select pg_temp.chk('produto em promoção ainda recebe o selo e mantém o "de/por"', $q$select (p ->> 'best_seller') || '|' || (p ->> 'price') || '|' || (p ->> 'list_price') from jsonb_array_elements(public.public_catalog_info('loja-mp') -> 'products') p where p ->> 'name' = 'MP Alfa'$q$, 'OK=true|20.00|30.00');
update public.products set promo_price = null where id = pg_temp.pid(1, 1);

-- ---------------------------------------------------------------- o resto da resposta não mudou
select pg_temp.chk('chaves de cada produto: as de antes + best_seller', $q$select string_agg(k, ',' order by k) from (select distinct jsonb_object_keys(p) k from jsonb_array_elements(public.public_catalog_info('loja-mp') -> 'products') p) x$q$, 'OK=accepts_addons,best_seller,category,description,id,list_price,name,photo,price,promo_ends_ms,unit');
select pg_temp.chk('chaves da loja: as mesmas de antes', $q$select string_agg(k, ',' order by k) from jsonb_object_keys(public.public_catalog_info('loja-mp')) k$q$, 'OK=accept_when_closed,addons,address,background,company,delivery,eta,hours,hours_state,min_order,payments,products,reviews,style,today,whatsapp');
select pg_temp.chk('o adicional não ganha selo (só id, nome e preço)', $q$select string_agg(k, ',' order by k) from (select distinct jsonb_object_keys(a) k from jsonb_array_elements(public.public_catalog_info('loja-mp') -> 'addons') a) x$q$, 'OK=id,name,price');

-- ---------------------------------------------------------------- loja B: cada loja conta só os próprios pedidos
select pg_temp.chk('B sem pedido nenhum: nenhum selo', $q$select pg_temp.top('loja-mpb')$q$, 'OK=');
select pg_temp.pedido(pg_temp.cid(2), pg_temp.pid(2, 1), 6, 3);
select pg_temp.chk('B: só o produto de B com 6 pedidos ganha', $q$select pg_temp.top('loja-mpb')$q$, 'OK=MP Alheio1');
select pg_temp.chk('os pedidos de B não mexeram na loja A', $q$select pg_temp.top('loja-mp')$q$, 'OK=MP Alfa,MP Beta,MP Gama');

-- ---------------------------------------------------------------- loja C: limiar de 5 e janela de 30 dias
-- C1: 4 pedidos recentes + 6 de 31 dias; C2: 5 pedidos de 29 dias; C3: 5 de 31 dias + 1 pedido de quantidade 99; C4: 1 pedido com 5 linhas
select pg_temp.pedido(pg_temp.cid(3), pg_temp.pid(3, 1), 4, 2);
select pg_temp.pedido(pg_temp.cid(3), pg_temp.pid(3, 1), 6, 31);
select pg_temp.pedido(pg_temp.cid(3), pg_temp.pid(3, 2), 5, 29);
select pg_temp.pedido(pg_temp.cid(3), pg_temp.pid(3, 3), 5, 31);
select pg_temp.pedido(pg_temp.cid(3), pg_temp.pid(3, 3), 1, 2, 'concluido', 1, 99);
select pg_temp.pedido(pg_temp.cid(3), pg_temp.pid(3, 4), 1, 2, 'concluido', 5, 1);
select pg_temp.chk('só C2 passa do limite: um selo só (menos de 3 qualificados)', $q$select pg_temp.top('loja-mpc')$q$, 'OK=MP C2');
select pg_temp.pedido(pg_temp.cid(3), pg_temp.pid(3, 1), 1, 2);
select pg_temp.chk('C1 chega a 5 pedidos recentes: dois selos', $q$select pg_temp.top('loja-mpc')$q$, 'OK=MP C1,MP C2');
-- bordas exatas da janela, 1 minuto para cada lado (pedido e venda)
select pg_temp.pedido(pg_temp.cid(3), pg_temp.pid(3, 5), 2, 29.99931);
select pg_temp.pedido(pg_temp.cid(3), pg_temp.pid(3, 5), 1, 30.00069);
select pg_temp.venda(pg_temp.cid(3), pg_temp.pid(3, 5), 2, 29.99931);
select pg_temp.venda(pg_temp.cid(3), pg_temp.pid(3, 5), 1, 30.00069);
select pg_temp.chk('1 minuto antes do fim dos 30 dias conta, 1 minuto depois não (4 no total: sem selo)', $q$select pg_temp.top('loja-mpc')$q$, 'OK=MP C1,MP C2');
select pg_temp.pedido(pg_temp.cid(3), pg_temp.pid(3, 5), 1, 29.99931);
select pg_temp.chk('mais um pedido dentro da janela: C5 chega a 5 e ganha o selo', $q$select pg_temp.top('loja-mpc')$q$, 'OK=MP C1,MP C2,MP C5');

-- ---------------------------------------------------------------- loja E: só com mais de 3 produtos na vitrine
select pg_temp.pedido(pg_temp.cid(5), pg_temp.pid(5, 1), 10, 2);
select pg_temp.pedido(pg_temp.cid(5), pg_temp.pid(5, 2), 10, 2);
select pg_temp.pedido(pg_temp.cid(5), pg_temp.pid(5, 3), 10, 2);
select pg_temp.pedido(pg_temp.cid(5), pg_temp.pid(5, 4), 10, 2);
select pg_temp.pedido(pg_temp.cid(5), pg_temp.pid(5, 5), 10, 2);
select pg_temp.pedido(pg_temp.cid(5), pg_temp.pid(5, 6), 10, 2);
select pg_temp.chk('3 produtos na vitrine (inativo, oculto e adicional não contam): nenhum selo', $q$select pg_temp.top('loja-mpe')$q$, 'OK=');
insert into public.products (id, company_id, name, sale_price, status, tracks_stock, is_addon, accepts_addons, show_in_catalog)
  values (pg_temp.pid(5, 7), pg_temp.cid(5), 'MP E7', 30, 'active', false, false, false, true);
select pg_temp.chk('um 4º produto na vitrine (sem pedidos): os 3 mais pedidos ganham', $q$select pg_temp.top('loja-mpe')$q$, 'OK=MP E1,MP E2,MP E3');
update public.products set status = 'inactive' where id = pg_temp.pid(5, 7);
select pg_temp.chk('o 4º produto sai da vitrine: o selo some de novo', $q$select pg_temp.top('loja-mpe')$q$, 'OK=');

-- ---------------------------------------------------------------- privilégios e funções
select pg_temp.chk('visitante e logado não executam a vitrine; o serviço sim', $q$select has_function_privilege('anon', 'public.public_catalog_info(text)', 'execute')::text || has_function_privilege('authenticated', 'public.public_catalog_info(text)', 'execute')::text || has_function_privilege('service_role', 'public.public_catalog_info(text)', 'execute')::text$q$, 'OK=falsefalsetrue');
select pg_temp.chk('só existe uma versão de cada função', $q$select (select count(*) from pg_proc where proname = 'public_catalog_info')::text || (select count(*) from pg_proc where proname = 'public_catalog_order')::text || (select count(*) from pg_proc where proname = 'catalog_effective_price')::text$q$, 'OK=111');
select pg_temp.chk('a vitrine segue SECURITY DEFINER, sem caminho de busca aberto', $q$select (prosecdef and proconfig = array['search_path=""'])::text from pg_proc where proname = 'public_catalog_info'$q$, 'OK=true');
select pg_temp.chk('loja desligada ou inexistente continua devolvendo nulo', $q$select (public.public_catalog_info('nao-existe-mp') is null)::text$q$, 'OK=true');

do $$
declare total int; falhas int; lista text;
begin
  select count(*), count(*) filter (where not ok), coalesce(string_agg(case when not ok then n || ' ' || label || ' => ' || got end, E'\n' order by n), '') into total, falhas, lista from r;
  raise exception E'RESULT: % casos, % falhas\n%', total, falhas, lista;
end $$;
rollback;
