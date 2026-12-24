-- Volta da 20261231000000_catalog_reviews_shop: a vitrine volta à versão da fase 2B (sem as avaliações). Nada é apagado; as avaliações continuam no painel.
begin;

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

commit;
