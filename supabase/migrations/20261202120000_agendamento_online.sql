-- Agendamento online (etapa 6 do plano do vídeo do concorrente). Regras E1–E10 aprovadas em 02/12/2026.
--  * O cliente da empresa abre um link público e envia um PEDIDO (não um agendamento). A equipe aprova ou recusa.
--  * O pedido não reserva o horário; o conflito é conferido na aprovação, pela mesma create_appointment de sempre.
--  * Nenhuma função nova fica aberta ao visitante no banco: o servidor do app chama as funções "public_booking_*" com a
--    chave de serviço. A equipe (logada) usa as funções de configuração, aprovação e recusa.
--  * Limites contra abuso são decididos aqui, no banco: por conexão (hash do IP), por telefone e por empresa.
--  * Pedido pendente vence em 48 h; pedido recusado ou vencido é apagado em 30 dias.
-- Rollback: supabase/rollback/20261202120000_agendamento_online.down.sql
begin;

-- ---------------------------------------------------------------- tabelas e marcas
alter table public.services add column online_booking boolean not null default false;
alter table public.professional_profiles add column online_booking boolean not null default false;

create table public.company_booking_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  enabled boolean not null default false,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 6 and 60),
  min_notice_hours integer not null default 2 check (min_notice_hours between 0 and 168),
  max_days_ahead integer not null default 30 check (max_days_ahead between 1 and 90),
  step_minutes integer not null default 30 check (step_minutes in (15, 30, 60)),
  notice text check (notice is null or char_length(notice) <= 300),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(user_id) on delete set null
);
create index company_booking_settings_updated_by_idx on public.company_booking_settings (updated_by);

create table public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  -- sem "on delete restrict": barra apagar o que está em uso, sem travar a exclusão em cascata da empresa
  service_id uuid not null references public.services(id),
  professional_id uuid references public.professional_profiles(id),
  any_professional boolean not null default false,
  starts_at timestamptz not null,
  name text not null check (char_length(name) between 2 and 80),
  -- só dígitos, com 55 na frente (12 ou 13 dígitos)
  whatsapp text not null check (whatsapp ~ '^55[0-9]{10,11}$'),
  notes text check (notes is null or char_length(notes) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'refused', 'expired')),
  refusal_reason text check (refusal_reason is null or char_length(refusal_reason) <= 200),
  appointment_id uuid references public.appointments(id) on delete set null,
  -- HMAC do IP (o IP em si nunca é guardado); null = o servidor não soube identificar a conexão
  ip_hash text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$'),
  consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles(user_id) on delete set null
);
create index booking_requests_company_status_idx on public.booking_requests (company_id, status, created_at desc);
create index booking_requests_company_whatsapp_idx on public.booking_requests (company_id, whatsapp);
create index booking_requests_ip_hash_idx on public.booking_requests (ip_hash, created_at);
create index booking_requests_service_id_idx on public.booking_requests (service_id);
create index booking_requests_professional_id_idx on public.booking_requests (professional_id);
create index booking_requests_appointment_id_idx on public.booking_requests (appointment_id);
create index booking_requests_decided_by_idx on public.booking_requests (decided_by);

alter table public.company_booking_settings enable row level security;
alter table public.booking_requests enable row level security;

create policy company_booking_settings_select_members on public.company_booking_settings
  for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));
create policy booking_requests_select_members on public.booking_requests
  for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));

-- gravar só pelas funções abaixo
revoke all on public.company_booking_settings, public.booking_requests from public, anon, authenticated;
grant select on public.company_booking_settings, public.booking_requests to authenticated;
grant all on public.company_booking_settings, public.booking_requests to service_role;

-- ---------------------------------------------------------------- apoio (internas)
-- Empresa ativa e com assinatura valendo.
create or replace function public.booking_company_open(p_company_id uuid)
returns boolean
language sql
stable
set search_path to ''
as $function$
  select exists (select 1 from public.companies c where c.id = p_company_id and c.status = 'active')
     and exists (select 1 from public.subscriptions s
                  where s.company_id = p_company_id and s.status in ('active', 'trialing')
                    and (s.lifetime or s.expires_at is null or s.expires_at > now()))
