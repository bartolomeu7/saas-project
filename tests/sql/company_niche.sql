-- =============================================================================
-- Bateria SQL — tipo de empresa e ramo (update_company_niche). Roda SOMENTE em banco de teste/temporário.
-- Requer 20261211000000_company_niche_onboarding aplicada. Transação que termina em erro proposital (RESULT: ...):
-- nada persiste. NÃO rode em Production.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('dddddddd-0000-0000-0000-000000000001', 'cn_owner',    'CN Dono',        'cn-owner@example.invalid',    'user', 'active'),
  ('dddddddd-0000-0000-0000-000000000002', 'cn_admin',    'CN Admin',       'cn-admin@example.invalid',    'user', 'active'),
  ('dddddddd-0000-0000-0000-000000000003', 'cn_staff',    'CN Funcionario', 'cn-staff@example.invalid',    'user', 'active'),
  ('dddddddd-0000-0000-0000-000000000004', 'cn_outsider', 'CN Sem empresa', 'cn-outsider@example.invalid', 'user', 'active');

insert into public.companies (id, name, business_type, status) values
  ('dddddddd-1000-0000-0000-000000000001', '[CNTEST] Empresa A', 'snack_bar', 'active'),
  ('dddddddd-1000-0000-0000-000000000002', '[CNTEST] Empresa B', 'other',     'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('dddddddd-1000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001', 'owner'),
  ('dddddddd-1000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000002', 'admin'),
  ('dddddddd-1000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000003', 'employee');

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
  select business_regime || '|' || niche || '|' || coalesce(niche_custom, '-') || '|' || onboarding_completed::text from public.companies where id = cid::uuid $$;
grant execute on function pg_temp.co(text) to authenticated, anon;
create or replace function pg_temp.audits() returns text language sql security definer as $$
  select count(*)::text from public.audit_logs where company_id = 'dddddddd-1000-0000-0000-000000000001' and action = 'company.niche_updated' $$;
grant execute on function pg_temp.audits() to authenticated, anon;

select pg_temp.chk('empresa nova nasce pendente', $q$select pg_temp.co('dddddddd-1000-0000-0000-000000000001')$q$, 'OK=nao_informado|generico|-|false');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cn_owner","role":"authenticated"}', true);
select pg_temp.chk('dono grava o tipo (tela 1)', $q$select public.update_company_niche('mei')::text$q$, 'OK=');
select pg_temp.chk('tipo gravado, ainda pendente', $q$select pg_temp.co('dddddddd-1000-0000-0000-000000000001')$q$, 'OK=mei|generico|-|false');
select pg_temp.chk('dono conclui com "Outro" (tela 2)', $q$select public.update_company_niche(null, 'generico', '  Pet shop  ', true)::text$q$, 'OK=');
select pg_temp.chk('ramo, texto sem sobras e concluído', $q$select pg_temp.co('dddddddd-1000-0000-0000-000000000001')$q$, 'OK=mei|generico|Pet shop|true');
select pg_temp.chk('troca de ramo limpa o texto', $q$select public.update_company_niche('me', 'padaria')::text$q$, 'OK=');
select pg_temp.chk('continua concluído', $q$select pg_temp.co('dddddddd-1000-0000-0000-000000000001')$q$, 'OK=me|padaria|-|true');
select pg_temp.chk('auditoria (3 mudanças)', $q$select pg_temp.audits()$q$, 'OK=3');
select pg_temp.chk('salvar igual não duplica', $q$select public.update_company_niche('me', 'padaria')::text$q$, 'OK=');
select pg_temp.chk('ainda 3', $q$select pg_temp.audits()$q$, 'OK=3');
select pg_temp.chk('tipo inválido é recusado', $q$select public.update_company_niche('ltda')::text$q$, 'ERR=companies_niche_check');
select pg_temp.chk('ramo com formato inválido é recusado', $q$select public.update_company_niche(null, 'Pizza; drop')::text$q$, 'ERR=companies_niche_check');
select pg_temp.chk('texto longo é recusado', $q$select public.update_company_niche(null, 'generico', repeat('x', 81))::text$q$, 'ERR=companies_niche_check');
select pg_temp.chk('UPDATE direto não altera nada', $q$with u as (update public.companies set niche = 'acai' where id = 'dddddddd-1000-0000-0000-000000000001' returning 1) select count(*)::text from u$q$, 'OK=0');

select set_config('request.jwt.claims', '{"sub":"cn_admin","role":"authenticated"}', true);
select pg_temp.chk('administrador altera', $q$select public.update_company_niche(null, 'estetica')::text$q$, 'OK=');
select set_config('request.jwt.claims', '{"sub":"cn_staff","role":"authenticated"}', true);
select pg_temp.chk('funcionário não altera', $q$select public.update_company_niche(null, 'acai')::text$q$, 'ERR=Apenas o proprietário');
select set_config('request.jwt.claims', '{"sub":"cn_outsider","role":"authenticated"}', true);
select pg_temp.chk('sem empresa não altera', $q$select public.update_company_niche('mei')::text$q$, 'ERR=Nenhuma empresa');
select pg_temp.chk('outra empresa intacta', $q$select pg_temp.co('dddddddd-1000-0000-0000-000000000002')$q$, 'OK=nao_informado|generico|-|false');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.chk('visitante não executa', $q$select public.update_company_niche('mei')::text$q$, 'ERR=permission denied');

reset role;
do $result$ declare v text; t int; f int; begin
  select count(*), count(*) filter (where not ok) into t, f from r;
  select string_agg(label || ' | esperado ' || expect || ' | veio ' || got, E'\n' order by n) into v from r where not ok;
  raise exception E'RESULT: % casos, % falhas\n%', t, f, coalesce(v, '');
end $result$;
