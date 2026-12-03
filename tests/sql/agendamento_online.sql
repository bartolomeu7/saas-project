-- =============================================================================
-- Bateria SQL — agendamento online (20261202120000_agendamento_online). Rodar em uma CÓPIA do banco. Transação que
-- termina em erro proposital (RESULT: ...): nada persiste.
-- Atalhos: A = empresa de teste; B = outra empresa. Serviços 1 (30 min), 2 (60 min), 3 (inativo), 4 (não publicado).
-- Profissional 1: 09:00–12:00 (faz 1 e 2); profissional 2: 14:00–16:00 (faz só o 1). Os horários testados são daqui a 3 dias.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('bdbdbdbd-0000-0000-0000-000000000001', 'bk_owner', 'BK Dono', 'bk-owner@example.invalid', 'user', 'active'),
  ('bdbdbdbd-0000-0000-0000-000000000002', 'bk_func', 'BK Func', 'bk-func@example.invalid', 'user', 'active'),
  ('bdbdbdbd-0000-0000-0000-000000000003', 'bk_outro', 'BK Outro', 'bk-outro@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status, phone, whatsapp, city) values
  ('bdbdbdbd-1000-0000-0000-00000000000a', '[BKTEST] Salão Ação', 'other', 'active', '1133334444', '11999998888', 'São Paulo'),
  ('bdbdbdbd-1000-0000-0000-00000000000b', '[BKTEST] B', 'other', 'active', null, null, null);
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (id, company_id, user_id, role) values
  ('bdbdbdbd-4000-0000-0000-000000000001', 'bdbdbdbd-1000-0000-0000-00000000000a', 'bdbdbdbd-0000-0000-0000-000000000001', 'owner'),
  ('bdbdbdbd-4000-0000-0000-000000000002', 'bdbdbdbd-1000-0000-0000-00000000000a', 'bdbdbdbd-0000-0000-0000-000000000002', 'employee'),
  ('bdbdbdbd-4000-0000-0000-000000000003', 'bdbdbdbd-1000-0000-0000-00000000000b', 'bdbdbdbd-0000-0000-0000-000000000003', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  select c, (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual'
    from unnest(array['bdbdbdbd-1000-0000-0000-00000000000a', 'bdbdbdbd-1000-0000-0000-00000000000b']::uuid[]) c;
insert into public.customers (id, company_id, name, whatsapp, status) values
  ('bdbdbdbd-3000-0000-0000-0000000000a1', 'bdbdbdbd-1000-0000-0000-00000000000a', 'BK Cliente Antigo', '(11) 91234-5678', 'active');
insert into public.services (id, company_id, name, sale_price, cost_price, duration_minutes, status) values
  ('bdbdbdbd-2000-0000-0000-000000000001', 'bdbdbdbd-1000-0000-0000-00000000000a', 'BK S1', 50, 10, 30, 'active'),
  ('bdbdbdbd-2000-0000-0000-000000000002', 'bdbdbdbd-1000-0000-0000-00000000000a', 'BK S2', 100.10, 20, 60, 'active'),
  ('bdbdbdbd-2000-0000-0000-000000000003', 'bdbdbdbd-1000-0000-0000-00000000000a', 'BK Inativo', 10, 0, 10, 'inactive'),
  ('bdbdbdbd-2000-0000-0000-000000000004', 'bdbdbdbd-1000-0000-0000-00000000000a', 'BK Fora do link', 10, 0, 10, 'active'),
  ('bdbdbdbd-2000-0000-0000-00000000000b', 'bdbdbdbd-1000-0000-0000-00000000000b', 'BK Alheio', 10, 0, 10, 'active');
-- o banco cria uma ficha profissional para o dono: trocada pelas fichas de ids conhecidos
delete from public.professional_profiles where company_id = 'bdbdbdbd-1000-0000-0000-00000000000a';
insert into public.professional_profiles (id, company_id, company_member_id, display_name) values
  ('bdbdbdbd-6000-0000-0000-000000000001', 'bdbdbdbd-1000-0000-0000-00000000000a', 'bdbdbdbd-4000-0000-0000-000000000001', 'BK Pro 1'),
  ('bdbdbdbd-6000-0000-0000-000000000002', 'bdbdbdbd-1000-0000-0000-00000000000a', 'bdbdbdbd-4000-0000-0000-000000000002', 'BK Pro 2');
insert into public.professional_services (professional_id, service_id) values
  ('bdbdbdbd-6000-0000-0000-000000000001', 'bdbdbdbd-2000-0000-0000-000000000001'),
  ('bdbdbdbd-6000-0000-0000-000000000001', 'bdbdbdbd-2000-0000-0000-000000000002'),
  ('bdbdbdbd-6000-0000-0000-000000000001', 'bdbdbdbd-2000-0000-0000-000000000004'),
  ('bdbdbdbd-6000-0000-0000-000000000002', 'bdbdbdbd-2000-0000-0000-000000000001');
insert into public.professional_availability (professional_id, weekday, start_time, end_time)
  select 'bdbdbdbd-6000-0000-0000-000000000001'::uuid, d, '09:00'::time, '12:00'::time from generate_series(0, 6) d
  union all select 'bdbdbdbd-6000-0000-0000-000000000002'::uuid, d, '14:00'::time, '16:00'::time from generate_series(0, 6) d;

create temp table r (n serial, label text, ok boolean, got text);
grant all on r to authenticated, anon, service_role;
grant all on sequence r_n_seq to authenticated, anon, service_role;
create or replace function pg_temp.chk(l text, q text, e text) returns void language plpgsql as $$
declare v text; got text;
begin
  begin execute q into v; got := 'OK=' || coalesce(v, 'null');
  exception when others then got := 'ERR=' || sqlerrm; end;
  insert into r(label, got, ok) values (l, left(got, 220), case when e like 'ERR=%' then got like 'ERR=%' and position(substr(e, 5) in got) > 0 else got = e end);
end $$;
create temp table ids (nome text primary key, id uuid);
grant all on ids to authenticated, anon, service_role;

create or replace function pg_temp.dia(n int) returns date language sql stable as $$ select public.today_sao_paulo() + n $$;
create or replace function pg_temp.quando(n int, h text) returns timestamptz language sql stable as $$
  select ((public.today_sao_paulo() + n) + h::time) at time zone 'America/Sao_Paulo' $$;
create or replace function pg_temp.slug() returns text language sql security definer as $$
  select slug from public.company_booking_settings where company_id = 'bdbdbdbd-1000-0000-0000-00000000000a' $$;
create or replace function pg_temp.pro(n text) returns uuid language sql immutable as $$
  select case when n is null then null else ('bdbdbdbd-6000-0000-0000-00000000000' || n)::uuid end $$;
create or replace function pg_temp.svc(n int) returns uuid language sql immutable as $$ select ('bdbdbdbd-2000-0000-0000-00000000000' || n)::uuid $$;
-- horários livres de um dia: quantidade, primeiro e último; "lista" mostra todos
create or replace function pg_temp.sl(svc int, pro text default null, n int default 3) returns text language sql security definer as $$
  select count(*) || ' ' || coalesce(min(s ->> 'time'), '-') || ' ' || coalesce(max(s ->> 'time'), '-')
    from jsonb_array_elements(public.public_booking_slots(pg_temp.slug(), pg_temp.svc(svc), pg_temp.pro(pro), pg_temp.dia(n))) s $$;
create or replace function pg_temp.lista(svc int, pro text default null, n int default 3) returns text language sql security definer as $$
  select coalesce(string_agg(s ->> 'time', ',' order by s ->> 'starts_at'), '') from jsonb_array_elements(public.public_booking_slots(pg_temp.slug(), pg_temp.svc(svc), pg_temp.pro(pro), pg_temp.dia(n))) s $$;
-- pedido; devolve o código de erro ou "ok"
create or replace function pg_temp.pedir(apelido text, n int, h text, svc int, pro text, quem text, fone text, consent boolean default true, ip text default null, notas text default null, slug text default null)
returns text language plpgsql security definer as $$
declare r jsonb;
begin
  r := public.public_booking_request(coalesce(slug, pg_temp.slug()), pg_temp.svc(svc), pg_temp.pro(pro), pg_temp.quando(n, h), quem, fone, notas, consent, ip);
  if (r ->> 'ok')::boolean then insert into ids values (apelido, (r ->> 'id')::uuid) on conflict (nome) do update set id = excluded.id; return 'ok'; end if;
  return r ->> 'code';
end $$;
create or replace function pg_temp.pedido(apelido text) returns text language sql security definer as $$
  select r.status || ' ' || r.whatsapp || ' ' || r.name || ' pro=' || right(coalesce(r.professional_id::text, '-'), 1) || ' qualquer=' || r.any_professional
    from public.booking_requests r join ids on ids.id = r.id where ids.nome = pedido.apelido $$;
create or replace function pg_temp.aprova(apelido text, pro text default null) returns text language plpgsql as $$
declare q public.booking_requests;
begin
  q := public.approve_booking_request((select id from ids where nome = aprova.apelido), pg_temp.pro(pro));
  return q.status || ' ' || (q.appointment_id is not null)::text;
end $$;
create or replace function pg_temp.consulta(sql text) returns text language plpgsql security definer as $$
declare v text; begin execute sql into v; return v; end $$;
grant execute on all functions in schema pg_temp to authenticated, anon, service_role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bk_func","role":"authenticated"}', true);

-- ------------------------------------------------------------------ configuração (dono e administrador)
select pg_temp.chk('funcionário não configura', $q$select (public.save_booking_settings(false, 2, 30, 30, null, '{}', '{}'))::text$q$, 'ERR=Apenas dono ou administrador');
select set_config('request.jwt.claims', '{"sub":"bk_owner","role":"authenticated"}', true);
select pg_temp.chk('ligar sem serviço e profissional', $q$select (public.save_booking_settings(true, 2, 30, 30, null, '{}', '{}'))::text$q$, 'ERR=Escolha pelo menos um serviço e um profissional');
select pg_temp.chk('antecedência fora do limite', $q$select (public.save_booking_settings(false, 169, 30, 30, null, '{}', '{}'))::text$q$, 'ERR=Antecedência mínima');
select pg_temp.chk('dias à frente fora do limite', $q$select (public.save_booking_settings(false, 2, 0, 30, null, '{}', '{}'))::text$q$, 'ERR=Dias à frente');
select pg_temp.chk('intervalo que não existe', $q$select (public.save_booking_settings(false, 2, 30, 20, null, '{}', '{}'))::text$q$, 'ERR=Intervalo dos horários');
select pg_temp.chk('aviso longo demais', $q$select (public.save_booking_settings(false, 2, 30, 30, repeat('x', 301), '{}', '{}'))::text$q$, 'ERR=Aviso: máximo');
select pg_temp.chk('serviço de outra empresa', $q$select (public.save_booking_settings(false, 2, 30, 30, null, array[pg_temp.svc(0) || '']::uuid[] || '{bdbdbdbd-2000-0000-0000-00000000000b}'::uuid[], '{}'))::text$q$, 'ERR=inválido para esta empresa');
select pg_temp.chk('nada foi gravado pelas recusas', $q$select pg_temp.consulta('select count(*)::text from public.company_booking_settings')$q$, 'OK=0');
select pg_temp.chk('dono liga o link com 2 serviços e 2 profissionais',
  $q$select (s).enabled::text || ' ' || (s).step_minutes || ' ' || ((s).slug ~ '^bktest-salao-acao-[0-9a-f]{6}$')::text
       from (select public.save_booking_settings(true, 2, 30, 30, '  Traga um documento  ', array['bdbdbdbd-2000-0000-0000-000000000001', 'bdbdbdbd-2000-0000-0000-000000000002']::uuid[],
                    array['bdbdbdbd-6000-0000-0000-000000000001', 'bdbdbdbd-6000-0000-0000-000000000002']::uuid[]) as s) t$q$, 'OK=true 30 true');
select pg_temp.chk('endereço sem acento, com sufixo aleatório', $q$select (pg_temp.slug() ~ '^bktest-salao-acao-[0-9a-f]{6}$')::text$q$, 'OK=true');
select pg_temp.chk('salvar de novo mantém o endereço', $q$select (pg_temp.slug() = (select (public.save_booking_settings(true, 2, 30, 30, 'Traga um documento', array['bdbdbdbd-2000-0000-0000-000000000001', 'bdbdbdbd-2000-0000-0000-000000000002']::uuid[],
       array['bdbdbdbd-6000-0000-0000-000000000001', 'bdbdbdbd-6000-0000-0000-000000000002']::uuid[])).slug))::text$q$, 'OK=true');
select pg_temp.chk('marcas dos serviços e dos profissionais', $q$select pg_temp.consulta('select (select count(*) from public.services where company_id = ''bdbdbdbd-1000-0000-0000-00000000000a'' and online_booking) || '' '' || (select count(*) from public.professional_profiles where company_id = ''bdbdbdbd-1000-0000-0000-00000000000a'' and online_booking)')$q$, 'OK=2 2');

-- ------------------------------------------------------------------ o que o visitante pode ler
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('página pública: empresa, 2 serviços e 2 profissionais',
  $q$select (i -> 'company' ->> 'name') || ' ' || jsonb_array_length(i -> 'services') || ' ' || jsonb_array_length(i -> 'professionals') || ' ' || (i -> 'settings' ->> 'notice')
       from (select public.public_booking_info(pg_temp.slug()) as i) t$q$, 'OK=[BKTEST] Salão Ação 2 2 Traga um documento');
select pg_temp.chk('não mostra serviço inativo, fora do link, nem identificadores internos',
  $q$select ((i::text !~ 'BK Inativo') and (i::text !~ 'BK Fora do link') and (i::text !~ 'company_id') and (i::text !~ 'cost'))::text from (select public.public_booking_info(pg_temp.slug()) as i) t$q$, 'OK=true');
-- cada profissional leva o preço e a duração que o agendamento vai usar com ele
select pg_temp.chk('página traz preço e duração por profissional, pela regra do agendamento',
  $q$select (exists (select 1 from jsonb_array_elements(public.public_booking_info(pg_temp.slug()) -> 'professionals') p where p -> 'terms' <> '{}'::jsonb)
    and not exists (
      select 1 from jsonb_array_elements(public.public_booking_info(pg_temp.slug()) -> 'professionals') p
       cross join lateral jsonb_array_elements_text(p -> 'service_ids') s(id)
        join public.services sv on sv.id = s.id::uuid
        join public.professional_services ps on ps.professional_id = (p ->> 'id')::uuid and ps.service_id = sv.id
       where (p -> 'terms' -> s.id ->> 'price')::numeric is distinct from coalesce(ps.price_override, sv.sale_price)
          or (p -> 'terms' -> s.id ->> 'duration_minutes')::int is distinct from coalesce(ps.duration_override_minutes, sv.duration_minutes)))::text$q$, 'OK=true');
select pg_temp.chk('endereço que não existe', $q$select coalesce(public.public_booking_info('nao-existe-123456')::text, 'nulo')$q$, 'OK=nulo');
select pg_temp.chk('endereço vazio ou nulo', $q$select coalesce(public.public_booking_info(null)::text, 'nulo') || coalesce(public.public_booking_info('')::text, 'nulo')$q$, 'OK=nulonulo');
select pg_temp.chk('endereço em maiúsculas vale o mesmo', $q$select (public.public_booking_info(upper(pg_temp.slug())) is not null)::text$q$, 'OK=true');

-- horários livres
select pg_temp.chk('serviço 1, qualquer profissional: 6 da profissional 1 + 4 da 2', $q$select pg_temp.sl(1)$q$, 'OK=10 09:00 15:30');
select pg_temp.chk('lista completa do dia', $q$select pg_temp.lista(1)$q$, 'OK=09:00,09:30,10:00,10:30,11:00,11:30,14:00,14:30,15:00,15:30');
select pg_temp.chk('serviço 2 dura 60 min: só até as 11:00', $q$select pg_temp.sl(2)$q$, 'OK=5 09:00 11:00');
select pg_temp.chk('profissional 2 só no turno da tarde', $q$select pg_temp.sl(1, '2')$q$, 'OK=4 14:00 15:30');
select pg_temp.chk('profissional que não faz o serviço', $q$select pg_temp.sl(2, '2')$q$, 'OK=0 - -');
select pg_temp.chk('serviço fora do link', $q$select pg_temp.sl(4)$q$, 'OK=0 - -');
select pg_temp.chk('serviço inativo', $q$select pg_temp.sl(3)$q$, 'OK=0 - -');
select pg_temp.chk('dia que já passou', $q$select pg_temp.sl(1, null, -1)$q$, 'OK=0 - -');
select pg_temp.chk('além dos dias à frente', $q$select pg_temp.sl(1, null, 31)$q$, 'OK=0 - -');
select pg_temp.chk('último dia permitido tem horários', $q$select (pg_temp.sl(1, null, 30) <> '0 - -')::text$q$, 'OK=true');
select pg_temp.chk('serviço de outra empresa', $q$select count(*)::text from jsonb_array_elements(public.public_booking_slots(pg_temp.slug(), pg_temp.svc(0) , null, pg_temp.dia(3))) $q$, 'OK=0');

-- atendimento aberto, cancelado e bloqueio tiram ou não os horários
insert into public.appointments (company_id, service_id, professional_id, starts_at, ends_at, duration_minutes, price, status) values
  ('bdbdbdbd-1000-0000-0000-00000000000a', 'bdbdbdbd-2000-0000-0000-000000000001', 'bdbdbdbd-6000-0000-0000-000000000001', pg_temp.quando(3, '10:00'), pg_temp.quando(3, '10:30'), 30, 50, 'scheduled'),
  ('bdbdbdbd-1000-0000-0000-00000000000a', 'bdbdbdbd-2000-0000-0000-000000000001', 'bdbdbdbd-6000-0000-0000-000000000001', pg_temp.quando(3, '11:00'), pg_temp.quando(3, '11:30'), 30, 50, 'cancelled');
select pg_temp.chk('atendimento aberto às 10:00 tira só esse horário', $q$select pg_temp.lista(1, '1')$q$, 'OK=09:00,09:30,10:30,11:00,11:30');
select pg_temp.chk('com qualquer profissional o serviço 2 (60 min) perde 09:30 e 10:00', $q$select pg_temp.lista(2)$q$, 'OK=09:00,10:30,11:00');
insert into public.professional_blocks (company_id, professional_id, starts_at, ends_at)
  values ('bdbdbdbd-1000-0000-0000-00000000000a', 'bdbdbdbd-6000-0000-0000-000000000001', pg_temp.quando(3, '09:00'), pg_temp.quando(3, '09:45'));
select pg_temp.chk('bloqueio até 09:45 tira 09:00 e 09:30', $q$select pg_temp.lista(1, '1')$q$, 'OK=10:30,11:00,11:30');
select pg_temp.chk('o bloqueio não afeta a outra profissional', $q$select pg_temp.lista(1, '2')$q$, 'OK=14:00,14:30,15:00,15:30');
select pg_temp.chk('o dia seguinte continua inteiro', $q$select pg_temp.sl(1, '1', 4)$q$, 'OK=6 09:00 11:30');
update public.professional_profiles set active = false where id = 'bdbdbdbd-6000-0000-0000-000000000002';
select pg_temp.chk('profissional inativa não aparece', $q$select pg_temp.sl(1, null, 4)$q$, 'OK=6 09:00 11:30');
update public.professional_profiles set active = true where id = 'bdbdbdbd-6000-0000-0000-000000000002';
select pg_temp.chk('profissional sem expediente cadastrado para o dia não tem horário',
  $q$select pg_temp.consulta('delete from public.professional_availability where professional_id = ''bdbdbdbd-6000-0000-0000-000000000002'' returning 1') || pg_temp.sl(1, '2')$q$, 'OK=10 - -');
insert into public.professional_availability (professional_id, weekday, start_time, end_time)
  select 'bdbdbdbd-6000-0000-0000-000000000002'::uuid, d, '14:00'::time, '16:00'::time from generate_series(0, 6) d;

-- antecedência mínima
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bk_owner","role":"authenticated"}', true);
select pg_temp.chk('antecedência de 168 h esconde o dia de depois de amanhã',
  $q$select (public.save_booking_settings(true, 168, 30, 30, null, array['bdbdbdbd-2000-0000-0000-000000000001', 'bdbdbdbd-2000-0000-0000-000000000002']::uuid[], array['bdbdbdbd-6000-0000-0000-000000000001', 'bdbdbdbd-6000-0000-0000-000000000002']::uuid[])).min_notice_hours::text$q$, 'OK=168');
reset role;
set local role service_role;
select pg_temp.chk('...sem horários no dia 3', $q$select pg_temp.sl(1)$q$, 'OK=0 - -');
select pg_temp.chk('...e com horários no dia 8', $q$select (pg_temp.sl(1, null, 8) <> '0 - -')::text$q$, 'OK=true');
reset role;
set local role authenticated;
select pg_temp.chk('volta para 2 h e passo de 60 min',
  $q$select (public.save_booking_settings(true, 2, 30, 60, null, array['bdbdbdbd-2000-0000-0000-000000000001', 'bdbdbdbd-2000-0000-0000-000000000002']::uuid[], array['bdbdbdbd-6000-0000-0000-000000000001', 'bdbdbdbd-6000-0000-0000-000000000002']::uuid[])).step_minutes::text$q$, 'OK=60');
reset role;
set local role service_role;
select pg_temp.chk('passo de 60 min: horários cheios', $q$select pg_temp.lista(1, '2')$q$, 'OK=14:00,15:00');
reset role;
set local role authenticated;
select pg_temp.chk('volta ao passo de 30 min',
  $q$select (public.save_booking_settings(true, 2, 30, 30, 'Traga um documento', array['bdbdbdbd-2000-0000-0000-000000000001', 'bdbdbdbd-2000-0000-0000-000000000002']::uuid[], array['bdbdbdbd-6000-0000-0000-000000000001', 'bdbdbdbd-6000-0000-0000-000000000002']::uuid[])).step_minutes::text$q$, 'OK=30');

-- ------------------------------------------------------------------ pedidos
reset role;
set local role service_role;
select pg_temp.chk('pedido válido (profissional 1, 10:30)', $q$select pg_temp.pedir('r1', 3, '10:30', 1, '1', '  Maria  Souza ', '(11) 98765-4321', true, null, 'primeira vez')$q$, 'OK=ok');
select pg_temp.chk('guarda o nome limpo, o telefone só com dígitos e 55', $q$select pg_temp.pedido('r1')$q$, 'OK=pending 5511987654321 Maria Souza pro=1 qualquer=false');
select pg_temp.chk('com "qualquer profissional" guarda a primeira livre', $q$select pg_temp.pedir('r2', 3, '14:00', 1, null, 'Joana Lima', '11 91234-5678')$q$, 'OK=ok');
select pg_temp.chk('...e marca que foi "qualquer"', $q$select pg_temp.pedido('r2')$q$, 'OK=pending 5511912345678 Joana Lima pro=2 qualquer=true');
select pg_temp.chk('telefone fixo com 10 dígitos vale', $q$select pg_temp.pedir('r3', 3, '15:00', 1, '2', 'Ana Fixa', '1133334444')$q$, 'OK=ok');
select pg_temp.chk('telefone com +55', $q$select pg_temp.pedir('r4', 3, '15:30', 1, '2', 'Rui Mais', '+55 (11) 97777-6666')$q$, 'OK=ok');
select pg_temp.chk('horário ocupado (10:00)', $q$select pg_temp.pedir('x', 3, '10:00', 1, '1', 'Teste', '11987654321')$q$, 'OK=slot_unavailable');
select pg_temp.chk('horário no meio de um bloqueio', $q$select pg_temp.pedir('x', 3, '09:30', 1, '1', 'Teste', '11987654321')$q$, 'OK=slot_unavailable');
select pg_temp.chk('horário fora do expediente', $q$select pg_temp.pedir('x', 3, '13:00', 1, null, 'Teste', '11987654321')$q$, 'OK=slot_unavailable');
select pg_temp.chk('horário que não é do passo', $q$select pg_temp.pedir('x', 3, '10:45', 1, '1', 'Teste', '11987654321')$q$, 'OK=slot_unavailable');
select pg_temp.chk('serviço fora do link', $q$select pg_temp.pedir('x', 3, '10:30', 4, '1', 'Teste', '11944440000')$q$, 'OK=slot_unavailable');
select pg_temp.chk('serviço de outra empresa', $q$select pg_temp.pedir('x', 3, '10:30', 0, '1', 'Teste', '11944440000')$q$, 'OK=slot_unavailable');
select pg_temp.chk('profissional que não faz o serviço', $q$select pg_temp.pedir('x', 3, '10:30', 2, '2', 'Teste', '11944440000')$q$, 'OK=slot_unavailable');
select pg_temp.chk('dia que passou', $q$select pg_temp.pedir('x', -1, '10:30', 1, '1', 'Teste', '11987654321')$q$, 'OK=slot_unavailable');
select pg_temp.chk('sem o aceite', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'Teste', '11987654321', false)$q$, 'OK=consent');
select pg_temp.chk('aceite nulo', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'Teste', '11987654321', null)$q$, 'OK=consent');
select pg_temp.chk('nome curto demais', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'A', '11987654321')$q$, 'OK=invalid');
select pg_temp.chk('nome longo demais', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', repeat('a', 81), '11987654321')$q$, 'OK=invalid');
select pg_temp.chk('telefone curto', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'Teste', '12345')$q$, 'OK=invalid');
select pg_temp.chk('celular sem o 9', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'Teste', '11887654321')$q$, 'OK=invalid');
select pg_temp.chk('DDD inexistente', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'Teste', '01987654321')$q$, 'OK=invalid');
select pg_temp.chk('telefone com letras', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'Teste', 'abc')$q$, 'OK=invalid');
select pg_temp.chk('observação longa demais', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'Teste', '11987654321', true, null, repeat('n', 301))$q$, 'OK=invalid');
select pg_temp.chk('hash de conexão fora do formato', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'Teste', '11987654321', true, 'meu-ip')$q$, 'OK=invalid');
select pg_temp.chk('endereço que não existe', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'Teste', '11987654321', true, null, null, 'nao-existe-123456')$q$, 'OK=closed');
select pg_temp.chk('mesmo telefone, mesmo horário', $q$select pg_temp.pedir('x', 3, '10:30', 1, '1', 'Maria', '11987654321')$q$, 'OK=duplicate');
select pg_temp.chk('quebra de linha no nome vira espaço', $q$select pg_temp.pedir('r5', 3, '11:00', 1, '1', E'Pedro\nHenrique', '11955554444') || ' ' || pg_temp.pedido('r5')$q$, 'OK=ok pending 5511955554444 Pedro Henrique pro=1 qualquer=false');
-- limite por telefone: 3 pendentes (r1 + dois novos); o quarto é recusado
select pg_temp.chk('mesmo telefone, segundo pedido', $q$select pg_temp.pedir('r6', 3, '11:30', 1, '1', 'Maria Souza', '11987654321')$q$, 'OK=ok');
select pg_temp.chk('mesmo telefone, terceiro pedido', $q$select pg_temp.pedir('r7', 4, '09:00', 1, '1', 'Maria Souza', '11987654321')$q$, 'OK=ok');
select pg_temp.chk('mesmo telefone, quarto pedido', $q$select pg_temp.pedir('x', 4, '09:30', 1, '1', 'Maria Souza', '11987654321')$q$, 'OK=phone_limit');

