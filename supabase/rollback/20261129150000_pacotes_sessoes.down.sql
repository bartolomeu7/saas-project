-- Volta da etapa 5 (pacotes de sessões): 20261129150000_pacotes_sessoes.
-- Recoloca as funções anteriores e remove tabelas, visão, funções e a gravação do saldo em appointment_items.
-- ATENÇÃO: os pacotes vendidos e os saldos se perdem (as VENDAS dos pacotes continuam no histórico). Um atendimento ainda
-- aberto com sessão de pacote passaria a vender o serviço por R$ 0,00. Voltar só se necessário e antes de haver uso.
begin;

drop trigger if exists customer_package_guard_sale_cancel on public.sales;
drop function if exists public.customer_package_guard_sale_cancel();

drop function public.appointment_items_prepare(uuid, uuid, jsonb, uuid, uuid, timestamptz);

create or replace function public.appointment_items_prepare(
  p_company_id uuid,
  p_professional_id uuid,
  p_items jsonb,
  p_current uuid default null
)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_item jsonb;
  v_position int;
  v_type text;
  v_text text;
  v_ref uuid;
  v_quantity numeric(12, 3);
  v_price numeric(12, 2);
  v_minutes int;
  v_service public.services;
  v_product public.products;
  v_link public.professional_services;
  v_list jsonb := '[]'::jsonb;
  v_total numeric := 0;
  v_duration int := 0;
  v_main uuid;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Informe os itens do atendimento.';
  end if;
  if jsonb_array_length(p_items) > 20 then raise exception 'Um atendimento aceita no máximo 20 itens.'; end if;

  for v_item, v_position in select e.value, e.ordinality::int from jsonb_array_elements(p_items) with ordinality e loop
    v_type := v_item ->> 'type';
    v_text := v_item ->> 'id';
    if v_type is null or v_type not in ('service', 'product')
       or v_text is null or v_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Item inválido.';
    end if;
    v_ref := v_text::uuid;

    v_text := coalesce(nullif(v_item ->> 'quantity', ''), '1');
    if v_text !~ '^[0-9]{1,4}(\.[0-9]{1,3})?$' or v_text::numeric <= 0 then raise exception 'Quantidade inválida.'; end if;
    v_quantity := v_text::numeric;

    v_text := nullif(v_item ->> 'unit_price', '');
    if v_text is not null and v_text !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' then raise exception 'Preço inválido.'; end if;
    v_price := v_text::numeric;

    if v_type = 'service' then
      if v_quantity <> trunc(v_quantity) or v_quantity > 20 then
        raise exception 'Quantidade de serviço: de 1 a 20, sem fração.';
      end if;
      select * into v_service from public.services s
       where s.id = v_ref and s.company_id = p_company_id
         and (s.status = 'active' or exists (
               select 1 from public.appointments a
                where a.id = p_current and a.company_id = p_company_id
                  and (a.service_id = s.id or exists (
                        select 1 from public.appointment_items i where i.appointment_id = a.id and i.service_id = s.id))));
      if not found then raise exception 'Serviço ativo não encontrado.'; end if;
      v_link := null;
      if p_professional_id is not null then
        select * into v_link from public.professional_services ps
         where ps.professional_id = p_professional_id and ps.service_id = v_ref;
        if not found then raise exception 'Este profissional não está habilitado para "%".', v_service.name; end if;
      end if;
      v_price := coalesce(v_price, v_link.price_override, v_service.sale_price);
      v_minutes := coalesce(v_link.duration_override_minutes, v_service.duration_minutes, 0) * v_quantity::int;
      v_duration := v_duration + v_minutes;
      v_main := coalesce(v_main, v_ref);
      v_list := v_list || jsonb_build_object('type', v_type, 'service_id', v_ref, 'description', v_service.name,
                  'quantity', v_quantity, 'unit_price', v_price, 'duration', v_minutes, 'position', v_position);
    else
      select * into v_product from public.products p
       where p.id = v_ref and p.company_id = p_company_id
         and (p.status = 'active' or exists (
               select 1 from public.appointment_items i
                where i.appointment_id = p_current and i.company_id = p_company_id and i.product_id = p.id));
      if not found then raise exception 'Produto ativo não encontrado.'; end if;
      v_price := coalesce(v_price, v_product.sale_price);
      v_list := v_list || jsonb_build_object('type', v_type, 'product_id', v_ref, 'description', v_product.name,
                  'quantity', v_quantity, 'unit_price', v_price, 'duration', 0, 'position', v_position);
    end if;
    -- mesma conta da venda: cada linha arredondada em centavos
    v_total := v_total + round(v_quantity * v_price, 2);
  end loop;

  if v_main is null then raise exception 'Inclua pelo menos um serviço.'; end if;
  if v_total > 999999999.99 then raise exception 'O total do atendimento passa do limite.'; end if;

  return jsonb_build_object('items', v_list, 'total', v_total, 'duration', v_duration, 'main_service_id', v_main);
