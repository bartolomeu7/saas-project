-- Catálogo público com pedido simples (Fase 2).
--  * O cliente final abre /loja/<endereço>, monta o carrinho e envia o pedido sem login.
--  * Preço, taxa de entrega e total são calculados AQUI, a partir do cadastro: nada de valor vindo do navegador.
--  * O pedido fica em tabela própria (não em "sales"): a venda não tem taxa de entrega e um pedido público não pode
--    mexer em estoque, financeiro ou relatórios sozinho.
--  * Como no agendamento online, o visitante não executa nada no banco: o servidor do app chama as funções "public_catalog_*"
--    com a chave de serviço.
-- Rollback: supabase/rollback/20261214000000_public_catalog.down.sql
begin;

alter table public.products add column show_in_catalog boolean not null default true;

create table public.catalog_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  enabled boolean not null default false,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  -- só dígitos, com 55 na frente
  whatsapp text check (whatsapp is null or whatsapp ~ '^55[0-9]{10,11}$'),
  delivery_fee_type text not null default 'disabled' check (delivery_fee_type in ('fixed', 'by_neighborhood', 'disabled')),
  delivery_fee_value numeric(10,2) not null default 0 check (delivery_fee_value between 0 and 10000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(user_id) on delete set null
);
create index catalog_settings_updated_by_idx on public.catalog_settings (updated_by);

create table public.catalog_delivery_neighborhoods (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  neighborhood text not null check (char_length(neighborhood) between 2 and 80),
  fee numeric(10,2) not null check (fee between 0 and 10000)
);
create unique index catalog_delivery_neighborhoods_unique on public.catalog_delivery_neighborhoods (company_id, lower(neighborhood));

create table public.product_photos (
  product_id uuid primary key references public.products(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  content_type text not null check (content_type in ('image/png', 'image/jpeg', 'image/webp')),
  data_base64 text not null check (char_length(data_base64) between 100 and 720000 and data_base64 ~ '^[A-Za-z0-9+/]+={0,2}$'),
  updated_at timestamptz not null default now()
);
create index product_photos_company_id_idx on public.product_photos (company_id);

create table public.catalog_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  number integer not null check (number > 0),
  source text not null default 'catalog_public' check (source = 'catalog_public'),
  customer_name text not null check (char_length(customer_name) between 2 and 80),
  customer_phone text not null check (customer_phone ~ '^55[0-9]{10,11}$'),
  customer_address jsonb not null check (jsonb_typeof(customer_address) = 'object' and pg_column_size(customer_address) <= 2000),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  delivery_fee numeric(12,2) not null check (delivery_fee >= 0),
  total numeric(12,2) not null,
  payment_method text not null check (payment_method in ('pix', 'dinheiro', 'cartao_entrega')),
  -- HMAC do IP (o IP em si nunca é guardado); null = o servidor não soube identificar a conexão
  ip_hash text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$'),
  consent_at timestamptz not null,
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique (company_id, number),
  check (total = subtotal + delivery_fee)
);
create index catalog_orders_company_created_idx on public.catalog_orders (company_id, created_at desc);
create index catalog_orders_unseen_idx on public.catalog_orders (company_id, created_at desc) where seen_at is null;
create index catalog_orders_ip_hash_idx on public.catalog_orders (ip_hash, created_at);

create table public.catalog_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.catalog_orders(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  unit text not null,
  quantity integer not null check (quantity between 1 and 99),
  unit_price numeric(12,2) not null check (unit_price >= 0)
);
create index catalog_order_items_order_id_idx on public.catalog_order_items (order_id);
create index catalog_order_items_company_id_idx on public.catalog_order_items (company_id);
create index catalog_order_items_product_id_idx on public.catalog_order_items (product_id);

alter table public.catalog_settings enable row level security;
alter table public.catalog_delivery_neighborhoods enable row level security;
alter table public.product_photos enable row level security;
alter table public.catalog_orders enable row level security;
alter table public.catalog_order_items enable row level security;

revoke all on public.catalog_settings, public.catalog_delivery_neighborhoods, public.product_photos, public.catalog_orders, public.catalog_order_items
  from public, anon, authenticated;
grant select on public.catalog_settings, public.catalog_delivery_neighborhoods, public.catalog_orders, public.catalog_order_items to authenticated;
grant update (seen_at) on public.catalog_orders to authenticated;
grant select, insert, update, delete on public.product_photos to authenticated;
grant all on public.catalog_settings, public.catalog_delivery_neighborhoods, public.product_photos, public.catalog_orders, public.catalog_order_items to service_role;