$function$;

-- Endereço: nome da empresa sem acento e símbolos + sufixo aleatório (não dá para adivinhar o de outra empresa).
create or replace function public.booking_make_slug(p_name text)
returns text
language plpgsql
volatile
set search_path to ''
as $function$
declare
  v_base text;
  v_slug text;
begin
  v_base := regexp_replace(translate(lower(coalesce(p_name, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', '-', 'g');
  v_base := btrim(left(v_base, 30), '-');
  if v_base = '' then v_base := 'agenda'; end if;
  loop
    v_slug := v_base || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6);
    exit when not exists (select 1 from public.company_booking_settings s where s.slug = v_slug);
  end loop;
  return v_slug;
end
$function$;

-- Vence o que passou de 48 h e apaga o recusado ou vencido há mais de 30 dias.
create or replace function public.booking_requests_cleanup()
returns void
language sql
volatile
set search_path to ''
as $function$
  with vencidos as (
    update public.booking_requests set status = 'expired', decided_at = now()
     where status = 'pending' and created_at < now() - interval '48 hours' returning 1)
  delete from public.booking_requests
   where status in ('refused', 'expired') and coalesce(decided_at, created_at) < now() - interval '30 days'
$function$;

-- Horários livres de um dia, no horário de São Paulo, com as mesmas regras que create_appointment aplica
-- (atendimentos abertos, bloqueios e expediente), só que mais estrito: sem expediente cadastrado para o dia, não há horário.
create or replace function public.booking_free_slots(p_company_id uuid, p_service_id uuid, p_professional_id uuid, p_day date)
returns table (starts_at timestamptz, professional_id uuid)
language plpgsql
stable
set search_path to ''
as $function$
declare
  v_set public.company_booking_settings;
  v_service public.services;
  v_today date := public.today_sao_paulo();
begin
  if p_day is null or not public.booking_company_open(p_company_id) then return; end if;
  select * into v_set from public.company_booking_settings s where s.company_id = p_company_id and s.enabled;
  if not found then return; end if;
  select * into v_service from public.services sv
   where sv.id = p_service_id and sv.company_id = p_company_id and sv.status = 'active' and sv.online_booking;
  if not found then return; end if;
  if p_day < v_today or p_day > v_today + v_set.max_days_ahead then return; end if;

  return query
  with pros as (
    select pp.id as pid, pp.display_name, coalesce(ps.duration_override_minutes, v_service.duration_minutes) as dur
      from public.professional_profiles pp
      join public.professional_services ps on ps.professional_id = pp.id and ps.service_id = p_service_id
     where pp.company_id = p_company_id and pp.active and pp.online_booking
       and (p_professional_id is null or pp.id = p_professional_id)
  ),
  janelas as (
    select pr.pid, pr.display_name, pr.dur, av.start_time, av.end_time,
           (extract(epoch from (av.end_time - av.start_time)) / 60)::int as total
      from pros pr
      join public.professional_availability av on av.professional_id = pr.pid and av.active and av.weekday = extract(dow from p_day)::int
     where pr.dur > 0
  ),
  candidatos as (
    select j.pid, j.display_name, j.dur,
           ((p_day + j.start_time) + make_interval(mins => m.m)) at time zone 'America/Sao_Paulo' as ini
      from janelas j
      cross join lateral generate_series(0, j.total - j.dur, v_set.step_minutes) as m(m)
  )
  select distinct on (c.ini) c.ini, c.pid
    from candidatos c
   where c.ini >= now() + make_interval(hours => v_set.min_notice_hours)
     and not exists (select 1 from public.appointments a
                      where a.company_id = p_company_id and a.professional_id = c.pid and a.status in ('scheduled', 'confirmed')
                        and c.ini < a.ends_at and c.ini + make_interval(mins => c.dur) > a.starts_at)
     and not exists (select 1 from public.professional_blocks b
                      where b.company_id = p_company_id and b.professional_id = c.pid
                        and c.ini < b.ends_at and c.ini + make_interval(mins => c.dur) > b.starts_at)
   order by c.ini, c.display_name;
end
$function$;

-- ---------------------------------------------------------------- funções do servidor do app (visitante)
-- Dados da página pública. null = endereço inexistente, link desligado ou empresa sem assinatura: sempre a mesma resposta.
create or replace function public.public_booking_info(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_set public.company_booking_settings;
  v_company public.companies;
begin
  select * into v_set from public.company_booking_settings s where s.slug = lower(btrim(coalesce(p_slug, ''))) and s.enabled;
  if not found or not public.booking_company_open(v_set.company_id) then return null; end if;
  select * into v_company from public.companies c where c.id = v_set.company_id;

  return jsonb_build_object(
    'company', jsonb_build_object('name', v_company.name, 'phone', v_company.phone, 'whatsapp', v_company.whatsapp, 'city', v_company.city),
    'settings', jsonb_build_object('step_minutes', v_set.step_minutes, 'min_notice_hours', v_set.min_notice_hours,
                                   'max_days_ahead', v_set.max_days_ahead, 'notice', v_set.notice),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('id', sv.id, 'name', sv.name, 'duration_minutes', sv.duration_minutes, 'price', sv.sale_price) order by sv.name), '[]'::jsonb)
                   from public.services sv
                  where sv.company_id = v_set.company_id and sv.status = 'active' and sv.online_booking
                    and exists (select 1 from public.professional_services ps join public.professional_profiles pp on pp.id = ps.professional_id
                                 where ps.service_id = sv.id and pp.active and pp.online_booking)),
    'professionals', (select coalesce(jsonb_agg(jsonb_build_object('id', pp.id, 'name', pp.display_name,
                          'service_ids', (select coalesce(jsonb_agg(ps.service_id), '[]'::jsonb) from public.professional_services ps
                                            join public.services sv on sv.id = ps.service_id and sv.status = 'active' and sv.online_booking
                                           where ps.professional_id = pp.id)) order by pp.display_name), '[]'::jsonb)
                        from public.professional_profiles pp
                       where pp.company_id = v_set.company_id and pp.active and pp.online_booking)
  );
end
$function$;

-- Horários livres de um dia (lista vazia para qualquer coisa inválida).
create or replace function public.public_booking_slots(p_slug text, p_service_id uuid, p_professional_id uuid, p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_company_id uuid;
begin
  select s.company_id into v_company_id from public.company_booking_settings s where s.slug = lower(btrim(coalesce(p_slug, ''))) and s.enabled;
  if v_company_id is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('starts_at', f.starts_at, 'time', to_char(f.starts_at at time zone 'America/Sao_Paulo', 'HH24:MI'),
                                                      'professional_id', f.professional_id) order by f.starts_at)
                     from public.booking_free_slots(v_company_id, p_service_id, p_professional_id, p_day) f), '[]'::jsonb);
