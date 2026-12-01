-- Pacotes de sessões (etapa 5 do plano do vídeo do concorrente). Regras P1–P8 aprovadas em 29/11/2026.
--  * Modelo de pacote: serviços com número de sessões, preço total e validade opcional (só serviços).
--  * Vender o pacote é uma venda comum (caixa, a receber, pontos): uma linha por serviço, preço total dividido na
--    proporção da tabela. O cliente passa a ter um saldo de sessões por serviço.
--  * Agendar uma sessão = uma linha do atendimento ligada ao saldo (preço 0). O saldo é CALCULADO pelos atendimentos
--    (usadas e reservadas); a linha do saldo é travada ao reservar, para duas pessoas não levarem a última sessão.
--  * Concluir só com sessões de pacote termina sem venda; com extras, a venda leva só os extras.
--  * Cancelar o atendimento devolve a sessão; falta só desconta se a pessoa marcar. Vencido ou encerrado não aceita novo agendamento.
--  * Comissão: por sessão feita, para quem atendeu, sobre linha ÷ sessões, e só com o pacote quitado.
-- Rollback: supabase/rollback/20261129150000_pacotes_sessoes.down.sql
begin;

-- ---------------------------------------------------------------- tabelas
create table public.service_packages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  price numeric(12, 2) not null check (price >= 0),
  validity_days integer check (validity_days between 1 and 3650),
  status public.service_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_packages_company_id_idx on public.service_packages (company_id);

create table public.service_package_items (
  package_id uuid not null references public.service_packages(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  -- sem "on delete restrict": barra apagar o que está em uso, sem travar a exclusão em cascata da empresa
  service_id uuid not null references public.services(id),
  sessions integer not null check (sessions between 1 and 99),
  position smallint not null check (position >= 1),
  primary key (package_id, service_id)
);
create index service_package_items_company_id_idx on public.service_package_items (company_id);
create index service_package_items_service_id_idx on public.service_package_items (service_id);

create table public.customer_packages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  customer_id uuid not null references public.customers(id),
  package_id uuid references public.service_packages(id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  sale_id uuid not null references public.sales(id),
  price numeric(12, 2) not null check (price >= 0),
  expires_on date,
  status text not null default 'active' check (status in ('active', 'closed', 'cancelled')),
  closed_reason text,
  closed_by uuid references public.profiles(user_id) on delete set null,
  closed_at timestamptz,
  created_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now()
);
create index customer_packages_company_id_idx on public.customer_packages (company_id);
create index customer_packages_customer_id_idx on public.customer_packages (customer_id);
create index customer_packages_package_id_idx on public.customer_packages (package_id);
create index customer_packages_sale_id_idx on public.customer_packages (sale_id);
create index customer_packages_closed_by_idx on public.customer_packages (closed_by);
create index customer_packages_created_by_idx on public.customer_packages (created_by);

create table public.customer_package_credits (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  customer_package_id uuid not null references public.customer_packages(id) on delete cascade,
  service_id uuid not null references public.services(id),
  sale_item_id uuid not null unique references public.sale_items(id),
  sessions integer not null check (sessions between 1 and 99),
  -- valor da linha na venda; cada sessão vale linha ÷ sessões
  line_total numeric(12, 2) not null check (line_total >= 0)
);
create index customer_package_credits_company_id_idx on public.customer_package_credits (company_id);
create index customer_package_credits_package_idx on public.customer_package_credits (customer_package_id);
create index customer_package_credits_service_id_idx on public.customer_package_credits (service_id);

alter table public.appointment_items
  add column package_credit_id uuid references public.customer_package_credits(id),
  add column package_charged boolean not null default false,
  add constraint appointment_items_package_service check (package_credit_id is null or (item_type = 'service' and quantity = 1)),
  add constraint appointment_items_package_charged check (not package_charged or package_credit_id is not null);
create index appointment_items_package_credit_id_idx on public.appointment_items (package_credit_id);

alter table public.service_packages enable row level security;
alter table public.service_package_items enable row level security;
alter table public.customer_packages enable row level security;
alter table public.customer_package_credits enable row level security;

create policy service_packages_select_members on public.service_packages
  for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));
create policy service_package_items_select_members on public.service_package_items
  for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));
create policy customer_packages_select_members on public.customer_packages
  for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));
