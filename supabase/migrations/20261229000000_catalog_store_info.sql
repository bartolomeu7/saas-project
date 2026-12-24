-- Catálogo público, fase 2B: "Sobre a loja". Tempo estimado (mínimo e máximo em minutos) e endereço da empresa, que só aparece se a loja
-- mandar mostrar (desligado por padrão: tem quem atenda de casa). A vitrine devolve também o dia da semana de hoje (Brasília) para
-- destacar o dia no horário. O "salvar" aceita as chaves eta e show_address no p_store. Mesma assinatura das funções: sem troca de versão.
-- Rollback: supabase/rollback/20261229000000_catalog_store_info.down.sql
begin;

alter table public.catalog_settings
  add column eta_min smallint,
  add column eta_max smallint,
  add column show_address boolean not null default false,
  add constraint catalog_settings_eta_check check ((eta_min is null and eta_max is null) or (eta_min is not null and eta_max is not null and eta_min between 1 and 600 and eta_max between eta_min and 600));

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
  v_eta jsonb;
  v_eta_min integer;
  v_eta_max integer;
  v_show boolean;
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
    if p_store ? 'eta' then
      v_eta := p_store -> 'eta';
      if jsonb_typeof(v_eta) = 'null' then
        v_eta_min := null;
        v_eta_max := null;
      elsif jsonb_typeof(v_eta) <> 'object'
         or not (case when coalesce(v_eta ->> 'min', '') ~ '^[0-9]{1,3}$' and coalesce(v_eta ->> 'max', '') ~ '^[0-9]{1,3}$'
                      then (v_eta ->> 'min')::integer between 1 and 600 and (v_eta ->> 'max')::integer between (v_eta ->> 'min')::integer and 600
                      else false end) then
        raise exception 'Tempo estimado inválido: informe o mínimo e o máximo em minutos (de 1 a 600), com o máximo igual ou maior que o mínimo.';
      else
        v_eta_min := (v_eta ->> 'min')::integer;
        v_eta_max := (v_eta ->> 'max')::integer;
      end if;
    end if;
    if p_store ? 'show_address' then
      if jsonb_typeof(p_store -> 'show_address') <> 'boolean' then raise exception 'Regras da loja inválidas.'; end if;
      v_show := (p_store ->> 'show_address')::boolean;
      if v_show and not exists (select 1 from public.companies c where c.id = v_company and btrim(coalesce(c.address, '')) <> '' and btrim(coalesce(c.city, '')) <> '') then
        raise exception 'Cadastre a rua e a cidade da empresa (Configurações › Empresa) antes de mostrar o endereço no catálogo.';
      end if;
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
      payment_methods = case when p_store ? 'payment_methods' then v_pay else s.payment_methods end,
      eta_min = case when p_store ? 'eta' then v_eta_min else s.eta_min end,
      eta_max = case when p_store ? 'eta' then v_eta_max else s.eta_max end,
      show_address = case when p_store ? 'show_address' then v_show else s.show_address end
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

commit;
