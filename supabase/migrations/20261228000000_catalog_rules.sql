-- Catálogo público, fase 2A: regras do pedido que o banco confere. Horário de funcionamento (hora de Brasília), receber pedido
-- mesmo fechada, pedido mínimo e formas de pagamento aceitas. Tudo opcional: loja sem horário, sem mínimo e com as 3 formas
-- continua exatamente como era. O "salvar" ganha o 9º parâmetro p_store (null = não mexe nessas regras).
-- Rollback: supabase/rollback/20261228000000_catalog_rules.down.sql
begin;

alter table public.catalog_settings
  add column hours jsonb check (hours is null or (jsonb_typeof(hours) = 'array' and jsonb_array_length(hours) = 7)),
  add column accept_when_closed boolean not null default false,
  add column min_order numeric(12,2) not null default 0 check (min_order between 0 and 10000),
  add column payment_methods text[] not null default array['pix', 'dinheiro', 'cartao_entrega']
    check (cardinality(payment_methods) between 1 and 3 and payment_methods <@ array['pix', 'dinheiro', 'cartao_entrega']);

-- Estado do horário no instante p_now (hora de Brasília, sem fuso). hours = 7 posições, domingo → sábado; cada uma é null (fechado) ou {"open":"HH:MM","close":"HH:MM"}.
-- Fechamento menor ou igual à abertura = vira a meia-noite. Sem horário (null) devolve configured=false.
create or replace function public.catalog_hours_state(p_hours jsonb, p_now timestamp)
returns jsonb
language plpgsql
immutable
set search_path to ''
as $function$
declare
  v_day integer := extract(dow from p_now)::integer;
  v_time time := p_now::time;
  v_today jsonb;
  v_prev jsonb;
  v_next jsonb;
  k integer;
begin
  if p_hours is null or jsonb_typeof(p_hours) <> 'array' then return jsonb_build_object('configured', false); end if;
  v_today := p_hours -> v_day;
  v_prev := p_hours -> ((v_day + 6) % 7);
  -- turno de ontem que passou da meia-noite e ainda não acabou
  if jsonb_typeof(v_prev) = 'object' and (v_prev ->> 'close')::time <= (v_prev ->> 'open')::time and v_time < (v_prev ->> 'close')::time then
    return jsonb_build_object('configured', true, 'open', true, 'closes', v_prev ->> 'close');
  end if;
  if jsonb_typeof(v_today) = 'object' and v_time >= (v_today ->> 'open')::time
     and ((v_today ->> 'close')::time <= (v_today ->> 'open')::time or v_time < (v_today ->> 'close')::time) then
    return jsonb_build_object('configured', true, 'open', true, 'closes', v_today ->> 'close');
  end if;
  -- fechada: próxima abertura (hoje mais tarde, nos dias seguintes, ou no mesmo dia da semana que vem)
  for k in 0..7 loop
    v_next := p_hours -> ((v_day + k) % 7);
    if jsonb_typeof(v_next) = 'object' and (k > 0 or v_time < (v_next ->> 'open')::time) then
      return jsonb_build_object('configured', true, 'open', false, 'opens', v_next ->> 'open', 'days', k, 'weekday', (v_day + k) % 7);
    end if;
  end loop;
  return jsonb_build_object('configured', true, 'open', false);
end
$function$;

