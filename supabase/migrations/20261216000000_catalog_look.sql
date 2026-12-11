-- Catálogo público: cor de fundo escolhida pela empresa, logo no topo e dados do ramo (nicho e categoria dos produtos).
-- Rollback: supabase/rollback/20261216000000_catalog_look.down.sql
begin;

alter table public.catalog_settings add column background_color text check (background_color is null or background_color ~ '^#[0-9a-f]{6}$');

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
    'company', jsonb_build_object('name', v_company.name, 'city', v_company.city, 'niche', v_company.niche, 'business_type', v_company.business_type,
      'logo', (select extract(epoch from l.updated_at)::bigint from public.company_logos l where l.company_id = v_set.company_id)),
    'background', v_set.background_color,
    'whatsapp', v_set.whatsapp,
    'delivery', jsonb_build_object('type', v_set.delivery_fee_type, 'value', v_set.delivery_fee_value,
      'neighborhoods', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'name', n.neighborhood, 'fee', n.fee) order by lower(n.neighborhood)), '[]'::jsonb)
                          from public.catalog_delivery_neighborhoods n where n.company_id = v_set.company_id)),
    'products', (select coalesce(jsonb_agg(x.item order by x.name), '[]'::jsonb) from (
      select p.name, jsonb_build_object('id', p.id, 'name', p.name, 'description', p.description, 'unit', p.unit, 'price', round(p.sale_price, 2),
               'category', (select c.name from public.product_categories c where c.id = p.category_id),
               'photo', (select extract(epoch from f.updated_at)::bigint from public.product_photos f where f.product_id = p.id)) as item
        from public.products p
       where p.company_id = v_set.company_id and p.status = 'active' and p.show_in_catalog and p.sale_price > 0
       order by p.name
       limit 500) x)
  );
end
$function$;

-- Logo só enquanto o catálogo está aberto.
create or replace function public.public_catalog_logo(p_slug text)
returns table (content_type text, data_base64 text)
language sql
stable
security definer
set search_path to ''
as $function$
  select l.content_type, l.data_base64
    from public.catalog_open_settings(p_slug) s
    join public.company_logos l on l.company_id = s.company_id
$function$;
revoke all on function public.public_catalog_logo(text) from public, anon, authenticated;
grant execute on function public.public_catalog_logo(text) to service_role;

-- parâmetro novo com padrão: a chamada antiga (6 parâmetros) continua valendo durante a troca de versão
drop function public.save_catalog_settings(boolean, text, text, text, numeric, jsonb);
create or replace function public.save_catalog_settings(
  p_enabled boolean,
  p_slug text,
  p_whatsapp text,
  p_delivery_fee_type text,
  p_delivery_fee_value numeric,
  p_neighborhoods jsonb,
  p_background text default null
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

  if p_background is not null and p_background !~ '^#[0-9a-f]{6}$' then raise exception 'Cor de fundo inválida.'; end if;

  begin
    insert into public.catalog_settings (company_id, enabled, slug, whatsapp, delivery_fee_type, delivery_fee_value, background_color, updated_by)
    values (v_company, coalesce(p_enabled, false), v_slug, v_digits, p_delivery_fee_type, p_delivery_fee_value, p_background, v_user)
    on conflict (company_id) do update
      set enabled = excluded.enabled, slug = excluded.slug, whatsapp = excluded.whatsapp, delivery_fee_type = excluded.delivery_fee_type,
          delivery_fee_value = excluded.delivery_fee_value, background_color = excluded.background_color, updated_at = now(), updated_by = excluded.updated_by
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

revoke all on function public.save_catalog_settings(boolean, text, text, text, numeric, jsonb, text) from public, anon;
grant execute on function public.save_catalog_settings(boolean, text, text, text, numeric, jsonb, text) to authenticated, service_role;

commit;
