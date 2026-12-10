-- =============================================================================
-- Módulos por empresa (update_company_modules). Roda SOMENTE em banco de teste/temporário.
-- Requer 20261212000000_company_modules aplicada. Termina em erro proposital (RESULT: ...): nada persiste.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('eeeeeeee-0000-0000-0000-000000000001', 'cm_owner', 'CM Dono',        'cm-owner@example.invalid', 'user', 'active'),
  ('eeeeeeee-0000-0000-0000-000000000003', 'cm_staff', 'CM Funcionario', 'cm-staff@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('eeeeeeee-1000-0000-0000-000000000001', '[CMTEST] Empresa A', 'bakery', 'active'),
  ('eeeeeeee-1000-0000-0000-000000000002', '[CMTEST] Empresa B', 'other',  'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('eeeeeeee-1000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'owner'),
  ('eeeeeeee-1000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000003', 'employee');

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
create or replace function pg_temp.co(cid text) returns text language sql security definer as $$
  select array_to_string(disabled_modules, ',') || '|' || onboarding_completed::text from public.companies where id = cid::uuid $$;
grant execute on function pg_temp.co(text) to authenticated, anon;

select pg_temp.chk('empresa nova nasce com tudo ligado', $q$select pg_temp.co('eeeeeeee-1000-0000-0000-000000000001')$q$, 'OK=|false');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cm_owner","role":"authenticated"}', true);
select pg_temp.chk('dono conclui desligando agenda e chat', $q$select public.update_company_modules(array['agenda','chat'], true)::text$q$, 'OK=');
select pg_temp.chk('gravado e concluído', $q$select pg_temp.co('eeeeeeee-1000-0000-0000-000000000001')$q$, 'OK=agenda,chat|true');
select pg_temp.chk('religa tudo sem desfazer o concluído', $q$select public.update_company_modules('{}')::text$q$, 'OK=');
select pg_temp.chk('tudo ligado', $q$select pg_temp.co('eeeeeeee-1000-0000-0000-000000000001')$q$, 'OK=|true');
select pg_temp.chk('lista nula é recusada', $q$select public.update_company_modules(null)::text$q$, 'ERR=Lista de módulos inválida');
select pg_temp.chk('nome inválido é recusado', $q$select public.update_company_modules(array['x; drop'])::text$q$, 'ERR=Lista de módulos inválida');
select pg_temp.chk('outra empresa não muda', $q$select pg_temp.co('eeeeeeee-1000-0000-0000-000000000002')$q$, 'OK=|false');
select set_config('request.jwt.claims', '{"sub":"cm_staff","role":"authenticated"}', true);
select pg_temp.chk('funcionário não muda', $q$select public.update_company_modules(array['rh'])::text$q$, 'ERR=Apenas o proprietário');
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.chk('anônimo não executa', $q$select public.update_company_modules('{}')::text$q$, 'ERR=permission denied');
reset role;

do $$ declare t int; f int; d text; begin
  select count(*), count(*) filter (where not ok), string_agg(label || ' => ' || got, '; ') filter (where not ok) into t, f, d from r;
  raise exception 'RESULT: % casos, % falhas %', t, f, coalesce(d, '');
end $$;