end
$function$;

create or replace function public.appointment_items_store(p_company_id uuid, p_appointment_id uuid, p_items jsonb)
returns void
language sql
set search_path to ''
as $function$
  insert into public.appointment_items
    (company_id, appointment_id, item_type, service_id, product_id, description, quantity, unit_price, duration_minutes, position)
  select p_company_id, p_appointment_id, (e ->> 'type')::public.sale_item_type, (e ->> 'service_id')::uuid, (e ->> 'product_id')::uuid,
         e ->> 'description', (e ->> 'quantity')::numeric, (e ->> 'unit_price')::numeric, (e ->> 'duration')::int, (e ->> 'position')::smallint
    from jsonb_array_elements(p_items) e;
$function$;

-- Cria o atendimento com a lista. Conflito, expediente, bloqueio e papel são conferidos por create_appointment.
create or replace function public.create_appointment_with_items(
  p_customer_id uuid default null,
  p_professional_id uuid default null,
  p_starts_at timestamptz default null,
  p_items jsonb default null,
  p_duration_minutes integer default null,
  p_notes text default null
)
returns public.appointments
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_prepared jsonb;
  v_duration int;
  v_row public.appointments;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  -- a mesma empresa que create_appointment usa
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_company_id is null then raise exception 'Nenhuma empresa encontrada.'; end if;
  if v_role not in ('owner', 'admin', 'employee') then raise exception 'Acesso negado.'; end if;

  v_prepared := public.appointment_items_prepare(v_company_id, p_professional_id, p_items);
  v_duration := coalesce(p_duration_minutes, (v_prepared ->> 'duration')::int);
  if v_duration <= 0 or v_duration > 1440 then raise exception 'Informe a duração do atendimento (de 1 a 1440 minutos).'; end if;

  v_row := public.create_appointment(p_customer_id, (v_prepared ->> 'main_service_id')::uuid, p_professional_id, p_starts_at,
                                     v_duration, (v_prepared ->> 'total')::numeric, p_notes);
  perform public.appointment_items_store(v_company_id, v_row.id, v_prepared -> 'items');
  return v_row;
end
$function$;

-- Troca a lista de um atendimento aberto. Aumentar a duração passa pelas mesmas conferências do reagendamento.
create or replace function public.set_appointment_items(
  p_appointment_id uuid,
  p_items jsonb,
  p_duration_minutes integer default null
)
returns public.appointments
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_row public.appointments;
  v_before public.appointments;
  v_prepared jsonb;
  v_duration int;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_company_id is null then raise exception 'Nenhuma empresa encontrada.'; end if;
  if v_role not in ('owner', 'admin', 'employee') then raise exception 'Acesso negado.'; end if;

  select * into v_row from public.appointments a
   where a.id = p_appointment_id and a.company_id = v_company_id for update;
  if not found then raise exception 'Agendamento não encontrado.'; end if;
  -- linha primeiro e fila do profissional depois: a mesma ordem do reagendamento, para os dois nunca se travarem
  if v_row.professional_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_row.professional_id::text, 0));
  end if;
  if v_row.status not in ('scheduled', 'confirmed') then
    raise exception 'Só um atendimento agendado ou confirmado pode ter os itens alterados.';
  end if;
  v_before := v_row;

  v_prepared := public.appointment_items_prepare(v_company_id, v_row.professional_id, p_items, v_row.id);
  v_duration := coalesce(p_duration_minutes, (v_prepared ->> 'duration')::int);
  if v_duration <= 0 or v_duration > 1440 then raise exception 'Informe a duração do atendimento (de 1 a 1440 minutos).'; end if;

  delete from public.appointment_items i where i.appointment_id = v_row.id;
  perform public.appointment_items_store(v_company_id, v_row.id, v_prepared -> 'items');

  update public.appointments a
     set service_id = (v_prepared ->> 'main_service_id')::uuid,
         price = (v_prepared ->> 'total')::numeric,
         duration_minutes = v_duration,
         ends_at = a.starts_at + make_interval(mins => v_duration)
   where a.id = v_row.id
  returning * into v_row;

  -- encurtar nunca cria conflito; alongar é conferido (e desfeito por inteiro se não couber)
  if v_row.ends_at > v_before.ends_at then
    v_row := public.reschedule_appointment(v_row.id, v_row.starts_at);
  end if;

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company_id, v_user_id, 'appointment', v_row.id, 'appointment.items_set',
          jsonb_build_object('items', jsonb_array_length(v_prepared -> 'items'),
                             'price_before', v_before.price, 'price', v_row.price,
                             'duration_before', v_before.duration_minutes, 'duration', v_row.duration_minutes));
  return v_row;
