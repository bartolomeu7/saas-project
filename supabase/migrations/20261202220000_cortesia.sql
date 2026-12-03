-- Cortesia (etapa 7B): atendimento ou venda sem cobrança.
-- Situação própria 'courtesy': fica fora de receita, caixa, a receber, comissão, ranking e pontos
-- (tudo isso só olha vendas 'completed'); estoque baixa e o valor de tabela fica em subtotal.
-- O valor novo do enum é gravado antes da transação (o Postgres não deixa usá-lo na mesma transação).

alter type public.sale_status add value if not exists 'courtesy';

begin;

alter table public.sales add column if not exists courtesy_reason text;
alter table public.sales drop constraint if exists sales_courtesy_reason_length;
alter table public.sales add constraint sales_courtesy_reason_length
  check (courtesy_reason is null or char_length(courtesy_reason) between 3 and 200);

create or replace function public.complete_sale_as_courtesy(p_sale_id uuid, p_reason text)
returns public.sales
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_role public.company_role;
  v_sale public.sales;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_subtotal numeric(12,2);
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;

  select * into v_sale from public.sales where id = p_sale_id for update;
  select cm.role into v_role
  from public.company_members cm
  where cm.company_id = v_sale.company_id and cm.user_id = v_user_id;
  if v_role is null then raise exception 'Venda não encontrada.'; end if;
  if v_role not in ('owner', 'admin') then raise exception 'Só o dono ou o gerente podem dar cortesia.'; end if;

  if v_sale.status <> 'draft' then raise exception 'Apenas vendas em rascunho podem virar cortesia.'; end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 200 then
    raise exception 'Informe o motivo da cortesia (de 3 a 200 letras).';
  end if;
  if exists (select 1 from public.sale_payments where sale_id = p_sale_id and status = 'paid') then
    raise exception 'Remova os pagamentos antes de dar cortesia.';
  end if;
  if v_sale.loyalty_points_redeemed > 0 then
    raise exception 'Desfaça o resgate de pontos antes de dar cortesia.';
  end if;
  if exists (select 1 from public.customer_packages where sale_id = p_sale_id) then
    raise exception 'Venda de pacote não vira cortesia.';
  end if;

  select coalesce(sum(total_amount), 0) into v_subtotal from public.sale_items where sale_id = p_sale_id;

  update public.sales
     set courtesy_reason = v_reason, subtotal = v_subtotal, discount_amount = v_subtotal
   where id = p_sale_id;

  -- estoque, custo e auditoria como em qualquer venda; total zero
  perform public.complete_sale(p_sale_id);

  update public.sales
     set status = 'courtesy', payment_status = 'paid'
   where id = p_sale_id
  returning * into v_sale;

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_sale.company_id, v_user_id, 'sale', p_sale_id, 'sale.courtesy',
    jsonb_build_object('reason', v_reason, 'table_value', v_subtotal));

  return v_sale;
