-- Anamnese (etapa 7C do plano). Regras A1–A9 aprovadas em 02/12/2026. Dado de saúde (LGPD art. 11).
--  * Modelo de perguntas por empresa (sim/não, texto, escolha); só dono e administrador editam.
--  * Cada preenchimento é uma ficha nova, com as perguntas e respostas copiadas; não há edição.
--  * Respostas: só dono, administrador e quem eles autorizarem (professional_profiles.health_access, desligado por
--    padrão: todo membro ganha perfil de profissional sozinho, então o perfil não serve de permissão).
--    Os demais membros veem apenas que a ficha existe. Abrir uma ficha fica registrado na auditoria (sem respostas).
--  * Exige a marcação de autorização; de menor de 18 anos, também o nome do responsável que autorizou.
--  * Dono ou administrador apagam as fichas de um cliente.
-- As tabelas de fichas não têm política de leitura: tudo passa pelas funções abaixo.
-- Rollback: supabase/rollback/20261203010000_anamnese.down.sql
begin;

alter table public.professional_profiles add column health_access boolean not null default false;

create table public.anamnesis_templates (
  company_id uuid primary key references public.companies(id) on delete cascade,
  questions jsonb not null,
  updated_by uuid references public.profiles(user_id) on delete set null,
  updated_at timestamptz not null default now()
);
create index anamnesis_templates_updated_by_idx on public.anamnesis_templates (updated_by);

create table public.anamnesis_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  answers jsonb not null,
  is_minor boolean not null default false,
  guardian_name text check (guardian_name is null or char_length(guardian_name) between 3 and 160),
  filled_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  constraint anamnesis_records_guardian check (not is_minor or guardian_name is not null)
);
create index anamnesis_records_company_id_idx on public.anamnesis_records (company_id);
create index anamnesis_records_customer_idx on public.anamnesis_records (customer_id, created_at desc);
create index anamnesis_records_filled_by_idx on public.anamnesis_records (filled_by);

alter table public.anamnesis_templates enable row level security;
alter table public.anamnesis_records enable row level security;

create policy anamnesis_templates_select_members on public.anamnesis_templates
  for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));

revoke all on public.anamnesis_templates, public.anamnesis_records from public, anon, authenticated;
grant select on public.anamnesis_templates to authenticated;
grant all on public.anamnesis_templates, public.anamnesis_records to service_role;

-- ---------------------------------------------------------------- quem sou eu nesta empresa
-- 'manager' (dono/administrador), 'allowed' (autorizado), 'member' (só sabe que a ficha existe) ou null (de fora).
create or replace function public.anamnesis_access(p_company_id uuid)
returns text
language sql
stable
security definer
set search_path to ''
as $function$
  select case
           when cm.role in ('owner', 'admin') then 'manager'
           when exists (select 1 from public.professional_profiles pp
                         where pp.company_member_id = cm.id and pp.company_id = cm.company_id and pp.active and pp.health_access) then 'allowed'
           else 'member'
         end
    from public.company_members cm
   where cm.company_id = p_company_id and cm.user_id = public.current_profile_user_id()
$function$;

create or replace function public.set_anamnesis_access(p_professional_id uuid, p_allowed boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := public.current_profile_user_id();
  v_company uuid;
begin
  if v_user is null then raise exception 'Usuário não autenticado.'; end if;
  select company_id into v_company from public.professional_profiles where id = p_professional_id;
  if v_company is null or public.anamnesis_access(v_company) is distinct from 'manager' then
    raise exception 'Profissional não encontrado.';
  end if;
  update public.professional_profiles set health_access = coalesce(p_allowed, false), updated_at = now() where id = p_professional_id;
  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company, v_user, 'professional', p_professional_id, 'anamnesis.access_changed', jsonb_build_object('allowed', coalesce(p_allowed, false)));
end $function$;

create or replace function public.save_anamnesis_template(p_company_id uuid, p_questions jsonb)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := public.current_profile_user_id();
  v_q jsonb;
  v_clean jsonb := '[]'::jsonb;
  v_label text;
  v_type text;
  v_options jsonb;
