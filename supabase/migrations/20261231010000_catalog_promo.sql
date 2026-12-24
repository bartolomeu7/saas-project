-- Catálogo público, fase 4A: preço promocional agendado. O produto ganha preço promocional e dia/hora de início e de fim (Brasília).
-- A vitrine mostra o preço de agora (e o "de" riscado enquanto a promoção vale); o pedido cobra o preço de agora, calculado pelo banco.
-- Tela velha: a página manda o preço que o cliente viu; se o de agora for MAIOR (a promoção acabou ou o preço mudou), o pedido não fecha
-- (código price_changed) e a página atualiza o carrinho. Só owner/admin mexem na promoção (trava própria, como a do preço de venda).
-- Rollback: supabase/rollback/20261231010000_catalog_promo.down.sql (APAGA os preços promocionais cadastrados; pedidos já feitos não mudam).
begin;

alter table public.products
  add column promo_price numeric(12,2),
  add column promo_starts_at timestamptz,
  add column promo_ends_at timestamptz,
  add constraint products_promo_price_valid check (promo_price is null or (promo_price > 0 and promo_price < sale_price)),
  -- início/fim só existem com preço promocional; o fim vem depois do início
  add constraint products_promo_window_valid check (
    (promo_price is not null or (promo_starts_at is null and promo_ends_at is null))
    and (promo_starts_at is null or promo_ends_at is null or promo_ends_at > promo_starts_at));

-- o app grava a promoção pela API como usuário logado, e em products o UPDATE é liberado coluna a coluna
grant update (promo_price, promo_starts_at, promo_ends_at) on public.products to authenticated;

-- O preço de venda de agora. A promoção vale de promo_starts_at (inclusive) até promo_ends_at (exclusive); sem início vale desde já, sem fim até tirarem.
create or replace function public.catalog_effective_price(p_sale numeric, p_promo numeric, p_from timestamptz, p_until timestamptz, p_now timestamptz)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select round(case when p_promo is not null and p_promo > 0 and p_promo < p_sale
                     and (p_from is null or p_now >= p_from) and (p_until is null or p_now < p_until)
                    then p_promo else p_sale end, 2)