create policy catalog_settings_select_members on public.catalog_settings for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));
create policy catalog_delivery_neighborhoods_select_members on public.catalog_delivery_neighborhoods for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));
create policy catalog_orders_select_members on public.catalog_orders for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));
create policy catalog_orders_update_members on public.catalog_orders for update to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())))
  with check (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));
create policy catalog_order_items_select_members on public.catalog_order_items for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));

create policy product_photos_select_members on public.product_photos for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));
create policy product_photos_delete_members on public.product_photos for delete to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));
-- gravar só para produto da própria empresa
create policy product_photos_insert_members on public.product_photos for insert to authenticated
  with check (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id()))
    and exists (select 1 from public.products p where p.id = product_id and p.company_id = product_photos.company_id));
create policy product_photos_update_members on public.product_photos for update to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())))
  with check (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id()))
    and exists (select 1 from public.products p where p.id = product_id and p.company_id = product_photos.company_id));

-- ---------------------------------------------------------------- funções do servidor do app (visitante)
-- Catálogo ligado e empresa com assinatura valendo (mesma regra do agendamento online); null caso contrário.
create or replace function public.catalog_open_settings(p_slug text)
returns public.catalog_settings
language sql
stable
set search_path to ''
as $function$
  select s.* from public.catalog_settings s
   where s.slug = lower(btrim(coalesce(p_slug, ''))) and s.enabled and public.booking_company_open(s.company_id)
$function$;

create or replace function public.public_catalog_info(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_set public.catalog_settings;
  v_company public.companies;
begin
  v_set := public.catalog_open_settings(p_slug);
  if v_set.company_id is null then return null; end if;
  select * into v_company from public.companies c where c.id = v_set.company_id;

  return jsonb_build_object(
    'company', jsonb_build_object('name', v_company.name, 'city', v_company.city),
    'whatsapp', v_set.whatsapp,
    'delivery', jsonb_build_object('type', v_set.delivery_fee_type, 'value', v_set.delivery_fee_value,
      'neighborhoods', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'name', n.neighborhood, 'fee', n.fee) order by lower(n.neighborhood)), '[]'::jsonb)
                          from public.catalog_delivery_neighborhoods n where n.company_id = v_set.company_id)),
    'products', (select coalesce(jsonb_agg(x.item order by x.name), '[]'::jsonb) from (
      select p.name, jsonb_build_object('id', p.id, 'name', p.name, 'description', p.description, 'unit', p.unit, 'price', round(p.sale_price, 2),
               'photo', (select extract(epoch from f.updated_at)::bigint from public.product_photos f where f.product_id = p.id)) as item
        from public.products p
       where p.company_id = v_set.company_id and p.status = 'active' and p.show_in_catalog and p.sale_price > 0
       order by p.name
       limit 500) x)
  );
end
$function$;

create or replace function public.public_catalog_photo(p_slug text, p_product_id uuid)
returns table (content_type text, data_base64 text)
language sql
stable
security definer
set search_path to ''
as $function$
  select f.content_type, f.data_base64
    from public.catalog_open_settings(p_slug) s
    join public.products p on p.company_id = s.company_id and p.id = p_product_id and p.status = 'active' and p.show_in_catalog
    join public.product_photos f on f.product_id = p.id
$function$;

