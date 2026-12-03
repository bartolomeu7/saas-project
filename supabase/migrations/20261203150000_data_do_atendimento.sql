-- Data do atendimento (plano de lançamentos atrasados, regras D1–D8, 03/12/2026).
-- Ao concluir um atendimento de dia anterior, o dono ou gerente pode registrar venda, faturamento, comissão e pontos
-- na data do atendimento; o pagamento fica nessa data ou em hoje. Recebimento antigo não entra no caixa de hoje.
-- Sem essa escolha nada muda: as chamadas atuais continuam iguais.
begin;

create or replace function public.apply_service_date_to_sale()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_when text := coalesce(current_setting('app.service_date', true), '');
begin
  -- antes dos gatilhos "depois": pontos, comissão e relatórios já enxergam a data do atendimento
  if v_when <> '' then
    new.sold_at := v_when::timestamptz;
    new.completed_at := v_when::timestamptz;
  end if;
  return new;
end;
$function$;

create or replace function public.apply_service_date_to_payment()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_when text := coalesce(current_setting('app.service_date', true), '');
begin
  if v_when <> '' and coalesce(current_setting('app.paid_today', true), '') <> 'on' then
    new.paid_at := v_when::timestamptz;
  end if;
  return new;
end;
$function$;

revoke all on function public.apply_service_date_to_sale(), public.apply_service_date_to_payment() from public, anon, authenticated;

drop trigger if exists sales_service_date on public.sales;
create trigger sales_service_date before update on public.sales
  for each row when (old.status = 'draft' and new.status = 'completed')
  execute function public.apply_service_date_to_sale();

drop trigger if exists sale_payments_service_date on public.sale_payments;
create trigger sale_payments_service_date before insert on public.sale_payments
  for each row execute function public.apply_service_date_to_payment();

CREATE OR REPLACE FUNCTION public.create_cash_movement_from_sale_payment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_register_id uuid;
  v_created_by uuid;
begin
  if new.status = 'refunded' then
    if tg_op = 'UPDATE' and old.status = 'refunded' then
      return new;
    end if;

    if not exists (select 1 from public.cash_movements where sale_payment_id = new.id) then
      return new;
    end if;

    select id into v_register_id
      from public.cash_registers
      where company_id = new.company_id and status = 'open'
      for update;

    if v_register_id is null then
      return new;
    end if;

    v_created_by := coalesce(public.current_profile_user_id(), (select s.user_id from public.sales s where s.id = new.sale_id));

    insert into public.cash_movements (
      company_id, cash_register_id, direction, amount, method, description, source, sale_payment_id, created_by
    ) values (
      new.company_id, v_register_id, 'out', new.amount, new.method,
      'Estorno de pagamento de venda — ' || left(new.sale_id::text, 8), 'manual', null, v_created_by
    );

    return new;
  end if;

  if new.status <> 'paid' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status = 'paid' then
    return new;
  end if;

  -- D4: recebimento lançado na data de um atendimento anterior não é dinheiro que entrou no caixa de hoje
  if coalesce(current_setting('app.service_date', true), '') <> ''
     and (new.paid_at at time zone 'America/Sao_Paulo')::date < public.today_sao_paulo() then
    return new;
  end if;

  select id into v_register_id
    from public.cash_registers
    where company_id = new.company_id and status = 'open'
    for update;

  if v_register_id is null then
    return new;
  end if;

  v_created_by := coalesce(public.current_profile_user_id(), (select s.user_id from public.sales s where s.id = new.sale_id));

  insert into public.cash_movements (
    company_id, cash_register_id, direction, amount, method, description, source, sale_payment_id, created_by
  ) values (
    new.company_id, v_register_id, 'in', new.amount, new.method,
    'Pagamento de venda', 'sale_payment', new.id, v_created_by
  )
  on conflict (sale_payment_id) where sale_payment_id is not null do nothing;

  return new;
end;
$function$;