create policy customer_package_credits_select_members on public.customer_package_credits
  for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));

-- gravar só pelas funções abaixo
revoke all on public.service_packages, public.service_package_items, public.customer_packages, public.customer_package_credits
  from public, anon, authenticated;
grant select on public.service_packages, public.service_package_items, public.customer_packages, public.customer_package_credits to authenticated;
grant all on public.service_packages, public.service_package_items, public.customer_packages, public.customer_package_credits to service_role;

-- ---------------------------------------------------------------- saldo
-- Sessões usadas (atendimento concluído, ou falta marcada para descontar) e reservadas (agendado ou confirmado).
-- p_except: atendimento que está sendo editado (as linhas dele estão sendo trocadas).
create or replace function public.package_credit_usage(p_credit uuid, p_except uuid default null, out used integer, out reserved integer)
language sql
stable
set search_path to ''
as $function$
  select (count(*) filter (where a.status = 'completed' or (a.status = 'no_show' and i.package_charged)))::integer,
         (count(*) filter (where a.status in ('scheduled', 'confirmed')))::integer
    from public.appointment_items i
    join public.appointments a on a.id = i.appointment_id
   where i.package_credit_id = p_credit and (p_except is null or i.appointment_id <> p_except)
$function$;

create view public.customer_package_credit_balances with (security_invoker = true) as
select k.id as credit_id, k.company_id, k.customer_package_id, k.service_id, k.sessions,
       u.used, u.reserved, k.sessions - u.used - u.reserved as remaining
  from public.customer_package_credits k
 cross join lateral public.package_credit_usage(k.id) u;

revoke all on public.customer_package_credit_balances from public, anon, authenticated;
grant select on public.customer_package_credit_balances to authenticated, service_role;

-- ---------------------------------------------------------------- itens do atendimento com sessão de pacote
drop function public.appointment_items_prepare(uuid, uuid, jsonb, uuid);

