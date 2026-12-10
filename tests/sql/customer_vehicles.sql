-- =============================================================================
-- Veículos do cliente (isolamento por empresa). Roda SOMENTE em banco de teste/temporário.
-- Requer 20261213000000_customer_vehicles aplicada. Termina em erro proposital (RESULT: ...): nada persiste.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('ffffffff-0000-0000-0000-000000000001', 'cv_a', 'CV Dono A', 'cv-a@example.invalid', 'user', 'active'),
  ('ffffffff-0000-0000-0000-000000000002', 'cv_b', 'CV Dono B', 'cv-b@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('ffffffff-1000-0000-0000-000000000001', '[CVTEST] A', 'car_wash', 'active'),
  ('ffffffff-1000-0000-0000-000000000002', '[CVTEST] B', 'car_wash', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('ffffffff-1000-0000-0000-000000000001', 'ffffffff-0000-0000-0000-000000000001', 'owner'),
  ('ffffffff-1000-0000-0000-000000000002', 'ffffffff-0000-0000-0000-000000000002', 'owner');
insert into public.customers (id, company_id, name) values
  ('ffffffff-2000-0000-0000-000000000001', 'ffffffff-1000-0000-0000-000000000001', 'CV Cliente A'),
  ('ffffffff-2000-0000-0000-000000000002', 'ffffffff-1000-0000-0000-000000000002', 'CV Cliente B');

create temp table r (n serial, label text, expect text, got text, ok boolean);
grant all on r to authenticated, anon;
grant all on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.chk(l text, q text, e text) returns void language plpgsql as $$
declare v text; got text; pass boolean;
begin
  begin execute q into v; got := 'OK=' || coalesce(v, 'null');
  exception when others then got := 'ERR=' || sqlerrm; end;
  pass := case
    when e like 'OK=%' then got = e
    else got like 'ERR=%' and position(substr(e, 5) in got) > 0 end;
  insert into r(label, expect, got, ok) values (l, e, left(got, 200), pass);
end $$;
grant execute on function pg_temp.chk(text, text, text) to authenticated, anon;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cv_a","role":"authenticated"}', true);
select pg_temp.chk('cadastra na própria empresa', $q$insert into public.customer_vehicles (company_id, customer_id, plate, model) values ('ffffffff-1000-0000-0000-000000000001','ffffffff-2000-0000-0000-000000000001','ABC1D23','Gol') returning plate$q$, 'OK=ABC1D23');
select pg_temp.chk('placa repetida no mesmo cliente', $q$insert into public.customer_vehicles (company_id, customer_id, plate) values ('ffffffff-1000-0000-0000-000000000001','ffffffff-2000-0000-0000-000000000001','ABC1D23') returning plate$q$, 'ERR=customer_vehicles_plate_unique');
select pg_temp.chk('placa com formato inválido', $q$insert into public.customer_vehicles (company_id, customer_id, plate) values ('ffffffff-1000-0000-0000-000000000001','ffffffff-2000-0000-0000-000000000001','abc-1') returning plate$q$, 'ERR=violates check constraint');
select pg_temp.chk('cliente de outra empresa é recusado', $q$insert into public.customer_vehicles (company_id, customer_id, plate) values ('ffffffff-1000-0000-0000-000000000001','ffffffff-2000-0000-0000-000000000002','XYZ9999') returning plate$q$, 'ERR=row-level security');
select pg_temp.chk('gravar na outra empresa é recusado', $q$insert into public.customer_vehicles (company_id, customer_id, plate) values ('ffffffff-1000-0000-0000-000000000002','ffffffff-2000-0000-0000-000000000002','XYZ9999') returning plate$q$, 'ERR=row-level security');
select pg_temp.chk('não há edição', $q$update public.customer_vehicles set model = 'x' returning model$q$, 'ERR=permission denied');
select set_config('request.jwt.claims', '{"sub":"cv_b","role":"authenticated"}', true);
select pg_temp.chk('outra empresa não enxerga', $q$select count(*)::text from public.customer_vehicles$q$, 'OK=0');
select pg_temp.chk('outra empresa não apaga', $q$with d as (delete from public.customer_vehicles returning 1) select count(*)::text from d$q$, 'OK=0');
select set_config('request.jwt.claims', '{"sub":"cv_a","role":"authenticated"}', true);
select pg_temp.chk('dono apaga o seu', $q$with d as (delete from public.customer_vehicles returning 1) select count(*)::text from d$q$, 'OK=1');
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.chk('anônimo não lê', $q$select count(*)::text from public.customer_vehicles$q$, 'ERR=permission denied');
reset role;

do $$ declare t int; f int; d text; begin
  select count(*), count(*) filter (where not ok), string_agg(label || ' => ' || got, '; ') filter (where not ok) into t, f, d from r;
  raise exception 'RESULT: % casos, % falhas %', t, f, coalesce(d, '');
end $$;