drop function if exists public.complete_appointment(uuid, public.sale_payment_method, numeric, text);
CREATE OR REPLACE FUNCTION public.complete_appointment(p_appointment_id uuid, p_method sale_payment_method DEFAULT NULL::sale_payment_method, p_amount numeric DEFAULT NULL::numeric, p_courtesy_reason text DEFAULT NULL::text, p_at_service_date boolean DEFAULT false, p_paid_today boolean DEFAULT false)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_role public.company_role;
  v_row public.appointments;
  v_service public.services;
  v_sale public.sales;
  v_amount numeric(12,2);
  v_has_items boolean;
  v_has_sale_items boolean;
  v_day date;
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
    if v_row.sale_id is not null
       or exists (select 1 from public.appointment_items where appointment_id = v_row.id and package_credit_id is not null) then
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

  if p_courtesy_reason is not null and p_method is not null then
    raise exception 'Cortesia não tem pagamento.';
  end if;

  -- D1, D5, D6: registrar na data do atendimento é decisão do dono ou gerente, só para dias anteriores (até 60)
  if p_at_service_date then
    if v_role not in ('owner', 'admin') then
      raise exception 'Só o dono ou o gerente registram na data do atendimento.';
    end if;
    v_day := (v_row.starts_at at time zone 'America/Sao_Paulo')::date;
    if v_day >= public.today_sao_paulo() then
      raise exception 'A data do atendimento só vale para atendimentos de dias anteriores.';
    end if;
    if v_day < public.today_sao_paulo() - 60 then
      raise exception 'Atendimentos de mais de 60 dias atrás são registrados com a data de hoje.';
    end if;
  end if;

  v_has_items := exists (select 1 from public.appointment_items where appointment_id = v_row.id);
  v_has_sale_items := not v_has_items
    or exists (select 1 from public.appointment_items where appointment_id = v_row.id and package_credit_id is null);

  if not v_has_items then
    select * into v_service
    from public.services
    where id = v_row.service_id and company_id = v_row.company_id;
    if not found then raise exception 'Serviço do atendimento não encontrado.'; end if;
  end if;

  if not v_has_sale_items then
    if p_courtesy_reason is not null then
      raise exception 'Sessão de pacote já foi paga: não vira cortesia.';
    end if;
    -- só sessões de pacote: já foram pagas na venda do pacote
    update public.appointments
    set status = 'completed',
        cancellation_reason = null
    where id = v_row.id
    returning * into v_row;

    insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
    values (v_row.company_id, v_user_id, 'appointment', v_row.id, 'appointment.completed', jsonb_build_object('package_only', true));
    return v_row;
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
     where i.appointment_id = v_row.id and i.company_id = v_row.company_id and i.package_credit_id is null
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

  -- os gatilhos de vendas e pagamentos leem esta marca, válida só nesta transação (D2, D3, D4)
  if p_at_service_date then
    perform set_config('app.service_date', v_row.starts_at::text, true);
    perform set_config('app.paid_today', case when p_paid_today then 'on' else '' end, true);
  end if;

  if p_courtesy_reason is null then
    v_sale := public.complete_sale(v_sale.id);
  else
    v_sale := public.complete_sale_as_courtesy(v_sale.id, p_courtesy_reason);
  end if;

  if p_method is not null and v_sale.total_amount > 0 then
    v_amount := round(coalesce(p_amount, v_sale.total_amount), 2);
    perform public.add_sale_payment(v_sale.id, p_method, v_amount, null);
  end if;

  perform set_config('app.service_date', '', true);
  perform set_config('app.paid_today', '', true);

  update public.appointments
  set status = 'completed',
      cancellation_reason = null,
      sale_id = v_sale.id
  where id = v_row.id
  returning * into v_row;

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (
    v_row.company_id, v_user_id, 'appointment', v_row.id, 'appointment.completed',
    jsonb_build_object('sale_id', v_sale.id, 'total_amount', v_sale.total_amount, 'method', p_method, 'at_service_date', coalesce(p_at_service_date, false))
  );

  return v_row;
end;
$function$;
revoke all on function public.complete_appointment(uuid, public.sale_payment_method, numeric, text, boolean, boolean) from public, anon;
grant execute on function public.complete_appointment(uuid, public.sale_payment_method, numeric, text, boolean, boolean) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