-- Igual à anterior, mais a linha com "package_credit_id" (sessão do pacote: preço 0, quantidade 1, saldo conferido).
create or replace function public.appointment_items_prepare(
  p_company_id uuid,
  p_professional_id uuid,
  p_items jsonb,
  p_current uuid default null,
  p_customer_id uuid default null,
  p_starts_at timestamptz default null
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
  v_credit record;
  v_credit_id uuid;
  v_claims jsonb := '{}'::jsonb;
  v_claimed int;
  v_usage record;
  v_list jsonb := '[]'::jsonb;
  v_total numeric := 0;
  v_duration int := 0;
  v_main uuid;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Informe os itens do atendimento.';
  end if;
  if jsonb_array_length(p_items) > 20 then raise exception 'Um atendimento aceita no máximo 20 itens.'; end if;

  -- trava os saldos citados, sempre na mesma ordem, para duas reservas não levarem a última sessão
  perform 1 from public.customer_package_credits k
   where k.company_id = p_company_id and k.id in (
     select (e ->> 'package_credit_id')::uuid from jsonb_array_elements(p_items) e
      where (e ->> 'package_credit_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
   order by k.id for update;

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

    v_credit_id := null;
    v_text := nullif(v_item ->> 'package_credit_id', '');
    if v_text is not null then
      if v_type <> 'service' or v_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'Item inválido.';
      end if;
      v_credit_id := v_text::uuid;
      if v_quantity <> 1 then raise exception 'Sessão de pacote: quantidade 1.'; end if;
      if p_customer_id is null then raise exception 'Escolha o cliente para usar o pacote.'; end if;
      select k.service_id, k.sessions, cp.customer_id, cp.status, cp.expires_on into v_credit
        from public.customer_package_credits k
        join public.customer_packages cp on cp.id = k.customer_package_id
       where k.id = v_credit_id and k.company_id = p_company_id;
      if not found then raise exception 'Pacote não encontrado.'; end if;
      if v_credit.customer_id <> p_customer_id then raise exception 'Este pacote é de outro cliente.'; end if;
      if v_credit.status <> 'active' then raise exception 'Este pacote está encerrado.'; end if;
      if v_credit.service_id <> v_ref then raise exception 'A sessão do pacote é de outro serviço.'; end if;
      if v_credit.expires_on is not null
         and (p_starts_at is null or (p_starts_at at time zone 'America/Sao_Paulo')::date > v_credit.expires_on) then
        raise exception 'Pacote vencido para esta data.';
      end if;
      v_claimed := coalesce((v_claims ->> v_credit_id::text)::int, 0) + 1;
      v_claims := v_claims || jsonb_build_object(v_credit_id::text, v_claimed);
      select u.used, u.reserved into v_usage from public.package_credit_usage(v_credit_id, p_current) u;
      if v_credit.sessions - v_usage.used - v_usage.reserved < v_claimed then
        raise exception 'Este pacote não tem mais sessões disponíveis.';
      end if;
    end if;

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
      -- sessão de pacote já foi paga na venda do pacote
      v_price := case when v_credit_id is not null then 0 else coalesce(v_price, v_link.price_override, v_service.sale_price) end;
      v_minutes := coalesce(v_link.duration_override_minutes, v_service.duration_minutes, 0) * v_quantity::int;
      v_duration := v_duration + v_minutes;
      v_main := coalesce(v_main, v_ref);
      v_list := v_list || (jsonb_build_object('type', v_type, 'service_id', v_ref, 'description', v_service.name,
                  'quantity', v_quantity, 'unit_price', v_price, 'duration', v_minutes, 'position', v_position)
                  || case when v_credit_id is null then '{}'::jsonb else jsonb_build_object('package_credit_id', v_credit_id) end);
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
    (company_id, appointment_id, item_type, service_id, product_id, description, quantity, unit_price, duration_minutes, position, package_credit_id)
  select p_company_id, p_appointment_id, (e ->> 'type')::public.sale_item_type, (e ->> 'service_id')::uuid, (e ->> 'product_id')::uuid,
         e ->> 'description', (e ->> 'quantity')::numeric, (e ->> 'unit_price')::numeric, (e ->> 'duration')::int, (e ->> 'position')::smallint,
         (e ->> 'package_credit_id')::uuid
    from jsonb_array_elements(p_items) e;
$function$;

-- Igual às anteriores; a única diferença é passar cliente e horário para a conferência do pacote.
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

  v_prepared := public.appointment_items_prepare(v_company_id, p_professional_id, p_items, null, p_customer_id, p_starts_at);
  v_duration := coalesce(p_duration_minutes, (v_prepared ->> 'duration')::int);
  if v_duration <= 0 or v_duration > 1440 then raise exception 'Informe a duração do atendimento (de 1 a 1440 minutos).'; end if;

  v_row := public.create_appointment(p_customer_id, (v_prepared ->> 'main_service_id')::uuid, p_professional_id, p_starts_at,
                                     v_duration, (v_prepared ->> 'total')::numeric, p_notes);
  perform public.appointment_items_store(v_company_id, v_row.id, v_prepared -> 'items');
  return v_row;
end
$function$;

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

  v_prepared := public.appointment_items_prepare(v_company_id, v_row.professional_id, p_items, v_row.id, v_row.customer_id, v_row.starts_at);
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

-- Igual à anterior, exceto: sessões de pacote não entram na venda; sem nenhum outro item, o atendimento termina sem venda.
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

-- ---------------------------------------------------------------- modelos de pacote (dono e administrador)
create or replace function public.save_service_package(
  p_id uuid,
  p_name text,
  p_price numeric,
  p_validity_days integer,
  p_items jsonb,
  p_status public.service_status default 'active'
)
returns public.service_packages
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_name text := btrim(coalesce(p_name, ''));
  v_row public.service_packages;
  v_item jsonb;
  v_position int;
  v_service_id uuid;
  v_sessions int;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_company_id is null then raise exception 'Nenhuma empresa encontrada.'; end if;
  if v_role not in ('owner', 'admin') then raise exception 'Apenas dono ou administrador podem criar pacotes.'; end if;

  if char_length(v_name) not between 1 and 120 then raise exception 'Informe o nome do pacote (até 120 letras).'; end if;
  if p_price is null or p_price < 0 or p_price > 999999999.99 or p_price <> round(p_price, 2) then raise exception 'Preço inválido.'; end if;
  if p_validity_days is not null and p_validity_days not between 1 and 3650 then raise exception 'Validade: de 1 a 3650 dias, ou em branco.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'Inclua de 1 a 20 serviços no pacote.';
  end if;

  if p_id is null then
    insert into public.service_packages (company_id, name, price, validity_days, status)
    values (v_company_id, v_name, p_price, p_validity_days, p_status)
    returning * into v_row;
  else
    update public.service_packages set name = v_name, price = p_price, validity_days = p_validity_days, status = p_status, updated_at = now()
     where id = p_id and company_id = v_company_id
    returning * into v_row;
    if not found then raise exception 'Pacote não encontrado.'; end if;
    delete from public.service_package_items where package_id = v_row.id;
  end if;

  for v_item, v_position in select e.value, e.ordinality::int from jsonb_array_elements(p_items) with ordinality e loop
    if jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item ->> 'service_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(v_item ->> 'sessions', '') !~ '^[0-9]{1,3}$' then
      raise exception 'Serviço do pacote inválido.';
    end if;
    v_service_id := (v_item ->> 'service_id')::uuid;
    v_sessions := (v_item ->> 'sessions')::int;
    if v_sessions not between 1 and 99 then raise exception 'Sessões: de 1 a 99 por serviço.'; end if;
    if not exists (select 1 from public.services s where s.id = v_service_id and s.company_id = v_company_id and s.status = 'active') then
      raise exception 'Serviço ativo não encontrado.';
    end if;
    if exists (select 1 from public.service_package_items i where i.package_id = v_row.id and i.service_id = v_service_id) then
      raise exception 'Serviço repetido no pacote.';
    end if;
    insert into public.service_package_items (package_id, company_id, service_id, sessions, position)
    values (v_row.id, v_company_id, v_service_id, v_sessions, v_position);
  end loop;

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company_id, v_user_id, 'service_package', v_row.id, case when p_id is null then 'package.created' else 'package.updated' end,
          jsonb_build_object('name', v_row.name, 'price', v_row.price, 'services', jsonb_array_length(p_items)));
  return v_row;
end
$function$;

-- ---------------------------------------------------------------- vender o pacote (toda a equipe)
create or replace function public.sell_customer_package(
  p_customer_id uuid,
  p_package_id uuid,
  p_price numeric default null,
  p_method public.sale_payment_method default null,
  p_amount numeric default null,
  p_notes text default null
)
returns public.customer_packages
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_pkg public.service_packages;
  v_sale public.sales;
  v_row public.customer_packages;
  v_price numeric(12, 2);
  v_weight numeric;
  v_remaining numeric(12, 2);
  v_share numeric(12, 2);
  v_line record;
  v_last int;
  v_item_id uuid;
  v_amount numeric(12, 2);
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_company_id is null then raise exception 'Nenhuma empresa encontrada.'; end if;
  if v_role not in ('owner', 'admin', 'employee') then raise exception 'Acesso negado.'; end if;

  select * into v_pkg from public.service_packages p where p.id = p_package_id and p.company_id = v_company_id and p.status = 'active';
  if not found then raise exception 'Pacote ativo não encontrado.'; end if;
  if not exists (select 1 from public.customers c where c.id = p_customer_id and c.company_id = v_company_id and c.status = 'active') then
    raise exception 'Cliente inválido para esta empresa.';
  end if;
  v_price := round(coalesce(p_price, v_pkg.price), 2);
  if v_price < 0 or v_price > 999999999.99 then raise exception 'Preço inválido.'; end if;
  if p_method is null and p_amount is not null then raise exception 'Informe a forma de pagamento.'; end if;
  if exists (select 1 from public.service_package_items i join public.services s on s.id = i.service_id
              where i.package_id = v_pkg.id and s.status <> 'active') then
    raise exception 'Um serviço do pacote está inativo. Edite o pacote antes de vender.';
  end if;

  -- peso de cada linha: valor de tabela × sessões (sem preço de tabela, só as sessões)
  select coalesce(nullif(sum(s.sale_price * i.sessions), 0), sum(i.sessions)), count(*)
    into v_weight, v_last
    from public.service_package_items i join public.services s on s.id = i.service_id where i.package_id = v_pkg.id;
  if v_last = 0 then raise exception 'O pacote não tem serviços.'; end if;

  insert into public.sales (company_id, customer_id, user_id, notes)
  values (v_company_id, p_customer_id, v_user_id, left(coalesce(nullif(btrim(p_notes), ''), 'Pacote: ' || v_pkg.name), 500))
  returning * into v_sale;

  insert into public.customer_packages (company_id, customer_id, package_id, name, sale_id, price, expires_on, created_by)
  values (v_company_id, p_customer_id, v_pkg.id, v_pkg.name, v_sale.id, v_price,
          case when v_pkg.validity_days is null then null else public.today_sao_paulo() + v_pkg.validity_days end, v_user_id)
  returning * into v_row;

  v_remaining := v_price;
  for v_line in
    select i.service_id, i.sessions, s.name, s.cost_price,
           case when (select coalesce(sum(s2.sale_price * i2.sessions), 0) from public.service_package_items i2
                       join public.services s2 on s2.id = i2.service_id where i2.package_id = v_pkg.id) > 0
                then s.sale_price * i.sessions else i.sessions end as weight,
           row_number() over (order by i.position) as n
      from public.service_package_items i join public.services s on s.id = i.service_id
     where i.package_id = v_pkg.id
     order by i.position
  loop
    -- a última linha leva os centavos que sobrarem: a soma das linhas é sempre o preço do pacote
    v_share := case when v_line.n = v_last then v_remaining else least(round(v_price * v_line.weight / v_weight, 2), v_remaining) end;
    v_remaining := v_remaining - v_share;
    insert into public.sale_items (company_id, sale_id, item_type, service_id, description, quantity, unit_price, unit_cost,
                                   discount_amount, subtotal, total_amount)
    values (v_company_id, v_sale.id, 'service', v_line.service_id,
            left('Pacote ' || v_pkg.name || ' — ' || v_line.name || ' (' || v_line.sessions || ' sessões)', 200),
            1, v_share, coalesce(v_line.cost_price, 0) * v_line.sessions, 0, v_share, v_share)
    returning id into v_item_id;
    insert into public.customer_package_credits (company_id, customer_package_id, service_id, sale_item_id, sessions, line_total)
    values (v_company_id, v_row.id, v_line.service_id, v_item_id, v_line.sessions, v_share);
  end loop;

  v_sale := public.complete_sale(v_sale.id);
  if p_method is not null and v_sale.total_amount > 0 then
    v_amount := round(coalesce(p_amount, v_sale.total_amount), 2);
    perform public.add_sale_payment(v_sale.id, p_method, v_amount, null);
  end if;

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company_id, v_user_id, 'customer_package', v_row.id, 'package.sold',
          jsonb_build_object('sale_id', v_sale.id, 'customer_id', p_customer_id, 'price', v_price, 'method', p_method));
  return v_row;
end
$function$;

-- ---------------------------------------------------------------- prorrogar, encerrar, estornar, descontar falta
create or replace function public.extend_customer_package(p_customer_package_id uuid, p_expires_on date)
returns public.customer_packages
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_row public.customer_packages;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_role is null or v_role not in ('owner', 'admin') then raise exception 'Apenas dono ou administrador podem prorrogar o pacote.'; end if;
  if p_expires_on is null or p_expires_on < public.today_sao_paulo() or p_expires_on > public.today_sao_paulo() + 3650 then
    raise exception 'Informe uma data de validade futura.';
  end if;
  select * into v_row from public.customer_packages where id = p_customer_package_id and company_id = v_company_id for update;
  if not found then raise exception 'Pacote não encontrado.'; end if;
  if v_row.status <> 'active' then raise exception 'Este pacote está encerrado.'; end if;
  update public.customer_packages set expires_on = p_expires_on where id = v_row.id returning * into v_row;
  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company_id, v_user_id, 'customer_package', v_row.id, 'package.extended', jsonb_build_object('expires_on', p_expires_on));
  return v_row;