$$;
revoke all on function public.catalog_effective_price(numeric, numeric, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.catalog_effective_price(numeric, numeric, timestamptz, timestamptz, timestamptz) to service_role;

-- trava própria da promoção (a guard_price_cost_change também serve aos serviços): funcionário não altera preço promocional nem a janela da promoção
create or replace function public.guard_product_promo_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_role public.company_role;
begin
  if v_user_id is null then return new; end if;
  -- produto novo sem promoção não precisa de conferência (as datas só existem com preço promocional); alteração sem mexer na promoção também não
  if tg_op = 'INSERT' then
    if new.promo_price is null then return new; end if;
  elsif new.promo_price is not distinct from old.promo_price
     and new.promo_starts_at is not distinct from old.promo_starts_at
     and new.promo_ends_at is not distinct from old.promo_ends_at then
    return new;
  end if;
  select cm.role into v_role from public.company_members cm where cm.user_id = v_user_id and cm.company_id = new.company_id;
  if v_role = 'employee' then
    raise exception 'Apenas owner/admin podem alterar a promoção do produto.';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_product_promo_change() from public, anon, authenticated;

create trigger products_guard_promo before insert or update of promo_price, promo_starts_at, promo_ends_at on public.products
  for each row execute function public.guard_product_promo_change();

CREATE OR REPLACE FUNCTION public.public_catalog_info(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_set public.catalog_settings;
  v_company public.companies;
begin
  v_set := public.catalog_open_settings(p_slug);
  if v_set.company_id is null then return null; end if;
  select * into v_company from public.companies c where c.id = v_set.company_id;

  return jsonb_build_object(
    'company', jsonb_build_object('name', v_company.name, 'city', v_company.city, 'niche', v_company.niche, 'business_type', v_company.business_type,
      'logo', (select extract(epoch from l.updated_at)::bigint from public.company_logos l where l.company_id = v_set.company_id)),
    'background', v_set.background_color,
    'style', v_set.style,
    'hours', v_set.hours,
    'hours_state', public.catalog_hours_state(v_set.hours, now() at time zone 'America/Sao_Paulo'),
    'accept_when_closed', v_set.accept_when_closed,
    'min_order', v_set.min_order,
    'payments', to_jsonb(v_set.payment_methods),
    'eta', case when v_set.eta_min is null then null else jsonb_build_object('min', v_set.eta_min, 'max', v_set.eta_max) end,
    -- endereço da empresa só aparece se a loja escolheu mostrar e o cadastro tem rua
    'address', case when v_set.show_address and btrim(coalesce(v_company.address, '')) <> ''
                    then jsonb_build_object('street', v_company.address, 'number', v_company.address_number, 'complement', v_company.complement,
                                            'neighborhood', v_company.neighborhood, 'city', v_company.city, 'state', v_company.state) end,
    'today', extract(dow from now() at time zone 'America/Sao_Paulo')::integer,
    'whatsapp', v_set.whatsapp,
    'delivery', jsonb_build_object('type', v_set.delivery_fee_type, 'value', v_set.delivery_fee_value,
      'neighborhoods', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'name', n.neighborhood, 'fee', n.fee) order by lower(n.neighborhood)), '[]'::jsonb)
                          from public.catalog_delivery_neighborhoods n where n.company_id = v_set.company_id)),
    'products', (select coalesce(jsonb_agg(x.item order by x.name), '[]'::jsonb) from (
      select p.name, jsonb_build_object('id', p.id, 'name', p.name, 'description', p.description, 'unit', p.unit, 'price', e.eff, 'accepts_addons', p.accepts_addons,
               -- promoção valendo agora: o preço normal ("de") e o instante em que ela acaba (milissegundos, para a página trocar o preço sozinha); sem promoção, nulos
               'list_price', case when e.eff < round(p.sale_price, 2) then round(p.sale_price, 2) end,
               'promo_ends_ms', case when e.eff < round(p.sale_price, 2) and p.promo_ends_at is not null then (extract(epoch from p.promo_ends_at) * 1000)::bigint end,
               'category', (select c.name from public.product_categories c where c.id = p.category_id),
               'photo', (select extract(epoch from f.updated_at)::bigint from public.product_photos f where f.product_id = p.id)) as item
        from public.products p
        cross join lateral (select public.catalog_effective_price(p.sale_price, p.promo_price, p.promo_starts_at, p.promo_ends_at, now()) as eff) e
       where p.company_id = v_set.company_id and p.status = 'active' and p.show_in_catalog and p.sale_price > 0 and not p.is_addon
       order by p.name
       limit 500) x),
    -- adicionais à parte da vitrine: só nome e preço de venda (nunca o custo)
    'addons', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'name', y.name, 'price', y.price) order by y.name, y.id), '[]'::jsonb) from (
      select a.id, a.name, round(a.sale_price, 2) as price
        from public.products a
       where a.company_id = v_set.company_id and a.status = 'active' and a.is_addon and a.show_in_catalog and a.sale_price > 0
       order by a.name, a.id
       limit 60) y),
    -- avaliações APROVADAS (pendente e oculta nunca saem): média, quantas de cada nota (de 1 a 5 estrelas) e as 20 mais recentes, só com
    -- nome curto, nota, comentário, resposta e dia (Brasília). Nunca o pedido, o telefone, o código do link nem a marca da conexão. null = nenhuma aprovada.
    'reviews', (select case when s.n = 0 then null else jsonb_build_object(
        'avg', round(s.total::numeric / s.n, 1),
        'count', s.n,
        'distribution', jsonb_build_array(s.c1, s.c2, s.c3, s.c4, s.c5),
        'list', (select coalesce(jsonb_agg(jsonb_build_object('name', r.author, 'stars', r.stars, 'comment', r.comment, 'reply', r.reply,
                          'date', (r.created_at at time zone 'America/Sao_Paulo')::date) order by r.created_at desc, r.id), '[]'::jsonb)
                   from (select x.* from public.catalog_reviews x where x.company_id = v_set.company_id and x.status = 'approved'
                          order by x.created_at desc, x.id limit 20) r)) end
      from (select count(*)::integer as n, coalesce(sum(q.stars), 0)::integer as total,
                   (count(*) filter (where q.stars = 1))::integer as c1, (count(*) filter (where q.stars = 2))::integer as c2,
                   (count(*) filter (where q.stars = 3))::integer as c3, (count(*) filter (where q.stars = 4))::integer as c4,
                   (count(*) filter (where q.stars = 5))::integer as c5
              from public.catalog_reviews q where q.company_id = v_set.company_id and q.status = 'approved') s)
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.public_catalog_order(p_slug text, p_items jsonb, p_name text, p_phone text, p_address jsonb, p_neighborhood_id uuid, p_payment text, p_consent boolean, p_ip_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_set public.catalog_settings;
  v_company public.companies;
  v_name text := btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]+', ' ', 'g'), '\s+', ' ', 'g'));
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_street text;
  v_number_addr text;
  v_district text;
  v_complement text;
  v_reference text;
  v_lines jsonb;
  v_count integer;
  v_found integer;
  v_subtotal numeric(12,2);
  v_ended jsonb;
  v_changed jsonb;
  v_fee numeric(12,2) := 0;
  v_order public.catalog_orders;