-- Registra o pedido. Resposta: {"ok": true, ...resumo} ou {"ok": false, "code": ...}, com code em
-- closed | invalid | consent | empty | product_unavailable | neighborhood | rate_limit.
create or replace function public.public_catalog_order(
  p_slug text,
  p_items jsonb,
  p_name text,
  p_phone text,
  p_address jsonb,
  p_neighborhood_id uuid,
  p_payment text,
  p_consent boolean,
  p_ip_hash text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path to ''
as $function$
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

  if length(v_digits) in (10, 11) then v_digits := '55' || v_digits; end if;
  if v_digits !~ '^55[1-9][0-9][0-9]{8,9}$' or (length(v_digits) = 13 and substr(v_digits, 5, 1) <> '9')
     or char_length(v_name) not between 2 and 80
     or p_payment is null or p_payment not in ('pix', 'dinheiro', 'cartao_entrega')
     or (p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{64}$')
     or p_address is null or jsonb_typeof(p_address) <> 'object' then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;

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
                    or coalesce(e ->> 'quantity', '') !~ '^[1-9][0-9]?$') then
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

  -- linhas repetidas do mesmo produto viram uma; nome e preço vêm do cadastro
  with pedido as (
    select (e ->> 'product_id')::uuid as product_id, sum((e ->> 'quantity')::integer)::integer as quantity
      from jsonb_array_elements(p_items) e group by 1
  )
  select count(*), count(p.id),
         coalesce(jsonb_agg(jsonb_build_object('product_id', p.id, 'name', p.name, 'unit', p.unit, 'quantity', d.quantity, 'unit_price', round(p.sale_price, 2)) order by p.name), '[]'::jsonb),
         coalesce(sum(round(p.sale_price, 2) * d.quantity), 0)
    into v_count, v_found, v_lines, v_subtotal
    from pedido d
    left join public.products p on p.id = d.product_id and p.company_id = v_set.company_id
      and p.status = 'active' and p.show_in_catalog and p.sale_price > 0 and d.quantity <= 99;
  if v_found <> v_count then return jsonb_build_object('ok', false, 'code', 'product_unavailable'); end if;

  insert into public.catalog_orders (company_id, number, customer_name, customer_phone, customer_address, subtotal, delivery_fee, total, payment_method, ip_hash, consent_at)
  values (v_set.company_id,
          (select coalesce(max(o.number), 0) + 1 from public.catalog_orders o where o.company_id = v_set.company_id),
          v_name, v_digits,
          jsonb_build_object('street', v_street, 'number', v_number_addr, 'neighborhood', v_district, 'complement', v_complement, 'reference', v_reference),
          v_subtotal, v_fee, v_subtotal + v_fee, p_payment, p_ip_hash, now())
  returning * into v_order;

  insert into public.catalog_order_items (order_id, company_id, product_id, name, unit, quantity, unit_price)
  select v_order.id, v_set.company_id, (l ->> 'product_id')::uuid, l ->> 'name', l ->> 'unit', (l ->> 'quantity')::integer, (l ->> 'unit_price')::numeric
    from jsonb_array_elements(v_lines) l;

  select * into v_company from public.companies c where c.id = v_set.company_id;
  return jsonb_build_object('ok', true, 'number', v_order.number, 'company', v_company.name, 'whatsapp', v_set.whatsapp,
    'name', v_name, 'phone', v_digits, 'address', v_order.customer_address, 'items', v_lines,
    'delivery_type', v_set.delivery_fee_type, 'delivery_fee', v_fee, 'total', v_order.total, 'payment_method', p_payment);
end
$function$;

-- ---------------------------------------------------------------- função da equipe (dono e administrador)
create or replace function public.save_catalog_settings(
  p_enabled boolean,
  p_slug text,
  p_whatsapp text,
  p_delivery_fee_type text,
  p_delivery_fee_value numeric,
  p_neighborhoods jsonb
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

  begin
    insert into public.catalog_settings (company_id, enabled, slug, whatsapp, delivery_fee_type, delivery_fee_value, updated_by)
    values (v_company, coalesce(p_enabled, false), v_slug, v_digits, p_delivery_fee_type, p_delivery_fee_value, v_user)
    on conflict (company_id) do update
      set enabled = excluded.enabled, slug = excluded.slug, whatsapp = excluded.whatsapp, delivery_fee_type = excluded.delivery_fee_type,
          delivery_fee_value = excluded.delivery_fee_value, updated_at = now(), updated_by = excluded.updated_by
    returning * into v_row;
  exception when unique_violation then
    raise exception 'Este endereço já está em uso. Escolha outro.';
  end;

  delete from public.catalog_delivery_neighborhoods n where n.company_id = v_company;
  insert into public.catalog_delivery_neighborhoods (company_id, neighborhood, fee)
  select v_company, btrim(e ->> 'name'), (e ->> 'fee')::numeric from jsonb_array_elements(v_list) e;

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company, v_user, 'company', v_company, 'catalog.settings_saved', jsonb_build_object('enabled', v_row.enabled, 'delivery', v_row.delivery_fee_type));
  return v_row;
end
$function$;

-- ---------------------------------------------------------------- permissões das funções
revoke all on function public.catalog_open_settings(text) from public, anon, authenticated;
revoke all on function public.public_catalog_info(text) from public, anon, authenticated;
revoke all on function public.public_catalog_photo(text, uuid) from public, anon, authenticated;
revoke all on function public.public_catalog_order(text, jsonb, text, text, jsonb, uuid, text, boolean, text) from public, anon, authenticated;
grant execute on function public.catalog_open_settings(text) to service_role;
grant execute on function public.public_catalog_info(text) to service_role;
grant execute on function public.public_catalog_photo(text, uuid) to service_role;
grant execute on function public.public_catalog_order(text, jsonb, text, text, jsonb, uuid, text, boolean, text) to service_role;

revoke all on function public.save_catalog_settings(boolean, text, text, text, numeric, jsonb) from public, anon;
grant execute on function public.save_catalog_settings(boolean, text, text, text, numeric, jsonb) to authenticated, service_role;

commit;