end
$function$;

create or replace function public.close_customer_package(p_customer_package_id uuid, p_reason text default null)
returns public.customer_packages
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_row public.customer_packages;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_role is null or v_role not in ('owner', 'admin') then raise exception 'Apenas dono ou administrador podem encerrar o pacote.'; end if;
  select * into v_row from public.customer_packages where id = p_customer_package_id and company_id = v_company_id for update;
  if not found then raise exception 'Pacote não encontrado.'; end if;
  if v_row.status <> 'active' then raise exception 'Este pacote já está encerrado.'; end if;
  if exists (select 1 from public.appointment_items i
               join public.customer_package_credits k on k.id = i.package_credit_id
               join public.appointments a on a.id = i.appointment_id
              where k.customer_package_id = v_row.id and a.status in ('scheduled', 'confirmed')) then
    raise exception 'Cancele ou conclua os agendamentos deste pacote antes de encerrar.';
  end if;
  update public.customer_packages
     set status = 'closed', closed_at = now(), closed_by = v_user_id, closed_reason = left(nullif(btrim(coalesce(p_reason, '')), ''), 300)
   where id = v_row.id returning * into v_row;
  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company_id, v_user_id, 'customer_package', v_row.id, 'package.closed', jsonb_build_object('reason', v_row.closed_reason));
  return v_row;
