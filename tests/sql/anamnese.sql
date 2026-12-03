-- Bateria SQL — anamnese (20261203010000). Roda SOMENTE no TEST; termina em erro proposital.
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('ffffffff-0000-0000-0000-0000000000a1', 'an_owner', 'AN Dono', 'an1@example.invalid', 'user', 'active'),
  ('ffffffff-0000-0000-0000-0000000000a2', 'an_emp', 'AN Recepcao', 'an2@example.invalid', 'user', 'active'),
  ('ffffffff-0000-0000-0000-0000000000a3', 'an_pro', 'AN Profissional', 'an3@example.invalid', 'user', 'active'),
  ('ffffffff-0000-0000-0000-0000000000a4', 'an_other', 'AN Outro Dono', 'an4@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('ffffffff-1000-0000-0000-0000000000a1', '[AN] Empresa', 'bakery', 'active'),
  ('ffffffff-1000-0000-0000-0000000000a4', '[AN] Outra', 'bakery', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('ffffffff-1000-0000-0000-0000000000a1', 'ffffffff-0000-0000-0000-0000000000a1', 'owner'),
  ('ffffffff-1000-0000-0000-0000000000a1', 'ffffffff-0000-0000-0000-0000000000a2', 'employee'),
  ('ffffffff-1000-0000-0000-0000000000a1', 'ffffffff-0000-0000-0000-0000000000a3', 'employee'),
  ('ffffffff-1000-0000-0000-0000000000a4', 'ffffffff-0000-0000-0000-0000000000a4', 'owner');
insert into public.customers (id, company_id, name, birth_date) values
  ('ffffffff-4000-0000-0000-0000000000a1', 'ffffffff-1000-0000-0000-0000000000a1', 'AN Adulta', date '1990-01-01'),
  ('ffffffff-4000-0000-0000-0000000000a2', 'ffffffff-1000-0000-0000-0000000000a1', 'AN Menor', current_date - interval '15 years');

create temp table r (n serial, caso text, resultado text, ok boolean);
grant all on r to authenticated;
grant all on sequence r_n_seq to authenticated;
create temp table v (k text primary key, val text);
grant all on v to authenticated;

create function pg_temp.como(p_user text, p_sql text) returns text language plpgsql as $$
declare x text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    execute p_sql into x;
    x := coalesce(x, 'null');
  exception when others then x := 'ERR=' || sqlerrm;
  end;
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  return x;
end $$;

create function pg_temp.espera(p_caso text, p_user text, p_sql text, p_like text) returns void language plpgsql as $$
declare x text := pg_temp.como(p_user, p_sql);
begin
  insert into r(caso, resultado, ok) values (p_caso, left(x, 200), x like p_like);
end $$;

\set emp_co '''ffffffff-1000-0000-0000-0000000000a1'''
\set resp '''[{"label":"Tem alergia?","value":"Sim, a amonia"},{"label":"Gestante?","value":"Nao"}]'''

-- id do perfil de profissional do funcionário (o RLS de company_members não deixa o dono achá-lo por esse join)
insert into v select 'perfil', pp.id::text from public.professional_profiles pp join public.company_members cm on cm.id = pp.company_member_id where cm.user_id = 'ffffffff-0000-0000-0000-0000000000a3';

select pg_temp.espera('01 papéis: dono, recepção, de fora', 'an_owner', $q$select public.anamnesis_access('ffffffff-1000-0000-0000-0000000000a1')$q$, 'manager');
select pg_temp.espera('02 funcionário é só membro mesmo tendo perfil de profissional automático', 'an_pro', $q$select public.anamnesis_access('ffffffff-1000-0000-0000-0000000000a1') || '/' || (select count(*) from public.professional_profiles pp join public.company_members cm on cm.id = pp.company_member_id where cm.user_id = 'ffffffff-0000-0000-0000-0000000000a3')$q$, 'member/1');
select pg_temp.espera('03 de outra empresa: sem papel', 'an_other', $q$select public.anamnesis_access('ffffffff-1000-0000-0000-0000000000a1')$q$, 'null');

select pg_temp.espera('04 funcionário não se autoriza', 'an_pro', $q$select public.set_anamnesis_access((select val::uuid from v where k = 'perfil'), true)::text$q$, 'ERR=Profissional não encontrado.');
select pg_temp.espera('05 funcionário não altera o perfil direto', 'an_pro', $q$with u as (update public.professional_profiles set health_access = true returning 1) select count(*)::text from u$q$, '0');
select pg_temp.espera('06 dono autoriza o profissional', 'an_owner', $q$select public.set_anamnesis_access((select val::uuid from v where k = 'perfil'), true)::text$q$, '');
select pg_temp.espera('07 autorizado vira allowed', 'an_pro', $q$select public.anamnesis_access('ffffffff-1000-0000-0000-0000000000a1')$q$, 'allowed');

select pg_temp.espera('08 perguntas: autorizado não edita', 'an_pro', $q$select public.save_anamnesis_template('ffffffff-1000-0000-0000-0000000000a1', '[{"label":"Alergia?","type":"yes_no"}]')::text$q$, 'ERR=Só o dono%');
select pg_temp.espera('09 perguntas: escolha sem opções recusada', 'an_owner', $q$select public.save_anamnesis_template('ffffffff-1000-0000-0000-0000000000a1', '[{"label":"Tipo de pele","type":"choice","options":["Seca"]}]')::text$q$, 'ERR=Pergunta de escolha precisa de 2%');
select pg_temp.espera('10 perguntas: dono salva (aparadas, sem campo estranho)', 'an_owner', $q$select public.save_anamnesis_template('ffffffff-1000-0000-0000-0000000000a1', '[{"label":"  Tem alergia?  ","type":"yes_no","x":1},{"label":"Tipo de pele","type":"choice","options":["Seca"," Oleosa ",""]}]')::text$q$, '');
select pg_temp.espera('11 perguntas: membro lê', 'an_emp', $q$select questions::text from public.anamnesis_templates$q$, '[{"type": "yes_no", "label": "Tem alergia?"}, {"type": "choice", "label": "Tipo de pele", "options": ["Seca", "Oleosa"]}]');
select pg_temp.espera('12 perguntas: de fora não lê', 'an_other', $q$select count(*)::text from public.anamnesis_templates$q$, '0');

select pg_temp.espera('13 recepção não preenche', 'an_emp', format($q$select public.create_anamnesis('ffffffff-4000-0000-0000-0000000000a1', %L, true)::text$q$, :resp), 'ERR=Você não tem permissão%');
select pg_temp.espera('14 de fora não preenche', 'an_other', format($q$select public.create_anamnesis('ffffffff-4000-0000-0000-0000000000a1', %L, true)::text$q$, :resp), 'ERR=Cliente não encontrado.');
select pg_temp.espera('15 sem autorização do cliente recusa', 'an_owner', format($q$select public.create_anamnesis('ffffffff-4000-0000-0000-0000000000a1', %L, false)::text$q$, :resp), 'ERR=Marque que o cliente autorizou%');
select pg_temp.espera('16 tudo em branco recusa', 'an_owner', $q$select public.create_anamnesis('ffffffff-4000-0000-0000-0000000000a1', '[{"label":"Alergia?","value":"  "}]', true)::text$q$, 'ERR=Responda ao menos%');
select pg_temp.espera('17 menor pela data exige responsável', 'an_owner', format($q$select public.create_anamnesis('ffffffff-4000-0000-0000-0000000000a2', %L, true)::text$q$, :resp), 'ERR=Cliente menor%');
select pg_temp.espera('18 marcado como menor exige responsável', 'an_owner', format($q$select public.create_anamnesis('ffffffff-4000-0000-0000-0000000000a1', %L, true, true)::text$q$, :resp), 'ERR=Cliente menor%');
select pg_temp.espera('19 menor com responsável grava', 'an_pro', format($q$select public.create_anamnesis('ffffffff-4000-0000-0000-0000000000a2', %L, true, false, 'Maria Responsavel')::text$q$, :resp), '________-____-____-____-____________');
insert into v select 'ficha', pg_temp.como('an_pro', format($q$select public.create_anamnesis('ffffffff-4000-0000-0000-0000000000a1', %L, true)::text$q$, :resp));

select pg_temp.espera('20 tabela de fichas: nem o dono lê direto', 'an_owner', $q$select count(*)::text from public.anamnesis_records$q$, 'ERR=permission denied%');
select pg_temp.espera('21 tabela de fichas: sem insert direto', 'an_owner', $q$insert into public.anamnesis_records (company_id, customer_id, answers) values ('ffffffff-1000-0000-0000-0000000000a1', 'ffffffff-4000-0000-0000-0000000000a1', '[]') returning 'x'$q$, 'ERR=permission denied%');
select pg_temp.espera('22 recepção sabe que existe, sem abrir', 'an_emp', $q$select string_agg(filled_by_name || ':' || can_open, ',') from public.list_anamnesis('ffffffff-4000-0000-0000-0000000000a1')$q$, 'AN Profissional:false');
select pg_temp.espera('23 recepção não abre', 'an_emp', format($q$select public.get_anamnesis(%L)::text$q$, (select val from v where k = 'ficha')), 'ERR=Ficha não encontrada.');
select pg_temp.espera('24 de fora não lista nem abre', 'an_other', format($q$select (select count(*) from public.list_anamnesis('ffffffff-4000-0000-0000-0000000000a1'))::text || '|' || public.get_anamnesis(%L)::text$q$, (select val from v where k = 'ficha')), 'ERR=Ficha não encontrada.');
select pg_temp.espera('25 dono abre e vê as respostas', 'an_owner', format($q$select public.get_anamnesis(%L) -> 'answers' -> 0 ->> 'value'$q$, (select val from v where k = 'ficha')), 'Sim, a amonia');
insert into r(caso, resultado, ok)
select '26 abertura registrada só uma vez, sem respostas na auditoria', count(*) filter (where action = 'anamnesis.viewed')::text || '|' || bool_or(metadata::text like '%amonia%')::text,
       count(*) filter (where action = 'anamnesis.viewed') = 1 and not bool_or(metadata::text like '%amonia%')
  from public.audit_logs where company_id = 'ffffffff-1000-0000-0000-0000000000a1';

select pg_temp.espera('27 autorização retirada perde o acesso', 'an_owner', $q$select public.set_anamnesis_access((select val::uuid from v where k = 'perfil'), false)::text$q$, '');
select pg_temp.espera('28 ex-autorizado não abre', 'an_pro', format($q$select public.get_anamnesis(%L)::text$q$, (select val from v where k = 'ficha')), 'ERR=Ficha não encontrada.');
select pg_temp.espera('29 funcionário não apaga', 'an_emp', $q$select public.delete_customer_anamnesis('ffffffff-4000-0000-0000-0000000000a1')::text$q$, 'ERR=Só o dono%');
select pg_temp.espera('30 de fora não apaga', 'an_other', $q$select public.delete_customer_anamnesis('ffffffff-4000-0000-0000-0000000000a1')::text$q$, 'ERR=Cliente não encontrado.');
select pg_temp.espera('31 dono apaga as fichas do cliente', 'an_owner', $q$select public.delete_customer_anamnesis('ffffffff-4000-0000-0000-0000000000a1')::text$q$, '1');
insert into r(caso, resultado, ok)
select '32 só as do cliente apagado', count(*)::text, count(*) = 1 from public.anamnesis_records where company_id = 'ffffffff-1000-0000-0000-0000000000a1';

insert into r(caso, resultado, ok)
select '33 anon não executa nada', string_agg(has_function_privilege('anon', oid, 'execute')::text, ','), not bool_or(has_function_privilege('anon', oid, 'execute'))
  from pg_proc where pronamespace = 'public'::regnamespace and proname in
    ('anamnesis_access', 'set_anamnesis_access', 'save_anamnesis_template', 'create_anamnesis', 'list_anamnesis', 'get_anamnesis', 'delete_customer_anamnesis');

delete from public.companies where id = 'ffffffff-1000-0000-0000-0000000000a1';
insert into r(caso, resultado, ok)
select '34 excluir a empresa leva fichas e perguntas', ((select count(*) from public.anamnesis_records) + (select count(*) from public.anamnesis_templates))::text,
       (select count(*) from public.anamnesis_records where company_id = 'ffffffff-1000-0000-0000-0000000000a1') = 0
   and (select count(*) from public.anamnesis_templates where company_id = 'ffffffff-1000-0000-0000-0000000000a1') = 0;

do $result$
declare v jsonb;
begin
  select jsonb_build_object('total', count(*), 'pass', count(*) filter (where ok), 'fail', count(*) filter (where ok is not true),
           'falhas', coalesce(jsonb_agg(jsonb_build_object('caso', caso, 'resultado', resultado) order by n) filter (where ok is not true), '[]'::jsonb))
    into v from r;
  raise exception 'RESULT: %', v;
end $result$;