revoke all on function public.catalog_hours_state(jsonb, timestamp) from public, anon, authenticated;
grant execute on function public.catalog_hours_state(jsonb, timestamp) to service_role;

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
    'whatsapp', v_set.whatsapp,
    'delivery', jsonb_build_object('type', v_set.delivery_fee_type, 'value', v_set.delivery_fee_value,
      'neighborhoods', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'name', n.neighborhood, 'fee', n.fee) order by lower(n.neighborhood)), '[]'::jsonb)
                          from public.catalog_delivery_neighborhoods n where n.company_id = v_set.company_id)),
    'products', (select coalesce(jsonb_agg(x.item order by x.name), '[]'::jsonb) from (
      select p.name, jsonb_build_object('id', p.id, 'name', p.name, 'description', p.description, 'unit', p.unit, 'price', round(p.sale_price, 2), 'accepts_addons', p.accepts_addons,
               'category', (select c.name from public.product_categories c where c.id = p.category_id),
               'photo', (select extract(epoch from f.updated_at)::bigint from public.product_photos f where f.product_id = p.id)) as item
        from public.products p
       where p.company_id = v_set.company_id and p.status = 'active' and p.show_in_catalog and p.sale_price > 0 and not p.is_addon
       order by p.name
       limit 500) x),
    -- adicionais à parte da vitrine: só nome e preço de venda (nunca o custo)
    'addons', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'name', y.name, 'price', y.price) order by y.name, y.id), '[]'::jsonb) from (
      select a.id, a.name, round(a.sale_price, 2) as price
        from public.products a
       where a.company_id = v_set.company_id and a.status = 'active' and a.is_addon and a.show_in_catalog and a.sale_price > 0
       order by a.name, a.id
       limit 60) y)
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
           (e ->> 'quantity')::integer as quantity
      from jsonb_array_elements(p_items) e
  ), pedido as (
    select product_id, note, addon_ids, sum(quantity)::integer as quantity,
           -- o teto de 99 vale para o produto inteiro, somando as linhas de observações e adicionais diferentes
           sum(sum(quantity)) over (partition by product_id) as product_total
      from bruto group by 1, 2, 3
  )
  select count(*), count(p.id) filter (where ad.n = cardinality(d.addon_ids)),
         coalesce(jsonb_agg(jsonb_build_object('product_id', p.id, 'name', p.name || coalesce(' + ' || ad.names, ''), 'unit', p.unit, 'quantity', d.quantity,
                                               'unit_price', round(p.sale_price, 2) + ad.total, 'note', d.note) order by p.name, ad.names nulls first, d.note), '[]'::jsonb),
         coalesce(sum((round(p.sale_price, 2) + ad.total) * d.quantity), 0)
    into v_count, v_found, v_lines, v_subtotal
    from pedido d
    left join public.products p on p.id = d.product_id and p.company_id = v_set.company_id
      and p.status = 'active' and p.show_in_catalog and p.sale_price > 0 and not p.is_addon and d.product_total <= 99
      and (cardinality(d.addon_ids) = 0 or p.accepts_addons)
    -- adicional vale só se for da empresa, ativo, marcado como adicional e à mostra no catálogo; o preço vem do cadastro
    left join lateral (
      select count(*) as n, coalesce(sum(round(a.sale_price, 2)), 0) as total, string_agg(a.name, ' + ' order by a.name, a.id) as names
        from public.products a
       where a.id = any(d.addon_ids) and a.company_id = v_set.company_id and a.status = 'active' and a.is_addon and a.show_in_catalog and a.sale_price > 0
    ) ad on true;
  if v_found <> v_count then return jsonb_build_object('ok', false, 'code', 'product_unavailable'); end if;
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

-- parâmetro novo com padrão: a chamada antiga (8 parâmetros) continua valendo durante a troca de versão
drop function public.save_catalog_settings(boolean, text, text, text, numeric, jsonb, text, text);
create or replace function public.save_catalog_settings(
  p_enabled boolean,
  p_slug text,
  p_whatsapp text,
  p_delivery_fee_type text,
  p_delivery_fee_value numeric,
  p_neighborhoods jsonb,
  p_background text default null,
  p_style text default null,
  p_store jsonb default null
)
returns public.catalog_settings
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid;
  v_company uuid;
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_digits text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_list jsonb := coalesce(p_neighborhoods, '[]'::jsonb);
  v_row public.catalog_settings;
  v_hours jsonb;
  v_min numeric;
  v_pay text[];
  v_accept boolean;