end
$function$;

-- Estorna uma sessão concluída sem venda: o atendimento volta a agendado e a sessão volta a ser reservada.
-- (Atendimento com venda de extras: cancelar a venda já reabre o atendimento.)
create or replace function public.reopen_package_session(p_appointment_id uuid)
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
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_role is null or v_role not in ('owner', 'admin') then raise exception 'Apenas dono ou administrador podem estornar a sessão.'; end if;
  select * into v_row from public.appointments a where a.id = p_appointment_id and a.company_id = v_company_id for update;
  if not found then raise exception 'Agendamento não encontrado.'; end if;
  if v_row.status <> 'completed' or v_row.sale_id is not null
     or not exists (select 1 from public.appointment_items i where i.appointment_id = v_row.id and i.package_credit_id is not null) then
    raise exception 'Só um atendimento concluído apenas com sessão de pacote pode ser estornado aqui.';
  end if;
  if exists (select 1 from public.appointment_items i
               join public.customer_package_credits k on k.id = i.package_credit_id
               join public.customer_packages cp on cp.id = k.customer_package_id
              where i.appointment_id = v_row.id and cp.status <> 'active') then
    raise exception 'O pacote foi encerrado: a sessão não pode voltar a ser agendada.';
  end if;
  update public.appointments set status = 'scheduled', cancellation_reason = null where id = v_row.id returning * into v_row;
  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company_id, v_user_id, 'appointment', v_row.id, 'appointment.package_session_reopened', '{}'::jsonb);
  return v_row;
