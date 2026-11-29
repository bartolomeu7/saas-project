-- Vários serviços e produtos no mesmo agendamento (comanda).
--  * O agendamento continua guardando o PRIMEIRO serviço, o preço TOTAL e a duração TOTAL: o que já existe segue valendo.
--  * Agendamento sem itens (todos os anteriores, e os criados por um serviço só) conclui exatamente como antes.
--  * Duração = soma dos serviços (produto não conta), podendo ser informada. Preço = soma dos itens.
--  * Estoque só baixa ao concluir (a venda é concluída pela mesma complete_sale de sempre).
-- Rollback: supabase/rollback/20261128230000_agendamento_itens.down.sql
begin;

create table public.appointment_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  item_type public.sale_item_type not null,
  -- sem "on delete restrict": barra apagar o que está em uso, sem travar a exclusão em cascata da empresa
  service_id uuid references public.services(id),
  product_id uuid references public.products(id),
  description text not null check (char_length(description) between 1 and 200),
  quantity numeric(12, 3) not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  -- minutos somados por esta linha (já multiplicados pela quantidade); produto é sempre 0
  duration_minutes integer not null default 0 check (duration_minutes >= 0),
  position smallint not null check (position >= 1),
  created_at timestamptz not null default now(),
  unique (appointment_id, position),
  constraint appointment_items_type_consistency check (
    (item_type = 'service' and service_id is not null and product_id is null)
    or (item_type = 'product' and product_id is not null and service_id is null)
  )
);
create index appointment_items_company_id_idx on public.appointment_items (company_id);
create index appointment_items_service_id_idx on public.appointment_items (service_id);
create index appointment_items_product_id_idx on public.appointment_items (product_id);

alter table public.appointment_items enable row level security;

create policy appointment_items_select_members on public.appointment_items
  for select to authenticated
  using (company_id in (
    select cm.company_id from public.company_members cm
     where cm.user_id = (select public.current_profile_user_id())
  ));

-- gravar só pelas funções abaixo
revoke all on public.appointment_items from public, anon, authenticated;
grant select on public.appointment_items to authenticated;
grant all on public.appointment_items to service_role;

-- Confere os itens pedidos e devolve a lista pronta com os totais. Interna: só as funções abaixo chamam.
-- p_current: atendimento que está sendo editado (o que já está nele continua aceito mesmo que tenha sido desativado).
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

revoke all on function public.appointment_items_prepare(uuid, uuid, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.appointment_items_store(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.create_appointment_with_items(uuid, uuid, timestamptz, jsonb, integer, text) from public, anon;
revoke all on function public.set_appointment_items(uuid, jsonb, integer) from public, anon;
grant execute on function public.create_appointment_with_items(uuid, uuid, timestamptz, jsonb, integer, text) to authenticated, service_role;
grant execute on function public.set_appointment_items(uuid, jsonb, integer) to authenticated, service_role;

commit;