end
$function$;

-- Registra o pedido. Resposta: {"ok": true, "id": ...} ou {"ok": false, "code": ...}, com code em
-- closed | invalid | consent | slot_unavailable | duplicate | phone_limit | company_limit | rate_limit.
create or replace function public.public_booking_request(
  p_slug text,
  p_service_id uuid,
  p_professional_id uuid,
  p_starts_at timestamptz,
  p_name text,
  p_whatsapp text,
  p_notes text,
  p_consent boolean,
  p_ip_hash text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path to ''
as $function$
declare
  v_set public.company_booking_settings;
  v_name text := btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]+', ' ', 'g'), '\s+', ' ', 'g'));
  v_notes text := nullif(btrim(regexp_replace(regexp_replace(coalesce(p_notes, ''), '[[:cntrl:]]+', ' ', 'g'), '\s+', ' ', 'g')), '');
  v_digits text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_pro uuid;
  v_id uuid;
begin
  select * into v_set from public.company_booking_settings s where s.slug = lower(btrim(coalesce(p_slug, ''))) and s.enabled;
  if not found or not public.booking_company_open(v_set.company_id) then return jsonb_build_object('ok', false, 'code', 'closed'); end if;

  -- celular ou fixo do Brasil, com ou sem 55 na frente
  if length(v_digits) in (10, 11) then v_digits := '55' || v_digits; end if;
  if v_digits !~ '^55[1-9][0-9][0-9]{8,9}$' or (length(v_digits) = 13 and substr(v_digits, 5, 1) <> '9') then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;
  if char_length(v_name) not between 2 and 80 or (v_notes is not null and char_length(v_notes) > 300) or p_starts_at is null
     or p_service_id is null or (p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{64}$') then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;
  if p_consent is not true then return jsonb_build_object('ok', false, 'code', 'consent'); end if;

  -- um pedido por vez por empresa: os limites e o horário conferidos a seguir valem até o fim desta transação
  perform pg_advisory_xact_lock(hashtextextended('booking:' || v_set.company_id::text, 0));
  perform public.booking_requests_cleanup();

  if p_ip_hash is not null then
    if (select count(*) from public.booking_requests r where r.ip_hash = p_ip_hash and r.created_at > now() - interval '1 hour') >= 5
       or (select count(*) from public.booking_requests r where r.ip_hash = p_ip_hash and r.created_at > now() - interval '1 day') >= 15 then
      return jsonb_build_object('ok', false, 'code', 'rate_limit');
    end if;
  elsif (select count(*) from public.booking_requests r where r.company_id = v_set.company_id and r.ip_hash is null and r.created_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'code', 'rate_limit');
  end if;
  if (select count(*) from public.booking_requests r where r.company_id = v_set.company_id and r.status = 'pending') >= 30 then
    return jsonb_build_object('ok', false, 'code', 'company_limit');
  end if;
  if (select count(*) from public.booking_requests r where r.company_id = v_set.company_id and r.whatsapp = v_digits and r.status = 'pending') >= 3 then
    return jsonb_build_object('ok', false, 'code', 'phone_limit');
  end if;
  if exists (select 1 from public.booking_requests r where r.company_id = v_set.company_id and r.whatsapp = v_digits and r.status = 'pending' and r.starts_at = p_starts_at) then
    return jsonb_build_object('ok', false, 'code', 'duplicate');
  end if;

  -- o horário tem de estar entre os livres agora (e o profissional é o primeiro livre, se a pessoa não escolheu)
  select f.professional_id into v_pro
    from public.booking_free_slots(v_set.company_id, p_service_id, p_professional_id, (p_starts_at at time zone 'America/Sao_Paulo')::date) f
   where f.starts_at = p_starts_at
   limit 1;
  if v_pro is null then return jsonb_build_object('ok', false, 'code', 'slot_unavailable'); end if;

  insert into public.booking_requests (company_id, service_id, professional_id, any_professional, starts_at, name, whatsapp, notes, ip_hash, consent_at)
  values (v_set.company_id, p_service_id, v_pro, p_professional_id is null, p_starts_at, v_name, v_digits, v_notes, p_ip_hash, now())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end
$function$;

-- ---------------------------------------------------------------- funções da equipe (logada)
create or replace function public.save_booking_settings(
  p_enabled boolean,
  p_min_notice_hours integer,
  p_max_days_ahead integer,
  p_step_minutes integer,
  p_notice text,
  p_service_ids uuid[],
  p_professional_ids uuid[]
)
returns public.company_booking_settings
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_services uuid[] := coalesce(p_service_ids, '{}');
  v_pros uuid[] := coalesce(p_professional_ids, '{}');
  v_notice text := nullif(btrim(coalesce(p_notice, '')), '');
  v_row public.company_booking_settings;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_company_id is null then raise exception 'Nenhuma empresa encontrada.'; end if;
  if v_role not in ('owner', 'admin') then raise exception 'Apenas dono ou administrador configuram o agendamento online.'; end if;

  if p_min_notice_hours is null or p_min_notice_hours not between 0 and 168 then raise exception 'Antecedência mínima: de 0 a 168 horas.'; end if;
  if p_max_days_ahead is null or p_max_days_ahead not between 1 and 90 then raise exception 'Dias à frente: de 1 a 90.'; end if;
  if p_step_minutes is null or p_step_minutes not in (15, 30, 60) then raise exception 'Intervalo dos horários: 15, 30 ou 60 minutos.'; end if;
  if v_notice is not null and char_length(v_notice) > 300 then raise exception 'Aviso: máximo de 300 caracteres.'; end if;
  if (select count(*) from public.services s where s.company_id = v_company_id and s.id = any(v_services)) <> cardinality(v_services)
     or (select count(*) from public.professional_profiles p where p.company_id = v_company_id and p.id = any(v_pros)) <> cardinality(v_pros) then
    raise exception 'Serviço ou profissional inválido para esta empresa.';
  end if;
  if p_enabled is true and (cardinality(v_services) = 0 or cardinality(v_pros) = 0) then
    raise exception 'Escolha pelo menos um serviço e um profissional para ligar o link.';
  end if;

  insert into public.company_booking_settings (company_id, enabled, slug, min_notice_hours, max_days_ahead, step_minutes, notice, updated_by)
  values (v_company_id, coalesce(p_enabled, false),
          public.booking_make_slug((select c.name from public.companies c where c.id = v_company_id)),
          p_min_notice_hours, p_max_days_ahead, p_step_minutes, v_notice, v_user_id)
  on conflict (company_id) do update
    set enabled = excluded.enabled, min_notice_hours = excluded.min_notice_hours, max_days_ahead = excluded.max_days_ahead,
        step_minutes = excluded.step_minutes, notice = excluded.notice, updated_at = now(), updated_by = excluded.updated_by
  returning * into v_row;

  update public.services s set online_booking = (s.id = any(v_services)) where s.company_id = v_company_id and s.online_booking is distinct from (s.id = any(v_services));
  update public.professional_profiles p set online_booking = (p.id = any(v_pros)) where p.company_id = v_company_id and p.online_booking is distinct from (p.id = any(v_pros));

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company_id, v_user_id, 'company', v_company_id, 'booking.settings_saved',
          jsonb_build_object('enabled', v_row.enabled, 'services', cardinality(v_services), 'professionals', cardinality(v_pros)));
  return v_row;
