-- Catálogo público, fase 4B: selo "Mais pedido". Só troca o corpo de public_catalog_info (mesma assinatura e mesmos privilégios): cada produto da vitrine
-- ganha best_seller (verdadeiro nos 3 mais pedidos dos últimos 30 dias, com pelo menos 5 pedidos). Sem tabela nem coluna nova; a conta é feita na hora.
-- Rollback: supabase/rollback/20261231020000_catalog_top_sellers.down.sql (volta a vitrine da 4A; não apaga nenhum dado).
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
  v_top uuid[];
begin
  v_set := public.catalog_open_settings(p_slug);
  if v_set.company_id is null then return null; end if;
  select * into v_company from public.companies c where c.id = v_set.company_id;

  -- "Mais pedido": os 3 produtos da vitrine com mais pedidos nos últimos 30 dias, desde que tenham pelo menos 5. Conta pedido online (qualquer
  -- etapa) e venda de balcão concluída; cada pedido ou venda vale uma vez por produto, qualquer que seja a quantidade. Serviço não entra (a linha de serviço não tem product_id).
  -- Empate: mais pedidos e depois ordem alfabética. Só vale com mais de 3 produtos na vitrine (senão o selo não distingue nada).
  select coalesce(array_agg(t.id order by t.n desc, t.name, t.id), '{}') into v_top from (
    select p.id, p.name, c.n
      from public.products p
      join (select u.product_id, count(distinct u.ref) as n from (
              select i.product_id, i.order_id as ref
                from public.catalog_order_items i join public.catalog_orders o on o.id = i.order_id
               where o.company_id = v_set.company_id and o.created_at >= now() - interval '30 days' and i.product_id is not null
              union all
              select si.product_id, si.sale_id
                from public.sale_items si join public.sales s on s.id = si.sale_id
               where s.company_id = v_set.company_id and s.status = 'completed' and s.sold_at >= now() - interval '30 days'
                 and si.product_id is not null) u
             group by u.product_id) c on c.product_id = p.id
     where p.company_id = v_set.company_id and p.status = 'active' and p.show_in_catalog and p.sale_price > 0 and not p.is_addon and c.n >= 5
     order by c.n desc, p.name, p.id
     limit 3) t
   where (select count(*) from public.products v
           where v.company_id = v_set.company_id and v.status = 'active' and v.show_in_catalog and v.sale_price > 0 and not v.is_addon) > 3;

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
               'best_seller', p.id = any(v_top),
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

commit;