end
$function$;

-- Igual à anterior; a única diferença é de onde saem os itens da venda.
create or replace function public.complete_appointment(
  p_appointment_id uuid,
  p_method public.sale_payment_method default null,
  p_amount numeric default null
)
returns public.appointments
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_role public.company_role;
  v_row public.appointments;
  v_service public.services;
  v_sale public.sales;
  v_amount numeric(12,2);
  v_has_items boolean;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;

  select * into v_row from public.appointments where id = p_appointment_id for update;
  if not found then raise exception 'Agendamento não encontrado.'; end if;

  select cm.role into v_role
  from public.company_members cm
  where cm.company_id = v_row.company_id and cm.user_id = v_user_id;

  if v_role is null then raise exception 'Agendamento não encontrado.'; end if;
  if v_role not in ('owner', 'admin', 'employee') then raise exception 'Acesso negado.'; end if;

  if v_row.status = 'completed' then
    if v_row.sale_id is not null then
      return v_row;
    end if;
    raise exception 'Este atendimento foi concluído antes da integração com vendas. Registre a venda em Vendas.';
  end if;

  if v_row.status not in ('scheduled', 'confirmed') then
    raise exception 'Só um atendimento agendado ou confirmado pode ser concluído.';
  end if;

  if p_method is null and p_amount is not null then
    raise exception 'Informe a forma de pagamento.';
  end if;

  v_has_items := exists (select 1 from public.appointment_items where appointment_id = v_row.id);

  if not v_has_items then
    select * into v_service
    from public.services
    where id = v_row.service_id and company_id = v_row.company_id;
    if not found then raise exception 'Serviço do atendimento não encontrado.'; end if;
  end if;

  insert into public.sales (company_id, customer_id, user_id, notes)
  values (
    v_row.company_id,
    v_row.customer_id,
    v_user_id,
    'Atendimento de ' || to_char(v_row.starts_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')
  )
  returning * into v_sale;

  if v_has_items then
    insert into public.sale_items (
      company_id, sale_id, item_type, service_id, product_id, description,
      quantity, unit_price, unit_cost, discount_amount, subtotal, total_amount
    )
    select v_row.company_id, v_sale.id, i.item_type, i.service_id, i.product_id, i.description,
           i.quantity, i.unit_price, coalesce(s.cost_price, p.cost_price, 0), 0,
           round(i.quantity * i.unit_price, 2), round(i.quantity * i.unit_price, 2)
      from public.appointment_items i
      left join public.services s on s.id = i.service_id and s.company_id = v_row.company_id
      left join public.products p on p.id = i.product_id and p.company_id = v_row.company_id
     where i.appointment_id = v_row.id and i.company_id = v_row.company_id
     order by i.position;
  else
    insert into public.sale_items (
      company_id, sale_id, item_type, service_id, description,
      quantity, unit_price, unit_cost, discount_amount, subtotal, total_amount
    )
    values (
      v_row.company_id, v_sale.id, 'service', v_service.id, v_service.name,
      1, v_row.price, coalesce(v_service.cost_price, 0), 0, v_row.price, v_row.price
    );
  end if;

  v_sale := public.complete_sale(v_sale.id);

  if p_method is not null and v_sale.total_amount > 0 then
    v_amount := round(coalesce(p_amount, v_sale.total_amount), 2);
    perform public.add_sale_payment(v_sale.id, p_method, v_amount, null);
  end if;

  update public.appointments
  set status = 'completed',
      cancellation_reason = null,
      sale_id = v_sale.id
  where id = v_row.id
  returning * into v_row;

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (
    v_row.company_id, v_user_id, 'appointment', v_row.id, 'appointment.completed',
    jsonb_build_object('sale_id', v_sale.id, 'total_amount', v_sale.total_amount, 'method', p_method)
  );

  return v_row;
end;
$function$;

create or replace function public.report_commission(p_company_id uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path to ''
as $function$
  with limites as (
    select (p_from at time zone 'America/Sao_Paulo')::date as de,
           (p_to at time zone 'America/Sao_Paulo')::date as ate,
           (now() at time zone 'America/Sao_Paulo')::date as hoje
  ),
  candidatas as (
    -- vendas concluídas: recebidas por inteiro no período, ou concluídas no período e ainda não recebidas
    select s.id, s.total_amount, s.payment_status = 'paid' as recebida, r.em as recebida_em
      from public.sales s
      cross join limites l
      left join lateral (
        select (max(p.paid_at) at time zone 'America/Sao_Paulo')::date as em
          from public.sale_payments p
         where p.sale_id = s.id and p.company_id = p_company_id and p.status = 'paid' and s.payment_status = 'paid'
      ) r on true
     where s.company_id = p_company_id and s.status = 'completed'
       and ((s.payment_status = 'paid' and r.em between l.de and l.ate)
         or (s.payment_status <> 'paid' and s.completed_at >= p_from and s.completed_at <= p_to))
  ),
  somas as (
    select i.sale_id, sum(i.total_amount) as itens
      from public.sale_items i
      join candidatas c on c.id = i.sale_id
     where i.company_id = p_company_id
     group by i.sale_id
  ),
  servicos as (
    select i.id as item_id, c.id as venda_id, i.description, c.recebida, coalesce(c.recebida_em, l.hoje) as data,
           -- valor do serviço depois do desconto dado na venda inteira
           coalesce(round(i.total_amount * c.total_amount / nullif(x.itens, 0), 2), 0) as base,
           m.professional_id as escolhido,
           coalesce(m.professional_id, ag.professional_id) as profissional_id
      from public.sale_items i
      join candidatas c on c.id = i.sale_id
      join somas x on x.sale_id = i.sale_id
      cross join limites l
      left join public.sale_item_professionals m on m.sale_item_id = i.id and m.company_id = p_company_id
      left join lateral (
        select a.professional_id from public.appointments a
         where a.company_id = p_company_id and a.sale_id = c.id and a.professional_id is not null
         order by (a.service_id = i.service_id) desc, a.starts_at
         limit 1
      ) ag on true
     where i.company_id = p_company_id and i.item_type = 'service'
  ),
  calculo as (
    select s.*, p.display_name as nome, coalesce(t.percent, 0) as percentual,
           round(s.base * coalesce(t.percent, 0) / 100, 2) as comissao
      from servicos s
      left join public.professional_profiles p on p.id = s.profissional_id and p.company_id = p_company_id
      left join lateral (
        -- percentual em vigor na data do recebimento (ou hoje, para o que ainda não foi recebido)
        select r.percent from public.professional_commission_rates r
         where r.professional_id = s.profissional_id and r.company_id = p_company_id and r.valid_from <= s.data
         order by r.valid_from desc limit 1
      ) t on true
     where s.base > 0
  ),
  por_profissional as (
    select profissional_id, max(nome) as nome,
           count(*) filter (where recebida) as servicos,
           coalesce(sum(base) filter (where recebida), 0) as base,
           coalesce(sum(comissao) filter (where recebida), 0) as comissao,
           coalesce(sum(base) filter (where not recebida), 0) as base_pendente,
           coalesce(sum(comissao) filter (where not recebida), 0) as comissao_pendente
      from calculo
     group by profissional_id
  ),
  lista as (
    select * from calculo where recebida order by (profissional_id is not null), data desc, description limit 200
  )
  select jsonb_build_object(
    'professionals', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', profissional_id, 'name', nome, 'services', servicos, 'base', base, 'commission', comissao,
        'pending_base', base_pendente, 'pending_commission', comissao_pendente)
        order by comissao desc, base desc, nome), '[]'::jsonb) from por_profissional),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'item_id', item_id, 'sale_id', venda_id, 'date', data, 'description', description, 'base', base,
        'professional_id', profissional_id, 'professional', nome, 'chosen', escolhido is not null,
        'percent', percentual, 'commission', comissao)
        order by (profissional_id is not null), data desc, description), '[]'::jsonb) from lista),
    'items_total', (select count(*) from calculo where recebida),
    'team', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.display_name, 'active', p.active, 'percent', t.percent, 'valid_from', t.valid_from)
        order by p.active desc, p.display_name), '[]'::jsonb)
        from public.professional_profiles p
        left join lateral (
          -- o último percentual definido, inclusive o que ainda vai começar
          select r.percent, r.valid_from from public.professional_commission_rates r
           where r.professional_id = p.id and r.company_id = p_company_id order by r.valid_from desc limit 1
        ) t on true
       where p.company_id = p_company_id)
  );
$function$;

revoke all on function public.appointment_items_prepare(uuid, uuid, jsonb, uuid) from public, anon, authenticated;

alter table public.appointment_items
  drop constraint appointment_items_package_service,
  drop constraint appointment_items_package_charged,
  drop column package_credit_id,
  drop column package_charged;

drop view public.customer_package_credit_balances;
drop function public.charge_package_session(uuid, boolean);
drop function public.reopen_package_session(uuid);
drop function public.close_customer_package(uuid, text);
drop function public.extend_customer_package(uuid, date);
drop function public.sell_customer_package(uuid, uuid, numeric, public.sale_payment_method, numeric, text);
drop function public.save_service_package(uuid, text, numeric, integer, jsonb, public.service_status);
drop function public.package_credit_usage(uuid, uuid);
drop table public.customer_package_credits;
drop table public.customer_packages;
drop table public.service_package_items;
drop table public.service_packages;

commit;