end
$function$;

-- Aprova o pedido: acha ou cria o cliente pelo WhatsApp e cria o agendamento pela mesma create_appointment de sempre
-- (que confere conflito, bloqueio e expediente). Se o horário não couber mais, nada é gravado.
create or replace function public.approve_booking_request(p_request_id uuid, p_professional_id uuid default null)
returns public.booking_requests
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_req public.booking_requests;
  v_customer uuid;
  v_appt public.appointments;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_company_id is null then raise exception 'Nenhuma empresa encontrada.'; end if;
  if v_role not in ('owner', 'admin', 'employee') then raise exception 'Acesso negado.'; end if;

  perform public.booking_requests_cleanup();
  select * into v_req from public.booking_requests r where r.id = p_request_id and r.company_id = v_company_id for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if v_req.status <> 'pending' then raise exception 'Este pedido já foi respondido ou venceu.'; end if;

  -- cliente: o mesmo WhatsApp (DDD + número) entre os cadastrados; se não houver, cria
  select c.id into v_customer
    from public.customers c
   where c.company_id = v_company_id and c.status = 'active'
     and right(regexp_replace(coalesce(c.whatsapp, c.phone, ''), '\D', '', 'g'), 11) = right(v_req.whatsapp, 11)
   order by c.updated_at desc
   limit 1;
  if v_customer is null then
    insert into public.customers (company_id, name, whatsapp) values (v_company_id, v_req.name, v_req.whatsapp) returning id into v_customer;
  end if;

  v_appt := public.create_appointment(v_customer, v_req.service_id, coalesce(p_professional_id, v_req.professional_id), v_req.starts_at,
                                      null, null, v_req.notes);

  update public.booking_requests
     set status = 'approved', appointment_id = v_appt.id, decided_at = now(), decided_by = v_user_id
   where id = v_req.id returning * into v_req;
  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company_id, v_user_id, 'booking_request', v_req.id, 'booking.approved', jsonb_build_object('appointment_id', v_appt.id));
  return v_req;