begin
  select e.user_id, e.company_id into v_user, v_company from public._company_editor() e;

  if char_length(v_slug) not between 3 and 60 or v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Endereço: de 3 a 60 caracteres, só letras minúsculas, números e hífen.';
  end if;
  if v_digits = '' then v_digits := null;
  else
    if length(v_digits) in (10, 11) then v_digits := '55' || v_digits; end if;
    if v_digits !~ '^55[1-9][0-9][0-9]{8,9}$' then raise exception 'WhatsApp inválido: informe o número com DDD.'; end if;
  end if;
  if p_delivery_fee_type is null or p_delivery_fee_type not in ('fixed', 'by_neighborhood', 'disabled') then raise exception 'Escolha o tipo de taxa de entrega.'; end if;
  if p_delivery_fee_value is null or p_delivery_fee_value not between 0 and 10000 then raise exception 'Valor da taxa de entrega inválido.'; end if;
  if jsonb_typeof(v_list) <> 'array' or jsonb_array_length(v_list) > 200
     or exists (select 1 from jsonb_array_elements(v_list) e
                 where char_length(btrim(coalesce(e ->> 'name', ''))) not between 2 and 80
                    or coalesce(e ->> 'fee', '') !~ '^[0-9]{1,5}(\.[0-9]{1,2})?$' or (e ->> 'fee')::numeric > 10000) then
    raise exception 'Confira os bairros: nome de 2 a 80 letras e um valor de taxa.';
  end if;
  if (select count(*) <> count(distinct lower(btrim(e ->> 'name'))) from jsonb_array_elements(v_list) e) then
    raise exception 'Há um bairro repetido na lista.';
  end if;
  if p_enabled is true and p_delivery_fee_type = 'by_neighborhood' and jsonb_array_length(v_list) = 0 then
    raise exception 'Cadastre pelo menos um bairro ou escolha outro tipo de taxa.';
  end if;

  if p_background is not null and p_background !~ '^#[0-9a-f]{6}$' then raise exception 'Cor de fundo inválida.'; end if;
  if p_style is not null and p_style not in ('acai', 'hamburgueria', 'pizzaria', 'lanchonete', 'padaria', 'mercadinho', 'roupas', 'salao', 'lava_rapido', 'automotiva', 'construcao', 'generico') then raise exception 'Estilo da loja inválido.'; end if;

  -- regras da loja: horário, receber fechada, pedido mínimo e formas de pagamento
  if p_store is not null then
    if jsonb_typeof(p_store) <> 'object' then raise exception 'Regras da loja inválidas.'; end if;
    if p_store ? 'hours' then
      v_hours := p_store -> 'hours';
      if jsonb_typeof(v_hours) = 'null' then v_hours := null;
      elsif jsonb_typeof(v_hours) <> 'array' or jsonb_array_length(v_hours) <> 7
         or exists (select 1 from jsonb_array_elements(v_hours) e
                     where jsonb_typeof(e) not in ('null', 'object')
                        or (jsonb_typeof(e) = 'object'
                            and (coalesce(e ->> 'open', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(e ->> 'close', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
                                 or e ->> 'open' = e ->> 'close')))
         or not exists (select 1 from jsonb_array_elements(v_hours) e where jsonb_typeof(e) = 'object') then
        raise exception 'Horário inválido: marque ao menos um dia, com horas de 00:00 a 23:59 e fechamento diferente da abertura.';
      else
        -- guarda só abre/fecha, na ordem domingo → sábado
        select jsonb_agg(case when jsonb_typeof(t.e) = 'object' then jsonb_build_object('open', t.e ->> 'open', 'close', t.e ->> 'close') else 'null'::jsonb end order by t.i)
          into v_hours from jsonb_array_elements(v_hours) with ordinality t(e, i);
      end if;
    end if;
    if p_store ? 'accept_when_closed' then
      if jsonb_typeof(p_store -> 'accept_when_closed') <> 'boolean' then raise exception 'Regras da loja inválidas.'; end if;
      v_accept := (p_store ->> 'accept_when_closed')::boolean;
    end if;
    if p_store ? 'min_order' then
      if coalesce(p_store ->> 'min_order', '') !~ '^[0-9]{1,5}(\.[0-9]{1,2})?$' or (p_store ->> 'min_order')::numeric > 10000 then
        raise exception 'Pedido mínimo inválido: informe um valor de R$ 0,00 a R$ 10.000,00.';
      end if;
      v_min := (p_store ->> 'min_order')::numeric;
    end if;
    if p_store ? 'payment_methods' then
      if jsonb_typeof(p_store -> 'payment_methods') <> 'array'
         or exists (select 1 from jsonb_array_elements(p_store -> 'payment_methods') e where jsonb_typeof(e) <> 'string' or (e #>> '{}') not in ('pix', 'dinheiro', 'cartao_entrega')) then
        raise exception 'Forma de pagamento inválida.';
      end if;
      -- sem repetição e na ordem de sempre (Pix, dinheiro, cartão)
      select coalesce(array_agg(m order by case m when 'pix' then 1 when 'dinheiro' then 2 else 3 end), '{}')
        into v_pay from (select distinct e #>> '{}' as m from jsonb_array_elements(p_store -> 'payment_methods') e) x;
      if cardinality(v_pay) = 0 then raise exception 'Marque pelo menos uma forma de pagamento.'; end if;
    end if;
  end if;

  begin
    insert into public.catalog_settings (company_id, enabled, slug, whatsapp, delivery_fee_type, delivery_fee_value, background_color, style, updated_by)
    values (v_company, coalesce(p_enabled, false), v_slug, v_digits, p_delivery_fee_type, p_delivery_fee_value, p_background, p_style, v_user)
    on conflict (company_id) do update
      set enabled = excluded.enabled, slug = excluded.slug, whatsapp = excluded.whatsapp, delivery_fee_type = excluded.delivery_fee_type,
          delivery_fee_value = excluded.delivery_fee_value, background_color = excluded.background_color, style = excluded.style, updated_at = now(), updated_by = excluded.updated_by
    returning * into v_row;
  exception when unique_violation then
    raise exception 'Este endereço já está em uso. Escolha outro.';
  end;

  if p_store is not null then
    update public.catalog_settings s set
      hours = case when p_store ? 'hours' then v_hours else s.hours end,
      accept_when_closed = case when p_store ? 'accept_when_closed' then v_accept else s.accept_when_closed end,
      min_order = case when p_store ? 'min_order' then v_min else s.min_order end,
      payment_methods = case when p_store ? 'payment_methods' then v_pay else s.payment_methods end
     where s.company_id = v_company
    returning * into v_row;
  end if;

  delete from public.catalog_delivery_neighborhoods n where n.company_id = v_company;
  insert into public.catalog_delivery_neighborhoods (company_id, neighborhood, fee)
  select v_company, btrim(e ->> 'name'), (e ->> 'fee')::numeric from jsonb_array_elements(v_list) e;

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company, v_user, 'company', v_company, 'catalog.settings_saved', jsonb_build_object('enabled', v_row.enabled, 'delivery', v_row.delivery_fee_type, 'open_hours', v_row.hours is not null, 'min_order', v_row.min_order));
  return v_row;
end
$function$;

revoke all on function public.save_catalog_settings(boolean, text, text, text, numeric, jsonb, text, text, jsonb) from public, anon;
grant execute on function public.save_catalog_settings(boolean, text, text, text, numeric, jsonb, text, text, jsonb) to authenticated, service_role;

commit;