-- limites por conexão (hash do IP) e sem identificação
select pg_temp.chk('conexão com 5 pedidos na última hora',
  $q$select pg_temp.consulta('insert into public.booking_requests (company_id, service_id, professional_id, starts_at, name, whatsapp, ip_hash, consent_at)
        select ''bdbdbdbd-1000-0000-0000-00000000000a'', pg_temp.svc(1), pg_temp.pro(''1''), pg_temp.quando(20, ''09:00'') + (g || '' minutes'')::interval, ''Fila'', ''55119000000'' || lpad(g::text, 2, ''0''), repeat(''a'', 64), now()
        from generate_series(1, 5) g returning 1')$q$, 'OK=1');
select pg_temp.chk('...o sexto pedido da mesma conexão é recusado', $q$select pg_temp.pedir('x', 4, '10:00', 1, '1', 'Beto', '11944443333', true, repeat('a', 64))$q$, 'OK=rate_limit');
delete from public.booking_requests where name = 'Fila';
select pg_temp.chk('...outra conexão passa', $q$select pg_temp.pedir('r8', 4, '10:00', 1, '1', 'Beto', '11944443333', true, repeat('b', 64))$q$, 'OK=ok');
select pg_temp.chk('conexão com 15 pedidos no dia (fora da última hora)',
  $q$select pg_temp.consulta('insert into public.booking_requests (company_id, service_id, professional_id, starts_at, name, whatsapp, ip_hash, consent_at, created_at)
        select ''bdbdbdbd-1000-0000-0000-00000000000a'', pg_temp.svc(1), pg_temp.pro(''1''), pg_temp.quando(21, ''09:00'') + (g || '' minutes'')::interval, ''Dia'', ''55119100000'' || lpad(g::text, 2, ''0''), repeat(''c'', 64), now(), now() - interval ''3 hours''
        from generate_series(1, 15) g returning 1')$q$, 'OK=1');
select pg_temp.chk('...o próximo da mesma conexão é recusado', $q$select pg_temp.pedir('x', 4, '10:30', 1, '1', 'Caio', '11933332222', true, repeat('c', 64))$q$, 'OK=rate_limit');
delete from public.booking_requests where name = 'Dia';
select pg_temp.chk('sem identificar a conexão: 10 por hora na empresa',
  $q$select pg_temp.consulta('insert into public.booking_requests (company_id, service_id, professional_id, starts_at, name, whatsapp, consent_at)
        select ''bdbdbdbd-1000-0000-0000-00000000000a'', pg_temp.svc(1), pg_temp.pro(''1''), pg_temp.quando(22, ''09:00'') + (g || '' minutes'')::interval, ''Sem ip'', ''55119200000'' || lpad(g::text, 2, ''0''), now()
        from generate_series(1, 10) g returning 1')$q$, 'OK=1');
select pg_temp.chk('...o próximo sem identificação é recusado', $q$select pg_temp.pedir('x', 4, '10:30', 1, '1', 'Caio', '11933332222')$q$, 'OK=rate_limit');
select pg_temp.chk('...mas com conexão identificada passa', $q$select pg_temp.pedir('r9', 4, '10:30', 1, '1', 'Caio', '11933332222', true, repeat('d', 64))$q$, 'OK=ok');
delete from public.booking_requests where name = 'Sem ip';
-- teto de 30 pendentes por empresa
select pg_temp.chk('completa 30 pendentes na empresa',
  $q$select pg_temp.consulta('with falta as (select greatest(0, 30 - (select count(*) from public.booking_requests where company_id = ''bdbdbdbd-1000-0000-0000-00000000000a'' and status = ''pending'')) as n)
        insert into public.booking_requests (company_id, service_id, professional_id, starts_at, name, whatsapp, ip_hash, consent_at)
        select ''bdbdbdbd-1000-0000-0000-00000000000a'', pg_temp.svc(1), pg_temp.pro(''1''), pg_temp.quando(23, ''09:00'') + (g || '' minutes'')::interval, ''Teto'', ''55119300000'' || lpad(g::text, 2, ''0''), repeat(''e'', 64), now()
        from falta, generate_series(1, (select n from falta)) g returning 1')$q$, 'OK=1');
select pg_temp.chk('...com 30 pendentes o próximo é recusado', $q$select pg_temp.pedir('x', 4, '11:00', 1, '1', 'Dani', '11922221111', true, repeat('f', 64))$q$, 'OK=company_limit');
select pg_temp.chk('...a fila tem 30', $q$select pg_temp.consulta('select count(*)::text from public.booking_requests where company_id = ''bdbdbdbd-1000-0000-0000-00000000000a'' and status = ''pending''')$q$, 'OK=30');
delete from public.booking_requests where name in ('Fila', 'Dia', 'Sem ip', 'Teto');

-- vencimento e limpeza
insert into public.booking_requests (id, company_id, service_id, professional_id, starts_at, name, whatsapp, consent_at, created_at)
  values ('bdbdbdbd-9000-0000-0000-000000000001', 'bdbdbdbd-1000-0000-0000-00000000000a', pg_temp.svc(1), pg_temp.pro('1'), pg_temp.quando(5, '09:00'), 'Velho', '5511900001111', now() - interval '49 hours', now() - interval '49 hours');
insert into public.booking_requests (id, company_id, service_id, professional_id, starts_at, name, whatsapp, status, consent_at, created_at, decided_at)
  values ('bdbdbdbd-9000-0000-0000-000000000002', 'bdbdbdbd-1000-0000-0000-00000000000a', pg_temp.svc(1), pg_temp.pro('1'), pg_temp.quando(5, '09:30'), 'Antigo recusado', '5511900002222', 'refused', now() - interval '40 days', now() - interval '40 days', now() - interval '31 days'),
         ('bdbdbdbd-9000-0000-0000-000000000003', 'bdbdbdbd-1000-0000-0000-00000000000a', pg_temp.svc(1), pg_temp.pro('1'), pg_temp.quando(5, '10:00'), 'Recente recusado', '5511900003333', 'refused', now() - interval '10 days', now() - interval '10 days', now() - interval '5 days');
select pg_temp.chk('um pedido novo dispara a limpeza', $q$select pg_temp.pedir('r10', 4, '11:00', 1, '1', 'Eva', '11922221111', true, repeat('f', 64))$q$, 'OK=ok');
select pg_temp.chk('pendente de 49 h venceu', $q$select pg_temp.consulta('select status from public.booking_requests where id = ''bdbdbdbd-9000-0000-0000-000000000001''')$q$, 'OK=expired');
select pg_temp.chk('recusado há 31 dias foi apagado', $q$select pg_temp.consulta('select count(*)::text from public.booking_requests where id = ''bdbdbdbd-9000-0000-0000-000000000002''')$q$, 'OK=0');
select pg_temp.chk('recusado há 5 dias continua', $q$select pg_temp.consulta('select count(*)::text from public.booking_requests where id = ''bdbdbdbd-9000-0000-0000-000000000003''')$q$, 'OK=1');
-- link desligado
reset role;
set local role authenticated;
select pg_temp.chk('dono desliga o link', $q$select (public.save_booking_settings(false, 2, 30, 30, null, array['bdbdbdbd-2000-0000-0000-000000000001']::uuid[], array['bdbdbdbd-6000-0000-0000-000000000001']::uuid[])).enabled::text$q$, 'OK=false');
reset role;
set local role service_role;
select pg_temp.chk('desligado: a página some', $q$select coalesce(public.public_booking_info(pg_temp.slug())::text, 'nulo')$q$, 'OK=nulo');
select pg_temp.chk('desligado: sem horários', $q$select pg_temp.sl(1)$q$, 'OK=0 - -');
select pg_temp.chk('desligado: pedido recusado como "closed"', $q$select pg_temp.pedir('x', 3, '11:00', 1, '1', 'Teste', '11987654321')$q$, 'OK=closed');
reset role;
set local role authenticated;
select pg_temp.chk('liga de novo, agora só com o serviço 1 e a profissional 1',
  $q$select (public.save_booking_settings(true, 2, 30, 30, null, array['bdbdbdbd-2000-0000-0000-000000000001']::uuid[], array['bdbdbdbd-6000-0000-0000-000000000001']::uuid[])).enabled::text$q$, 'OK=true');
reset role;
set local role service_role;
select pg_temp.chk('só o serviço 1 aparece', $q$select jsonb_array_length(public.public_booking_info(pg_temp.slug()) -> 'services')::text || jsonb_array_length(public.public_booking_info(pg_temp.slug()) -> 'professionals')::text$q$, 'OK=11');
select pg_temp.chk('o serviço 2 deixou de ter horários', $q$select pg_temp.sl(2)$q$, 'OK=0 - -');
reset role;
-- assinatura vencida
update public.subscriptions set status = 'expired' where company_id = 'bdbdbdbd-1000-0000-0000-00000000000a';
set local role service_role;
select pg_temp.chk('sem assinatura valendo a página some', $q$select coalesce(public.public_booking_info(pg_temp.slug())::text, 'nulo')$q$, 'OK=nulo');
reset role;
update public.subscriptions set status = 'active' where company_id = 'bdbdbdbd-1000-0000-0000-00000000000a';

-- ------------------------------------------------------------------ aprovar e recusar (equipe)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bk_func","role":"authenticated"}', true);
select pg_temp.chk('funcionário aprova o r1: nasce o cliente e o agendamento', $q$select pg_temp.aprova('r1')$q$, 'OK=approved true');
select pg_temp.chk('cliente novo com o WhatsApp do pedido',
  $q$select pg_temp.consulta('select c.name || '' '' || c.whatsapp from public.customers c where c.company_id = ''bdbdbdbd-1000-0000-0000-00000000000a'' and c.name = ''Maria Souza''')$q$, 'OK=Maria Souza 5511987654321');
select pg_temp.chk('agendamento marcado para o horário pedido',
  $q$select pg_temp.consulta('select a.status || '' '' || a.duration_minutes || '' '' || (a.starts_at = pg_temp.quando(3, ''10:30''))::text || '' '' || right(a.professional_id::text, 1) || '' '' || coalesce(a.notes, ''-'') from public.appointments a join public.booking_requests r on r.appointment_id = a.id join ids on ids.id = r.id where ids.nome = ''r1''')$q$, 'OK=scheduled 30 true 1 primeira vez');
select pg_temp.chk('aprovar de novo', $q$select pg_temp.aprova('r1')$q$, 'ERR=já foi respondido');
select pg_temp.chk('o mesmo WhatsApp de um cliente que já existe: não cria outro', $q$select pg_temp.aprova('r2')$q$, 'OK=approved true');
select pg_temp.chk('...o agendamento é do cliente antigo',
  $q$select pg_temp.consulta('select c.name || '' '' || (select count(*) from public.customers x where x.company_id = c.company_id)::text from public.appointments a join public.booking_requests r on r.appointment_id = a.id join ids on ids.id = r.id join public.customers c on c.id = a.customer_id where ids.nome = ''r2''')$q$, 'OK=BK Cliente Antigo 2');
select pg_temp.chk('trocar a profissional na aprovação por quem não atende nesse horário', $q$select pg_temp.aprova('r3', '1')$q$, 'ERR=fora da disponibilidade');
select pg_temp.chk('...e o pedido continua pendente', $q$select pg_temp.pedido('r3')$q$, 'OK=pending 551133334444 Ana Fixa pro=2 qualquer=false');
reset role;
insert into public.appointments (company_id, service_id, professional_id, starts_at, ends_at, duration_minutes, price, status)
  values ('bdbdbdbd-1000-0000-0000-00000000000a', pg_temp.svc(1), pg_temp.pro('2'), pg_temp.quando(3, '15:30'), pg_temp.quando(3, '16:00'), 30, 50, 'scheduled');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bk_func","role":"authenticated"}', true);
select pg_temp.chk('o horário foi tomado depois do pedido: a aprovação é recusada', $q$select pg_temp.aprova('r4')$q$, 'ERR=já possui agendamento');
select pg_temp.chk('...nada foi gravado', $q$select pg_temp.pedido('r4') || ' ' || pg_temp.consulta('select count(*)::text from public.customers where company_id = ''bdbdbdbd-1000-0000-0000-00000000000a'' and name = ''Rui Mais''')$q$, 'OK=pending 5511977776666 Rui Mais pro=2 qualquer=false 0');
select pg_temp.chk('recusa com motivo', $q$select (q).status || ' ' || (q).refusal_reason from (select public.refuse_booking_request((select id from ids where nome = 'r4'), '  Sem vaga nesse horário ') as q) t$q$, 'OK=refused Sem vaga nesse horário');
select pg_temp.chk('recusar de novo', $q$select (public.refuse_booking_request((select id from ids where nome = 'r4'), null))::text$q$, 'ERR=já foi respondido');
select pg_temp.chk('motivo longo demais', $q$select (public.refuse_booking_request((select id from ids where nome = 'r5'), repeat('m', 201)))::text$q$, 'ERR=Motivo: máximo');
select pg_temp.chk('recusa sem motivo', $q$select (public.refuse_booking_request((select id from ids where nome = 'r5')))::text is not null$q$, 'OK=true');
select pg_temp.chk('o recusado não pode ser aprovado', $q$select pg_temp.aprova('r5')$q$, 'ERR=já foi respondido');
select pg_temp.chk('pedido vencido não pode ser aprovado', $q$select (public.approve_booking_request('bdbdbdbd-9000-0000-0000-000000000001'))::text$q$, 'ERR=já foi respondido');
select pg_temp.chk('pedido que não existe', $q$select (public.approve_booking_request(gen_random_uuid()))::text$q$, 'ERR=Pedido não encontrado');
select pg_temp.chk('a equipe lê os pedidos da empresa', $q$select (count(*) >= 8)::text from public.booking_requests$q$, 'OK=true');
select pg_temp.chk('a equipe lê a configuração', $q$select count(*)::text from public.company_booking_settings$q$, 'OK=1');
select pg_temp.chk('limpar vencidos pela tela da equipe', $q$select public.expire_booking_requests()::text$q$, 'OK=');

-- ------------------------------------------------------------------ segurança
select pg_temp.chk('gravação direta nos pedidos bloqueada', $q$update public.booking_requests set status = 'approved' returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('inserção direta nos pedidos bloqueada', $q$insert into public.booking_requests (company_id, service_id, starts_at, name, whatsapp, consent_at) values (gen_random_uuid(), gen_random_uuid(), now(), 'Xx', '5511999999999', now())$q$, 'ERR=permission denied');
select pg_temp.chk('exclusão direta nos pedidos bloqueada', $q$delete from public.booking_requests returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('gravação direta na configuração bloqueada', $q$update public.company_booking_settings set enabled = true returning 'x'$q$, 'ERR=permission denied');
select pg_temp.chk('funções do visitante fechadas para quem está logado', $q$select public.public_booking_info('x')::text$q$, 'ERR=permission denied');
select pg_temp.chk('horários livres fechados para quem está logado', $q$select public.public_booking_slots('x', gen_random_uuid(), null, current_date)::text$q$, 'ERR=permission denied');
select pg_temp.chk('registrar pedido fechado para quem está logado', $q$select public.public_booking_request('x', gen_random_uuid(), null, now(), 'Nome', '11987654321', null, true, null)::text$q$, 'ERR=permission denied');
select pg_temp.chk('apoio interno fechado', $q$select public.booking_free_slots(gen_random_uuid(), gen_random_uuid(), null, current_date)::text$q$, 'ERR=permission denied');
select set_config('request.jwt.claims', '{"sub":"bk_outro","role":"authenticated"}', true);
select pg_temp.chk('outra empresa não lê pedidos', $q$select count(*)::text from public.booking_requests$q$, 'OK=0');
select pg_temp.chk('outra empresa não lê a configuração', $q$select count(*)::text from public.company_booking_settings$q$, 'OK=0');
select pg_temp.chk('outra empresa não aprova', $q$select pg_temp.aprova('r6')$q$, 'ERR=Pedido não encontrado');
select pg_temp.chk('outra empresa não recusa', $q$select (public.refuse_booking_request((select id from ids where nome = 'r6')))::text$q$, 'ERR=Pedido não encontrado');
select pg_temp.chk('outra empresa liga o link só com o que é dela', $q$select (public.save_booking_settings(true, 2, 30, 30, null, array['bdbdbdbd-2000-0000-0000-000000000001']::uuid[], '{}'))::text$q$, 'ERR=inválido para esta empresa');
select pg_temp.chk('...e o endereço da outra empresa não colide', $q$select (public.save_booking_settings(false, 2, 30, 30, null, '{}', '{}')).slug ~ '^bktest-b-[0-9a-f]{6}$'$q$, 'OK=true');
reset role;
set local role anon;
select pg_temp.chk('visitante não lê pedidos', $q$select count(*)::text from public.booking_requests$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não chama a função da página', $q$select public.public_booking_info('x')::text$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não chama a aprovação', $q$select (public.approve_booking_request(gen_random_uuid()))::text$q$, 'ERR=permission denied');
reset role;

-- apagar a empresa leva tudo junto
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('excluir a empresa com pedidos e configuração',
  $q$with d as (delete from public.companies where id = 'bdbdbdbd-1000-0000-0000-00000000000a' returning 1) select count(*)::text from d$q$, 'OK=1');
select pg_temp.chk('sem sobras', $q$select ((select count(*) from public.booking_requests where company_id = 'bdbdbdbd-1000-0000-0000-00000000000a') + (select count(*) from public.company_booking_settings where company_id = 'bdbdbdbd-1000-0000-0000-00000000000a'))::text$q$, 'OK=0');

do $$
declare v text; f int; p int; t int;
begin
  select count(*) filter (where not ok), count(*) filter (where ok), count(*) into f, p, t from r;
  select string_agg(format('#%s %s => %s', n, label, got), ' | ' order by n) into v from r where not ok;
  raise exception 'RESULT: {"fail": %, "pass": %, "total": %} %', f, p, t, coalesce(v, '');
end $$;
