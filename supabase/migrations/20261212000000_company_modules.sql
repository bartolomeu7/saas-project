-- =============================================================================
-- Módulos por empresa (onboarding fase 2). Guarda só os DESLIGADOS: empresa antiga e módulo novo continuam ligados.
-- Desligar apenas esconde no app (menu, busca, painel); nenhuma permissão ou dado muda.
-- Rollback: supabase/rollback/20261212000000_company_modules.down.sql
-- =============================================================================
begin;

alter table public.companies add column if not exists disabled_modules text[] not null default '{}';

alter table public.companies drop constraint if exists companies_disabled_modules_check;
alter table public.companies add constraint companies_disabled_modules_check check (
  coalesce(array_length(disabled_modules, 1), 0) <= 30
  and array_position(disabled_modules, null) is null
);

-- p_complete só liga o "concluído" do onboarding, nunca desliga.
create or replace function public.update_company_modules(p_disabled text[], p_complete boolean default false)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_actor uuid := public.current_profile_user_id();
  v_company_id uuid;
  v_role public.company_role;
  v_old public.companies;
begin
  if v_actor is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select company_id, role into v_company_id, v_role
  from public.company_members
  where user_id = v_actor
  order by created_at asc
  limit 1;

  if v_company_id is null then
    raise exception 'Nenhuma empresa encontrada.';
  end if;
  if v_role not in ('owner', 'admin') then
    raise exception 'Apenas o proprietário ou um administrador da empresa podem alterar estes dados.';
  end if;
  if p_disabled is null or exists (select 1 from unnest(p_disabled) as m where m is null or m !~ '^[a-z0-9_]{1,40}$') then
    raise exception 'Lista de módulos inválida.';
  end if;

  select * into v_old from public.companies where id = v_company_id for update;

  update public.companies
  set disabled_modules = p_disabled,
      onboarding_completed = onboarding_completed or coalesce(p_complete, false)
  where id = v_company_id;

  if v_old.disabled_modules is distinct from p_disabled then
    insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
    values (
      v_company_id, v_actor, 'company', v_company_id, 'company.niche_updated',
      jsonb_build_object('previous_disabled_modules', v_old.disabled_modules, 'new_disabled_modules', p_disabled)
    );
  end if;
end;
$function$;

revoke all on function public.update_company_modules(text[], boolean) from public;
revoke all on function public.update_company_modules(text[], boolean) from anon;
grant execute on function public.update_company_modules(text[], boolean) to authenticated, service_role;

commit;