end
$function$;

create or replace function public.refuse_booking_request(p_request_id uuid, p_reason text default null)
returns public.booking_requests
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_req public.booking_requests;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  select cm.company_id, cm.role into v_company_id, v_role
    from public.company_members cm where cm.user_id = v_user_id order by cm.created_at asc limit 1;
  if v_company_id is null then raise exception 'Nenhuma empresa encontrada.'; end if;
  if v_role not in ('owner', 'admin', 'employee') then raise exception 'Acesso negado.'; end if;
  if v_reason is not null and char_length(v_reason) > 200 then raise exception 'Motivo: máximo de 200 caracteres.'; end if;

  perform public.booking_requests_cleanup();
  select * into v_req from public.booking_requests r where r.id = p_request_id and r.company_id = v_company_id for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if v_req.status <> 'pending' then raise exception 'Este pedido já foi respondido ou venceu.'; end if;

  update public.booking_requests set status = 'refused', refusal_reason = v_reason, decided_at = now(), decided_by = v_user_id
   where id = v_req.id returning * into v_req;
  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company_id, v_user_id, 'booking_request', v_req.id, 'booking.refused', '{}'::jsonb);
  return v_req;
end
$function$;

-- Tira da fila o que venceu (a tela da equipe chama ao abrir a lista).
create or replace function public.expire_booking_requests()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if public.current_profile_user_id() is null then raise exception 'Usuário não autenticado.'; end if;
  perform public.booking_requests_cleanup();