end;
$function$;
revoke all on function public.complete_sale_as_courtesy(uuid, text) from public, anon;
grant execute on function public.complete_sale_as_courtesy(uuid, text) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.handle_sale_status_change_for_loyalty()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- cortesia (courtesy_reason preenchido antes de concluir) não gera pontos
  if new.status = 'completed' and old.status = 'draft' and new.courtesy_reason is null then
    perform public.grant_loyalty_points_for_sale(new.id);
  elsif new.status = 'cancelled' and old.status = 'completed' then
    perform public.reverse_loyalty_points_for_sale(new.id);
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_sale(p_sale_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS sales
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_sale public.sales;
  v_role public.company_role;
  v_item record;
  v_payment record;
  v_stock_before numeric(12,3);
  v_stock_after numeric(12,3);
begin
  if public.current_profile_user_id() is null then raise exception 'Usuário não autenticado.'; end if;

  select * into v_sale from public.sales where id=p_sale_id for update;
  if v_sale is null then raise exception 'Venda não encontrada.'; end if;

  select cm.role into v_role
  from public.company_members cm
  where cm.company_id=v_sale.company_id and cm.user_id=public.current_profile_user_id();

  if v_role is null then raise exception 'Você não tem acesso a esta venda.'; end if;
  if v_role='employee' and v_sale.user_id<>public.current_profile_user_id() then
    raise exception 'Você só pode cancelar vendas registradas por você.';
  end if;
  if v_sale.status not in ('completed','courtesy') then
    raise exception 'Apenas vendas concluídas podem ser canceladas.';
  end if;

  for v_item in
    select * from public.sale_items
    where sale_id=p_sale_id and item_type='product'
    order by product_id,id
  loop
    select stock_quantity into v_stock_before
    from public.products
    where id=v_item.product_id and company_id=v_sale.company_id
    for update;

    if not found then
      raise exception 'Produto do item "%" não encontrado para restaurar estoque.',v_item.description;
    end if;

    update public.products
    set stock_quantity=stock_quantity+v_item.quantity
    where id=v_item.product_id
    returning stock_quantity into v_stock_after;

    v_stock_before:=v_stock_after-v_item.quantity;

    insert into public.stock_movements(
      company_id,product_id,direction,quantity,stock_before,stock_after,
      reason,source,reference_id,created_by
    )
    values(
      v_sale.company_id,v_item.product_id,'in',v_item.quantity,
      v_stock_before,v_stock_after,'sale_cancelled','sale_cancellation',p_sale_id,public.current_profile_user_id()
    );

    insert into public.audit_logs(
      company_id,actor_user_id,entity_type,entity_id,action,metadata
    )
    values(
      v_sale.company_id,public.current_profile_user_id(),'sale',p_sale_id,'sale.stock_adjusted',
      jsonb_build_object(
        'product_id',v_item.product_id,
        'quantity',v_item.quantity,
        'stock_before',v_stock_before,
        'stock_after',v_stock_after,
        'reason','sale_cancelled'
      )
    );
  end loop;

  -- Estorno dos pagamentos já recebidos. O trigger sale_payments_create_financial_entry
  -- gera o lançamento "Estorno de pagamento"; a saída no caixa é do gatilho sale_payments_create_cash_movement.
  for v_payment in
    select * from public.sale_payments
    where sale_id=p_sale_id and status='paid'
    order by created_at,id
  loop
    update public.sale_payments set status='refunded' where id=v_payment.id;

  end loop;

  update public.sales
  set status='cancelled',cancelled_at=now(),cancelled_by=public.current_profile_user_id(),cancelled_reason=p_reason
  where id=p_sale_id
  returning * into v_sale;

  insert into public.audit_logs(
    company_id,actor_user_id,entity_type,entity_id,action,metadata
  )
  values(
    v_sale.company_id,public.current_profile_user_id(),'sale',p_sale_id,'sale.cancelled',
    jsonb_build_object('reason',p_reason)
  );

  return v_sale;
end;
$function$;

drop function if exists public.complete_appointment(uuid, public.sale_payment_method, numeric);
CREATE OR REPLACE FUNCTION public.complete_appointment(p_appointment_id uuid, p_method sale_payment_method DEFAULT NULL::sale_payment_method, p_amount numeric DEFAULT NULL::numeric, p_courtesy_reason text DEFAULT NULL::text)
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

  if p_courtesy_reason is null then
    v_sale := public.complete_sale(v_sale.id);
  else
    v_sale := public.complete_sale_as_courtesy(v_sale.id, p_courtesy_reason);
  end if;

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
revoke all on function public.complete_appointment(uuid, public.sale_payment_method, numeric, text) from public, anon;
grant execute on function public.complete_appointment(uuid, public.sale_payment_method, numeric, text) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.report_summary(p_company_id uuid, p_from timestamp with time zone, p_to timestamp with time zone, p_appointments_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with limites as (
    -- datas-calendário de São Paulo: do período e de hoje
    select (p_from at time zone 'America/Sao_Paulo')::date as de,
           (p_to at time zone 'America/Sao_Paulo')::date as ate,
           (now() at time zone 'America/Sao_Paulo')::date as hoje
  ),
  vendas as (
    select s.id, s.total_amount, s.total_cost, (s.completed_at at time zone 'America/Sao_Paulo')::date as dia
      from public.sales s
     where s.company_id = p_company_id and s.status = 'completed' and s.completed_at >= p_from and s.completed_at <= p_to
  ),
  cortesias as (
    -- fora da receita: só quantidade e valor de tabela
    select s.subtotal from public.sales s
     where s.company_id = p_company_id and s.status = 'courtesy' and s.completed_at >= p_from and s.completed_at <= p_to
  ),
  dias as (
    select dia, sum(total_amount) as valor from vendas group by dia
  ),
  itens as (
    select i.item_type, i.description, sum(i.quantity) as quantidade, sum(i.total_amount) as faturamento
      from public.sale_items i
      join vendas v on v.id = i.sale_id
     where i.company_id = p_company_id
     group by i.item_type, i.description
  ),
  lancamentos as (
    select f.direction, f.source_type, f.method, f.amount
      from public.financial_entries f, limites l
     where f.company_id = p_company_id and f.status = 'posted' and f.occurred_on between l.de and l.ate
  ),
  recebimentos as (
    select method,
           coalesce(sum(amount) filter (where source_type = 'sale_payment'), 0) as recebido,
           coalesce(sum(amount) filter (where source_type = 'sale_payment_refund'), 0) as estornado
      from lancamentos
     where source_type in ('sale_payment', 'sale_payment_refund')
     group by method
  ),
  totais as (
    select direction, source_type, sum(amount) as amount from lancamentos group by direction, source_type
  ),
  a_receber as (
    select (s.sold_at at time zone 'America/Sao_Paulo')::date as dia,
           greatest(0, s.total_amount - coalesce((
             select sum(p.amount) from public.sale_payments p
              where p.sale_id = s.id and p.company_id = p_company_id and p.status = 'paid'), 0)) as saldo
      from public.sales s
     where s.company_id = p_company_id and s.status = 'completed' and s.payment_status = 'pending'
  ),
  a_pagar as (
    select a.due_date, greatest(0, a.amount - coalesce(a.paid_amount, 0)) as saldo
      from public.accounts_payable a
     where a.company_id = p_company_id and a.status in ('open', 'partial')
  ),
  agenda as (
    select a.status::text as situacao, count(*) as total
      from public.appointments a
     where a.company_id = p_company_id and a.starts_at >= p_from and a.starts_at <= p_appointments_to
     group by a.status
  )
  select jsonb_build_object(
    'revenue', (select coalesce(sum(total_amount), 0) from vendas),
    'cost_of_goods', (select coalesce(sum(total_cost), 0) from vendas),
    'completed_sales', (select count(*) from vendas),
    'courtesy_count', (select count(*) from cortesias),
    'courtesy_value', (select coalesce(sum(subtotal), 0) from cortesias),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('date', dia, 'value', valor) order by dia), '[]'::jsonb) from dias),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'item_type', item_type, 'description', description, 'quantity', quantidade, 'revenue', faturamento)
                order by faturamento desc, description), '[]'::jsonb) from itens),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object(
                   'method', method, 'received', recebido, 'refunded', estornado)
                   order by recebido - estornado desc), '[]'::jsonb) from recebimentos),
    'entries', (select coalesce(jsonb_agg(jsonb_build_object(
                  'direction', direction, 'source_type', source_type, 'amount', amount)), '[]'::jsonb) from totais),
    'receivable', (select coalesce(sum(saldo), 0) from a_receber),
    'receivable_overdue', (select count(*) from a_receber r, limites l where r.saldo > 0 and r.dia < l.hoje),
    'payable', (select coalesce(sum(saldo), 0) from a_pagar),
    'payable_overdue', (select count(*) from a_pagar p, limites l where p.saldo > 0 and p.due_date < l.hoje),
    'appointments', (select coalesce(jsonb_object_agg(situacao, total), '{}'::jsonb) from agenda)
  );
$function$;

notify pgrst, 'reload schema';
commit;
