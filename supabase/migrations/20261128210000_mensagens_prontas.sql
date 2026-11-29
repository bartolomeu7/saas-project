-- Mensagens prontas: o texto de WhatsApp que cada empresa usa para confirmar, lembrar, cobrar e dar parabéns.
-- Sem linha = texto padrão do sistema. Toda a empresa lê (os botões usam o texto); só dono e administrador gravam.
-- Rollback: supabase/rollback/20261128210000_mensagens_prontas.down.sql
begin;

create table public.company_message_templates (
  company_id uuid not null references public.companies(id) on delete cascade,
  kind text not null check (kind in ('confirmation', 'reminder', 'charge', 'birthday')),
  body text not null check (char_length(body) between 1 and 1000),
  updated_by uuid references public.profiles(user_id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (company_id, kind)
);
create index company_message_templates_updated_by_idx on public.company_message_templates (updated_by);

alter table public.company_message_templates enable row level security;

create policy company_message_templates_select_members on public.company_message_templates
  for select to authenticated
  using (company_id in (
    select cm.company_id from public.company_members cm
     where cm.user_id = (select public.current_profile_user_id())
  ));

-- gravar só pela função abaixo
revoke all on public.company_message_templates from public, anon, authenticated;
grant select on public.company_message_templates to authenticated;
grant all on public.company_message_templates to service_role;

-- Texto vazio remove o personalizado (volta ao padrão).
create or replace function public.set_message_template(p_company_id uuid, p_kind text, p_body text)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := public.current_profile_user_id();
  v_body text := nullif(btrim(coalesce(p_body, ''), E' \t\r\n'), '');
begin
  if v_user_id is null then raise exception 'Usuário não autenticado.'; end if;
  if not exists (
    select 1 from public.company_members cm
     where cm.company_id = p_company_id and cm.user_id = v_user_id and cm.role in ('owner', 'admin')
  ) then
    raise exception 'Apenas dono ou administrador podem editar as mensagens.';
  end if;
  if p_kind is null or p_kind not in ('confirmation', 'reminder', 'charge', 'birthday') then
    raise exception 'Tipo de mensagem inválido.';
  end if;
  if char_length(v_body) > 1000 then
    raise exception 'A mensagem pode ter no máximo 1000 caracteres.';
  end if;

  if v_body is null then
    delete from public.company_message_templates t where t.company_id = p_company_id and t.kind = p_kind;
  else
    insert into public.company_message_templates (company_id, kind, body, updated_by, updated_at)
    values (p_company_id, p_kind, v_body, v_user_id, now())
    on conflict (company_id, kind) do update set body = excluded.body, updated_by = excluded.updated_by, updated_at = now();
  end if;

  insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
  values (p_company_id, v_user_id, 'message_template', p_company_id, 'message_template.set',
          jsonb_build_object('kind', p_kind, 'body', v_body));
end
$function$;

revoke all on function public.set_message_template(uuid, text, text) from public, anon;
grant execute on function public.set_message_template(uuid, text, text) to authenticated, service_role;

commit;
