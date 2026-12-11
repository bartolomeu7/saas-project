-- =============================================================================
-- Veículos do cliente (placa e modelo), para lava-rápido e estética automotiva.
-- Mesmo isolamento por empresa das outras tabelas; sem edição (remove e cadastra de novo).
-- Rollback: supabase/rollback/20261213000000_customer_vehicles.down.sql
-- =============================================================================
begin;

create table public.customer_vehicles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  plate text not null check (plate ~ '^[A-Z0-9]{5,8}$'),
  model text check (model is null or char_length(model) <= 60),
  created_at timestamptz not null default now(),
  constraint customer_vehicles_plate_unique unique (customer_id, plate)
);
create index customer_vehicles_company_plate_idx on public.customer_vehicles (company_id, plate);

alter table public.customer_vehicles enable row level security;

create policy customer_vehicles_select_members on public.customer_vehicles
  for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));

-- O cliente precisa ser da mesma empresa: a chave estrangeira sozinha não garante isso.
create policy customer_vehicles_insert_members on public.customer_vehicles
  for insert to authenticated
  with check (
    company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id()))
    and exists (select 1 from public.customers c where c.id = customer_vehicles.customer_id and c.company_id = customer_vehicles.company_id)
  );

create policy customer_vehicles_delete_members on public.customer_vehicles
  for delete to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));

revoke all on public.customer_vehicles from public, anon, authenticated;
grant select, insert, delete on public.customer_vehicles to authenticated;
grant all on public.customer_vehicles to service_role;

commit;