begin
  if v_user is null then raise exception 'Usuário não autenticado.'; end if;
  if public.anamnesis_access(p_company_id) is distinct from 'manager' then
    raise exception 'Só o dono ou o gerente editam as perguntas.';
  end if;
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 30 then
    raise exception 'A ficha precisa ter de 1 a 30 perguntas.';
  end if;

  for v_q in select * from jsonb_array_elements(p_questions) loop
    v_label := btrim(coalesce(v_q ->> 'label', ''));
    v_type := v_q ->> 'type';
    if char_length(v_label) not between 3 and 200 then raise exception 'Cada pergunta precisa de 3 a 200 letras.'; end if;
    if v_type is null or v_type not in ('yes_no', 'text', 'choice') then raise exception 'Tipo de pergunta inválido.'; end if;
    v_options := null;
    if v_type = 'choice' then
      if jsonb_typeof(v_q -> 'options') is distinct from 'array' then raise exception 'Pergunta de escolha precisa de opções.'; end if;
      select jsonb_agg(btrim(o) order by n) into v_options
        from jsonb_array_elements_text(v_q -> 'options') with ordinality x(o, n)
       where btrim(o) <> '';
      if coalesce(jsonb_array_length(v_options), 0) not between 2 and 10
         or exists (select 1 from jsonb_array_elements_text(v_options) o where char_length(o) > 60) then
        raise exception 'Pergunta de escolha precisa de 2 a 10 opções de até 60 letras.';
      end if;
    end if;
    v_clean := v_clean || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('label', v_label, 'type', v_type, 'options', v_options)));
  end loop;

  insert into public.anamnesis_templates (company_id, questions, updated_by, updated_at)
  values (p_company_id, v_clean, v_user, now())
  on conflict (company_id) do update set questions = excluded.questions, updated_by = excluded.updated_by, updated_at = now();

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (p_company_id, v_user, 'company', p_company_id, 'anamnesis.template_saved', jsonb_build_object('questions', jsonb_array_length(v_clean)));
end $function$;

create or replace function public.create_anamnesis(
  p_customer_id uuid,
  p_answers jsonb,
  p_authorized boolean,
  p_minor boolean default false,
  p_guardian_name text default null
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := public.current_profile_user_id();
  v_company uuid;
  v_birth date;
  v_minor boolean;
  v_guardian text := nullif(btrim(coalesce(p_guardian_name, '')), '');
  v_a jsonb;
  v_clean jsonb := '[]'::jsonb;
  v_label text;
  v_value text;
  v_answered integer := 0;
  v_id uuid;
begin
  if v_user is null then raise exception 'Usuário não autenticado.'; end if;
  select company_id, birth_date into v_company, v_birth from public.customers where id = p_customer_id;
  if v_company is null or public.anamnesis_access(v_company) is null then raise exception 'Cliente não encontrado.'; end if;
  if public.anamnesis_access(v_company) not in ('manager', 'allowed') then
    raise exception 'Você não tem permissão para preencher fichas de anamnese.';
  end if;
  if p_authorized is not true then raise exception 'Marque que o cliente autorizou o registro.'; end if;

  v_minor := coalesce(p_minor, false)
    or (v_birth is not null and v_birth > ((now() at time zone 'America/Sao_Paulo')::date - interval '18 years')::date);
  if v_minor and (v_guardian is null or char_length(v_guardian) not between 3 and 160) then
    raise exception 'Cliente menor de 18 anos: informe o nome do responsável que autorizou.';
  end if;

  if p_answers is null or jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) not between 1 and 30 then
    raise exception 'Ficha inválida.';
  end if;
  for v_a in select * from jsonb_array_elements(p_answers) loop
    v_label := btrim(coalesce(v_a ->> 'label', ''));
    v_value := btrim(coalesce(v_a ->> 'value', ''));
    if char_length(v_label) not between 1 and 200 then raise exception 'Ficha inválida.'; end if;
    if char_length(v_value) > 1000 then raise exception 'Resposta grande demais (máximo de 1000 letras).'; end if;
    if v_value <> '' then v_answered := v_answered + 1; end if;
    v_clean := v_clean || jsonb_build_array(jsonb_build_object('label', v_label, 'value', v_value));
  end loop;
  if v_answered = 0 then raise exception 'Responda ao menos uma pergunta.'; end if;

  insert into public.anamnesis_records (company_id, customer_id, answers, is_minor, guardian_name, filled_by)
  values (v_company, p_customer_id, v_clean, v_minor, case when v_minor then v_guardian end, v_user)
  returning id into v_id;

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company, v_user, 'customer', p_customer_id, 'anamnesis.created', jsonb_build_object('record_id', v_id));
  return v_id;