end
$function$;

-- ---------------------------------------------------------------- permissões das funções
revoke all on function public.booking_company_open(uuid) from public, anon, authenticated;
revoke all on function public.booking_make_slug(text) from public, anon, authenticated;
revoke all on function public.booking_requests_cleanup() from public, anon, authenticated;
revoke all on function public.booking_free_slots(uuid, uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.public_booking_info(text) from public, anon, authenticated;
revoke all on function public.public_booking_slots(text, uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.public_booking_request(text, uuid, uuid, timestamptz, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.booking_company_open(uuid) to service_role;
grant execute on function public.booking_make_slug(text) to service_role;
grant execute on function public.booking_requests_cleanup() to service_role;
grant execute on function public.booking_free_slots(uuid, uuid, uuid, date) to service_role;
grant execute on function public.public_booking_info(text) to service_role;
grant execute on function public.public_booking_slots(text, uuid, uuid, date) to service_role;
grant execute on function public.public_booking_request(text, uuid, uuid, timestamptz, text, text, text, boolean, text) to service_role;

revoke all on function public.save_booking_settings(boolean, integer, integer, integer, text, uuid[], uuid[]) from public, anon;
revoke all on function public.approve_booking_request(uuid, uuid) from public, anon;
revoke all on function public.refuse_booking_request(uuid, text) from public, anon;
revoke all on function public.expire_booking_requests() from public, anon;
grant execute on function public.save_booking_settings(boolean, integer, integer, integer, text, uuid[], uuid[]) to authenticated, service_role;
grant execute on function public.approve_booking_request(uuid, uuid) to authenticated, service_role;
grant execute on function public.refuse_booking_request(uuid, text) to authenticated, service_role;
grant execute on function public.expire_booking_requests() to authenticated, service_role;

commit;
