-- Link público: a página mostrava o preço e a duração do serviço, mas o agendamento aprovado usa os do profissional
-- quando ele tem valor próprio. A página passa a receber o que vale para cada profissional ('terms').
-- Só acrescenta um campo na resposta; o código antigo continua funcionando.
begin;

CREATE OR REPLACE FUNCTION public.public_booking_info(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_set public.company_booking_settings;
  v_company public.companies;
begin
  select * into v_set from public.company_booking_settings s where s.slug = lower(btrim(coalesce(p_slug, ''))) and s.enabled;
  if not found or not public.booking_company_open(v_set.company_id) then return null; end if;
  select * into v_company from public.companies c where c.id = v_set.company_id;

  return jsonb_build_object(
    'company', jsonb_build_object('name', v_company.name, 'phone', v_company.phone, 'whatsapp', v_company.whatsapp, 'city', v_company.city),
    'settings', jsonb_build_object('step_minutes', v_set.step_minutes, 'min_notice_hours', v_set.min_notice_hours,
                                   'max_days_ahead', v_set.max_days_ahead, 'notice', v_set.notice),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('id', sv.id, 'name', sv.name, 'duration_minutes', sv.duration_minutes, 'price', sv.sale_price) order by sv.name), '[]'::jsonb)
                   from public.services sv
                  where sv.company_id = v_set.company_id and sv.status = 'active' and sv.online_booking
                    and exists (select 1 from public.professional_services ps join public.professional_profiles pp on pp.id = ps.professional_id
                                 where ps.service_id = sv.id and pp.active and pp.online_booking)),
    'professionals', (select coalesce(jsonb_agg(jsonb_build_object('id', pp.id, 'name', pp.display_name,
                          'service_ids', (select coalesce(jsonb_agg(ps.service_id), '[]'::jsonb) from public.professional_services ps
                                            join public.services sv on sv.id = ps.service_id and sv.status = 'active' and sv.online_booking
                                           where ps.professional_id = pp.id),
                          -- preço e duração que o agendamento vai usar com este profissional (mesma regra de create_appointment)
                          'terms', (select coalesce(jsonb_object_agg(ps.service_id, jsonb_build_object(
                                              'price', coalesce(ps.price_override, sv.sale_price),
                                              'duration_minutes', coalesce(ps.duration_override_minutes, sv.duration_minutes))), '{}'::jsonb)
                                      from public.professional_services ps
                                      join public.services sv on sv.id = ps.service_id and sv.status = 'active' and sv.online_booking
                                     where ps.professional_id = pp.id)) order by pp.display_name), '[]'::jsonb)
                        from public.professional_profiles pp
                       where pp.company_id = v_set.company_id and pp.active and pp.online_booking)
  );
end
$function$;

notify pgrst, 'reload schema';
commit;