end $function$;

-- Existência das fichas (qualquer membro); can_open diz se a pessoa pode ler as respostas.
create or replace function public.list_anamnesis(p_customer_id uuid)
returns table (id uuid, created_at timestamptz, filled_by_name text, can_open boolean)
language sql
stable
security definer
set search_path to ''
as $function$
  select r.id, r.created_at, p.full_name, public.anamnesis_access(r.company_id) in ('manager', 'allowed')
    from public.anamnesis_records r
    left join public.profiles p on p.user_id = r.filled_by
   where r.customer_id = p_customer_id and public.anamnesis_access(r.company_id) is not null
   order by r.created_at desc, r.id
$function$;

create or replace function public.get_anamnesis(p_record_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := public.current_profile_user_id();
  v_row public.anamnesis_records;
begin
  if v_user is null then raise exception 'Usuário não autenticado.'; end if;
  select * into v_row from public.anamnesis_records where id = p_record_id;
  if v_row.id is null or coalesce(public.anamnesis_access(v_row.company_id), '') not in ('manager', 'allowed') then
    raise exception 'Ficha não encontrada.';
  end if;
  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_row.company_id, v_user, 'customer', v_row.customer_id, 'anamnesis.viewed', jsonb_build_object('record_id', v_row.id));
  return jsonb_build_object(
    'id', v_row.id, 'created_at', v_row.created_at, 'answers', v_row.answers,
    'is_minor', v_row.is_minor, 'guardian_name', v_row.guardian_name,
    'filled_by_name', (select full_name from public.profiles where user_id = v_row.filled_by));
end $function$;

create or replace function public.delete_customer_anamnesis(p_customer_id uuid)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := public.current_profile_user_id();
  v_company uuid;
  v_count integer;
begin
  if v_user is null then raise exception 'Usuário não autenticado.'; end if;
  select company_id into v_company from public.customers where id = p_customer_id;
  if v_company is null or public.anamnesis_access(v_company) is null then raise exception 'Cliente não encontrado.'; end if;
  if public.anamnesis_access(v_company) <> 'manager' then raise exception 'Só o dono ou o gerente apagam fichas.'; end if;
  delete from public.anamnesis_records where customer_id = p_customer_id and company_id = v_company;
  get diagnostics v_count = row_count;
  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (v_company, v_user, 'customer', p_customer_id, 'anamnesis.deleted', jsonb_build_object('count', v_count));
  return v_count;
end $function$;

revoke all on function public.anamnesis_access(uuid), public.set_anamnesis_access(uuid, boolean),
  public.save_anamnesis_template(uuid, jsonb), public.create_anamnesis(uuid, jsonb, boolean, boolean, text),
  public.list_anamnesis(uuid), public.get_anamnesis(uuid), public.delete_customer_anamnesis(uuid)
  from public, anon;
grant execute on function public.anamnesis_access(uuid), public.set_anamnesis_access(uuid, boolean),
  public.save_anamnesis_template(uuid, jsonb), public.create_anamnesis(uuid, jsonb, boolean, boolean, text),
  public.list_anamnesis(uuid), public.get_anamnesis(uuid), public.delete_customer_anamnesis(uuid)
  to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
