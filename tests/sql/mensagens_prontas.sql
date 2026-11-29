-- =============================================================================
-- Bateria SQL — mensagens prontas (20261128210000_mensagens_prontas). Rodar em uma CÓPIA do banco.
-- Transação que termina em erro proposital (RESULT: ...): nada persiste.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('abababab-0000-0000-0000-000000000001', 'mp_owner', 'MP Dono', 'mp-owner@example.invalid', 'user', 'active'),
  ('abababab-0000-0000-0000-000000000002', 'mp_admin', 'MP Admin', 'mp-admin@example.invalid', 'user', 'active'),
  ('abababab-0000-0000-0000-000000000003', 'mp_func', 'MP Func', 'mp-func@example.invalid', 'user', 'active'),
  ('abababab-0000-0000-0000-000000000004', 'mp_outro', 'MP Outro', 'mp-outro@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('abababab-1000-0000-0000-000000000001', '[MPTEST] A', 'other', 'active'),
  ('abababab-1000-0000-0000-000000000002', '[MPTEST] B', 'other', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('abababab-1000-0000-0000-000000000001', 'abababab-0000-0000-0000-000000000001', 'owner'),
  ('abababab-1000-0000-0000-000000000001', 'abababab-0000-0000-0000-000000000002', 'admin'),
  ('abababab-1000-0000-0000-000000000001', 'abababab-0000-0000-0000-000000000003', 'employee'),
  ('abababab-1000-0000-0000-000000000002', 'abababab-0000-0000-0000-000000000004', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  select c, (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual'
    from unnest(array['abababab-1000-0000-0000-000000000001', 'abababab-1000-0000-0000-000000000002']::uuid[]) c;

create temp table r (n serial, label text, ok boolean, got text);
grant all on r to authenticated, anon;
grant all on sequence r_n_seq to authenticated, anon;
create or replace function pg_temp.chk(l text, q text, e text) returns void language plpgsql as $$
declare v text; got text;
begin
  begin execute q into v; got := 'OK=' || coalesce(v, 'null');
  exception when others then got := 'ERR=' || sqlerrm; end;
  insert into r(label, got, ok) values (l, left(got, 200), case when e like 'ERR=%' then got like 'ERR=%' and position(substr(e, 5) in got) > 0 else got = e end);
end $$;
grant execute on function pg_temp.chk(text, text, text) to authenticated, anon;
create or replace function pg_temp.grava(k text, b text) returns text language sql as $$
  select public.set_message_template('abababab-1000-0000-0000-000000000001', k, b)::text || 'ok'; $$;
create or replace function pg_temp.textos() returns text language sql as $$
  select count(*)::text || ' ' || coalesce(string_agg(kind || '=' || body, ';' order by kind), '-')
    from public.company_message_templates where company_id = 'abababab-1000-0000-0000-000000000001'; $$;
create or replace function pg_temp.historico() returns text language sql security definer as $$
  select count(*)::text from public.audit_logs where company_id = 'abababab-1000-0000-0000-000000000001' and action = 'message_template.set'; $$;
grant execute on function pg_temp.grava(text, text), pg_temp.textos(), pg_temp.historico() to authenticated, anon;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"mp_owner","role":"authenticated"}', true);
select pg_temp.chk('dono grava', $q$select pg_temp.grava('charge', E'  Oi {nome}\nTotal {total}  \n')$q$, 'OK=ok');
select pg_temp.chk('pontas aparadas, quebra de linha mantida', $q$select pg_temp.textos()$q$, E'OK=1 charge=Oi {nome}\nTotal {total}');
select set_config('request.jwt.claims', '{"sub":"mp_admin","role":"authenticated"}', true);
select pg_temp.chk('administrador troca o mesmo tipo', $q$select pg_temp.grava('charge', 'Novo')$q$, 'OK=ok');
select pg_temp.chk('grava outro tipo', $q$select pg_temp.grava('birthday', 'Parabéns')$q$, 'OK=ok');
select pg_temp.chk('uma linha por tipo', $q$select pg_temp.textos()$q$, 'OK=2 birthday=Parabéns;charge=Novo');
select pg_temp.chk('tipo inválido recusado', $q$select pg_temp.grava('outro', 'x')$q$, 'ERR=Tipo de mensagem inválido');
select pg_temp.chk('tipo nulo recusado', $q$select pg_temp.grava(null, 'x')$q$, 'ERR=Tipo de mensagem inválido');
select pg_temp.chk('1000 caracteres aceitos', $q$select pg_temp.grava('reminder', repeat('a', 1000))$q$, 'OK=ok');
select pg_temp.chk('1001 recusados', $q$select pg_temp.grava('reminder', repeat('a', 1001))$q$, 'ERR=no máximo 1000');
select pg_temp.chk('vazio volta ao padrão', $q$select pg_temp.grava('reminder', '   ')$q$, 'OK=ok');
select pg_temp.chk('nulo volta ao padrão', $q$select pg_temp.grava('birthday', null)$q$, 'OK=ok');
select pg_temp.chk('sobrou só a cobrança', $q$select pg_temp.textos()$q$, 'OK=1 charge=Novo');
select pg_temp.chk('histórico de cada gravação', $q$select pg_temp.historico()$q$, 'OK=6');
select pg_temp.chk('alteração direta bloqueada', $q$update public.company_message_templates set body = 'x' returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('inserção direta bloqueada', $q$insert into public.company_message_templates(company_id, kind, body) values ('abababab-1000-0000-0000-000000000001', 'reminder', 'x') returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('exclusão direta bloqueada', $q$delete from public.company_message_templates returning 'x'$q$, 'ERR=permission denied');

select set_config('request.jwt.claims', '{"sub":"mp_func","role":"authenticated"}', true);
select pg_temp.chk('funcionário lê (os botões usam o texto)', $q$select pg_temp.textos()$q$, 'OK=1 charge=Novo');
select pg_temp.chk('funcionário não grava', $q$select pg_temp.grava('charge', 'x')$q$, 'ERR=Apenas dono ou administrador');

select set_config('request.jwt.claims', '{"sub":"mp_outro","role":"authenticated"}', true);
select pg_temp.chk('outra empresa não lê', $q$select pg_temp.textos()$q$, 'OK=0 -');
select pg_temp.chk('outra empresa não grava', $q$select pg_temp.grava('charge', 'x')$q$, 'ERR=Apenas dono ou administrador');

reset role;
set local role anon;
select pg_temp.chk('visitante não executa', $q$select pg_temp.grava('charge', 'x')$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não lê', $q$select pg_temp.textos()$q$, 'ERR=permission denied');
reset role;

do $$
declare v text; f int; p int; t int;
begin
  select count(*) filter (where not ok), count(*) filter (where ok), count(*) into f, p, t from r;
  select string_agg(format('#%s %s => %s', n, label, got), ' | ' order by n) into v from r where not ok;
  raise exception 'RESULT: {"fail": %, "pass": %, "total": %} %', f, p, t, coalesce(v, '');
end $$;