end
$function$;

-- Falta do cliente: por padrão a sessão NÃO é descontada; quem atende pode escolher descontar (ou voltar atrás).
create or replace function public.charge_package_session(p_appointment_id uuid, p_charge boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_row public.appointments;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_role is null or v_role not in ('owner', 'admin', 'employee') then raise exception 'Acesso negado.'; end if;
  select * into v_row from public.appointments a where a.id = p_appointment_id and a.company_id = v_company_id for update;
  if not found then raise exception 'Agendamento não encontrado.'; end if;
  if v_row.status <> 'no_show' then raise exception 'Só uma falta pode descontar a sessão.'; end if;
  if not exists (select 1 from public.appointment_items i where i.appointment_id = v_row.id and i.package_credit_id is not null) then
    raise exception 'Este atendimento não usa sessão de pacote.';
  end if;
  update public.appointment_items set package_charged = coalesce(p_charge, false)
   where appointment_id = v_row.id and package_credit_id is not null;
  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company_id, v_user_id, 'appointment', v_row.id, 'appointment.package_charge_set', jsonb_build_object('charge', coalesce(p_charge, false)));
end
$function$;

-- ---------------------------------------------------------------- cancelar a venda do pacote
-- Sem sessão usada nem agendada: o pacote é anulado junto. Com sessão: a venda não pode ser cancelada.
create or replace function public.customer_package_guard_sale_cancel()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_pkg record;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    for v_pkg in select cp.id from public.customer_packages cp where cp.sale_id = new.id and cp.status <> 'cancelled' loop
      if exists (select 1 from public.appointment_items i
                   join public.customer_package_credits k on k.id = i.package_credit_id
                   join public.appointments a on a.id = i.appointment_id
                  where k.customer_package_id = v_pkg.id
                    and (a.status in ('scheduled', 'confirmed', 'completed') or (a.status = 'no_show' and i.package_charged))) then
        raise exception 'Este pacote já tem sessões usadas ou agendadas. Cancele os atendimentos ou encerre o saldo.';
      end if;
      update public.customer_packages set status = 'cancelled', closed_at = now(), closed_reason = 'Venda cancelada' where id = v_pkg.id;
    end loop;
  end if;
  return new;