begin
  v_set := public.catalog_open_settings(p_slug);
  if v_set.company_id is null then return jsonb_build_object('ok', false, 'code', 'closed'); end if;
  -- fora do horário (Brasília) só entra pedido se a loja escolheu receber mesmo fechada
  if v_set.hours is not null and not v_set.accept_when_closed
     and not coalesce((public.catalog_hours_state(v_set.hours, now() at time zone 'America/Sao_Paulo') ->> 'open')::boolean, false) then
    return jsonb_build_object('ok', false, 'code', 'outside_hours');
  end if;

  if length(v_digits) in (10, 11) then v_digits := '55' || v_digits; end if;
  if v_digits !~ '^55[1-9][0-9][0-9]{8,9}$' or (length(v_digits) = 13 and substr(v_digits, 5, 1) <> '9')
     or char_length(v_name) not between 2 and 80
     or p_payment is null or p_payment not in ('pix', 'dinheiro', 'cartao_entrega')
     or (p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{64}$')
     or p_address is null or jsonb_typeof(p_address) <> 'object' then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;
  if not (p_payment = any (v_set.payment_methods)) then return jsonb_build_object('ok', false, 'code', 'payment'); end if;

  v_street := btrim(regexp_replace(coalesce(p_address ->> 'street', ''), '[[:cntrl:]\s]+', ' ', 'g'));
  v_number_addr := btrim(regexp_replace(coalesce(p_address ->> 'number', ''), '[[:cntrl:]\s]+', ' ', 'g'));
  v_district := btrim(regexp_replace(coalesce(p_address ->> 'neighborhood', ''), '[[:cntrl:]\s]+', ' ', 'g'));
  v_complement := btrim(regexp_replace(coalesce(p_address ->> 'complement', ''), '[[:cntrl:]\s]+', ' ', 'g'));
  v_reference := btrim(regexp_replace(coalesce(p_address ->> 'reference', ''), '[[:cntrl:]\s]+', ' ', 'g'));

  -- com taxa por bairro, o bairro (e a taxa) vêm do cadastro, nunca do que foi digitado
  if v_set.delivery_fee_type = 'by_neighborhood' then
    select n.neighborhood, n.fee into v_district, v_fee
      from public.catalog_delivery_neighborhoods n where n.id = p_neighborhood_id and n.company_id = v_set.company_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'neighborhood'); end if;
  elsif v_set.delivery_fee_type = 'fixed' then
    v_fee := v_set.delivery_fee_value;
  end if;

  if char_length(v_street) not between 2 and 120 or char_length(v_number_addr) not between 1 and 20
     or char_length(v_district) not between 2 and 80 or char_length(v_complement) > 80 or char_length(v_reference) > 120 then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;
  if p_consent is not true then return jsonb_build_object('ok', false, 'code', 'consent'); end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('ok', false, 'code', 'empty');
  end if;
  if jsonb_array_length(p_items) > 50
     or exists (select 1 from jsonb_array_elements(p_items) e
                 where jsonb_typeof(e) <> 'object'
                    or coalesce(e ->> 'product_id', '') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
                    or coalesce(e ->> 'quantity', '') !~ '^[1-9][0-9]?$'
                    -- preço que o cliente viu (opcional: página antiga não manda): até 2 casas decimais
                    or (e ? 'price' and coalesce(e ->> 'price', '') !~ '^[0-9]{1,7}(\.[0-9]{1,2})?$')
                    or char_length(btrim(regexp_replace(regexp_replace(coalesce(e ->> 'note', ''), '[[:cntrl:]]+', ' ', 'g'), '\s+', ' ', 'g'))) > 120
                    -- adicionais: lista opcional de até 8 códigos
                    or (e -> 'addons' is not null and (jsonb_typeof(e -> 'addons') <> 'array' or jsonb_array_length(e -> 'addons') > 8
                        or exists (select 1 from jsonb_array_elements(e -> 'addons') a
                                    where jsonb_typeof(a) <> 'string' or (a #>> '{}') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$')))) then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;

  -- um pedido por vez por empresa: os limites e o número conferidos a seguir valem até o fim desta transação
  perform pg_advisory_xact_lock(hashtextextended('catalog:' || v_set.company_id::text, 0));

  if p_ip_hash is not null then
    if (select count(*) from public.catalog_orders o where o.ip_hash = p_ip_hash and o.created_at > now() - interval '10 minutes') >= 5
       or (select count(*) from public.catalog_orders o where o.ip_hash = p_ip_hash and o.created_at > now() - interval '1 day') >= 30 then
      return jsonb_build_object('ok', false, 'code', 'rate_limit');
    end if;
  elsif (select count(*) from public.catalog_orders o where o.company_id = v_set.company_id and o.ip_hash is null and o.created_at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('ok', false, 'code', 'rate_limit');
  end if;
  if (select count(*) from public.catalog_orders o where o.company_id = v_set.company_id and o.customer_phone = v_digits and o.created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.catalog_orders o where o.company_id = v_set.company_id and o.created_at > now() - interval '1 day') >= 300 then
    return jsonb_build_object('ok', false, 'code', 'rate_limit');
  end if;

  -- linhas repetidas do mesmo produto, da mesma observação e dos mesmos adicionais viram uma; nome e preço vêm do cadastro
  with bruto as (
    select (e ->> 'product_id')::uuid as product_id,
           nullif(btrim(regexp_replace(regexp_replace(coalesce(e ->> 'note', ''), '[[:cntrl:]]+', ' ', 'g'), '\s+', ' ', 'g')), '') as note,
           -- sem repetição e em ordem fixa: "granola + leite" e "leite + granola" são o mesmo item
           (select coalesce(array_agg(distinct (a #>> '{}')::uuid order by (a #>> '{}')::uuid), '{}'::uuid[])
              from jsonb_array_elements(coalesce(e -> 'addons', '[]'::jsonb)) a) as addon_ids,
           (e ->> 'quantity')::integer as quantity,
           round((e ->> 'price')::numeric, 2) as expected
      from jsonb_array_elements(p_items) e
  ), pedido as (
    select product_id, note, addon_ids, sum(quantity)::integer as quantity, min(expected) as expected,
           -- o teto de 99 vale para o produto inteiro, somando as linhas de observações e adicionais diferentes
           sum(sum(quantity)) over (partition by product_id) as product_total
      from bruto group by 1, 2, 3
  )
  select count(*), count(p.id) filter (where ad.n = cardinality(d.addon_ids)),
         coalesce(jsonb_agg(jsonb_build_object('product_id', p.id, 'name', p.name || coalesce(' + ' || ad.names, ''), 'unit', p.unit, 'quantity', d.quantity,
                                               'unit_price', pr.eff + ad.total, 'note', d.note) order by p.name, ad.names nulls first, d.note), '[]'::jsonb),
         coalesce(sum((pr.eff + ad.total) * d.quantity), 0),
         -- o preço de agora ficou acima do que o cliente viu: a promoção acabou (produto com promoção cadastrada) ou o preço mudou
         coalesce(jsonb_agg(distinct p.name) filter (where d.expected < pr.eff + ad.total and p.promo_price is not null), '[]'::jsonb),
         coalesce(jsonb_agg(distinct p.name) filter (where d.expected < pr.eff + ad.total and p.promo_price is null), '[]'::jsonb)
    into v_count, v_found, v_lines, v_subtotal, v_ended, v_changed
    from pedido d
    left join public.products p on p.id = d.product_id and p.company_id = v_set.company_id
      and p.status = 'active' and p.show_in_catalog and p.sale_price > 0 and not p.is_addon and d.product_total <= 99
      and (cardinality(d.addon_ids) = 0 or p.accepts_addons)
    -- preço de venda de agora: o promocional só enquanto a promoção vale (horário de início e fim conferido pelo banco)
    left join lateral (select public.catalog_effective_price(p.sale_price, p.promo_price, p.promo_starts_at, p.promo_ends_at, now()) as eff) pr on true
    -- adicional vale só se for da empresa, ativo, marcado como adicional e à mostra no catálogo; o preço vem do cadastro
    left join lateral (
      select count(*) as n, coalesce(sum(round(a.sale_price, 2)), 0) as total, string_agg(a.name, ' + ' order by a.name, a.id) as names
        from public.products a
       where a.id = any(d.addon_ids) and a.company_id = v_set.company_id and a.status = 'active' and a.is_addon and a.show_in_catalog and a.sale_price > 0
    ) ad on true;
  if v_found <> v_count then return jsonb_build_object('ok', false, 'code', 'product_unavailable'); end if;
  -- tela velha: o cliente viu um preço menor que o de agora. Não fecha o pedido; a página atualiza o carrinho e ele decide de novo
  if jsonb_array_length(v_ended) + jsonb_array_length(v_changed) > 0 then
    return jsonb_build_object('ok', false, 'code', 'price_changed', 'promo_ended', v_ended, 'changed', v_changed);
  end if;
  if v_subtotal < v_set.min_order then return jsonb_build_object('ok', false, 'code', 'min_order', 'min', v_set.min_order); end if;

  insert into public.catalog_orders (company_id, number, customer_name, customer_phone, customer_address, subtotal, delivery_fee, total, payment_method, ip_hash, consent_at)
  values (v_set.company_id,
          (select coalesce(max(o.number), 0) + 1 from public.catalog_orders o where o.company_id = v_set.company_id),
          v_name, v_digits,
          jsonb_build_object('street', v_street, 'number', v_number_addr, 'neighborhood', v_district, 'complement', v_complement, 'reference', v_reference),
          v_subtotal, v_fee, v_subtotal + v_fee, p_payment, p_ip_hash, now())
  returning * into v_order;

  insert into public.catalog_order_items (order_id, company_id, product_id, name, unit, quantity, unit_price, note)
  select v_order.id, v_set.company_id, (l ->> 'product_id')::uuid, l ->> 'name', l ->> 'unit', (l ->> 'quantity')::integer, (l ->> 'unit_price')::numeric, l ->> 'note'
    from jsonb_array_elements(v_lines) l;

  select * into v_company from public.companies c where c.id = v_set.company_id;
  return jsonb_build_object('ok', true, 'number', v_order.number, 'company', v_company.name, 'whatsapp', v_set.whatsapp,
    'name', v_name, 'phone', v_digits, 'address', v_order.customer_address, 'items', v_lines,
    'delivery_type', v_set.delivery_fee_type, 'delivery_fee', v_fee, 'total', v_order.total, 'payment_method', p_payment);
end
$function$;

commit;