end
$function$;

drop trigger if exists customer_package_guard_sale_cancel on public.sales;
create trigger customer_package_guard_sale_cancel
  before update of status on public.sales
  for each row execute function public.customer_package_guard_sale_cancel();

-- ---------------------------------------------------------------- comissão
-- Igual à anterior, exceto: a linha do pacote na venda não conta; cada sessão feita conta pelo valor da linha ÷ sessões,
-- para quem atendeu, com o pacote quitado (data = a mais recente entre o atendimento e o último pagamento).
create or replace function public.report_commission(p_company_id uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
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
           coalesce(m.professional_id, ag.professional_id) as profissional_id,
           'sale'::text as tipo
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
       -- a venda do pacote não gera comissão: ela vem das sessões feitas
       and not exists (select 1 from public.customer_package_credits k where k.sale_item_id = i.id)
  ),
  sessoes as (
    select i.id as item_id, cp.sale_id as venda_id, i.description || ' (pacote)' as description,
           (v.payment_status = 'paid') as recebida,
           case when v.payment_status = 'paid' then greatest(d.dia, r.em) else d.dia end as data,
           round(k.line_total / k.sessions, 2) as base,
           null::uuid as escolhido, a.professional_id as profissional_id, 'session'::text as tipo
      from public.appointment_items i
      join public.appointments a on a.id = i.appointment_id and a.company_id = p_company_id
      join public.customer_package_credits k on k.id = i.package_credit_id
      join public.customer_packages cp on cp.id = k.customer_package_id
      join public.sales v on v.id = cp.sale_id and v.status = 'completed'
      cross join limites l
      cross join lateral (select (a.starts_at at time zone 'America/Sao_Paulo')::date as dia) d
      left join lateral (
        select (max(p.paid_at) at time zone 'America/Sao_Paulo')::date as em
          from public.sale_payments p where p.sale_id = v.id and p.company_id = p_company_id and p.status = 'paid'
      ) r on true
     where i.company_id = p_company_id
       and (a.status = 'completed' or (a.status = 'no_show' and i.package_charged))
       and (case when v.payment_status = 'paid' then greatest(d.dia, r.em) else d.dia end) between l.de and l.ate
  ),
  todos as (
    select * from servicos
    union all
    select * from sessoes
  ),
  calculo as (
    select s.*, p.display_name as nome, coalesce(t.percent, 0) as percentual,
           round(s.base * coalesce(t.percent, 0) / 100, 2) as comissao
      from todos s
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
        'percent', percentual, 'commission', comissao, 'kind', tipo)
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

-- ---------------------------------------------------------------- permissões das funções
revoke all on function public.appointment_items_prepare(uuid, uuid, jsonb, uuid, uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.customer_package_guard_sale_cancel() from public, anon, authenticated;
revoke all on function public.package_credit_usage(uuid, uuid) from public, anon;
grant execute on function public.package_credit_usage(uuid, uuid) to authenticated, service_role;
revoke all on function public.save_service_package(uuid, text, numeric, integer, jsonb, public.service_status) from public, anon;
revoke all on function public.sell_customer_package(uuid, uuid, numeric, public.sale_payment_method, numeric, text) from public, anon;
revoke all on function public.extend_customer_package(uuid, date) from public, anon;
revoke all on function public.close_customer_package(uuid, text) from public, anon;
revoke all on function public.reopen_package_session(uuid) from public, anon;
revoke all on function public.charge_package_session(uuid, boolean) from public, anon;
grant execute on function public.save_service_package(uuid, text, numeric, integer, jsonb, public.service_status) to authenticated, service_role;
grant execute on function public.sell_customer_package(uuid, uuid, numeric, public.sale_payment_method, numeric, text) to authenticated, service_role;
grant execute on function public.extend_customer_package(uuid, date) to authenticated, service_role;
grant execute on function public.close_customer_package(uuid, text) to authenticated, service_role;
grant execute on function public.reopen_package_session(uuid) to authenticated, service_role;
grant execute on function public.charge_package_session(uuid, boolean) to authenticated, service_role;

commit;
