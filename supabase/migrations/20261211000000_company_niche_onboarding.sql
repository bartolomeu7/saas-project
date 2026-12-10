-- =============================================================================
-- Onboarding por tipo de empresa e ramo (fase 1).
--
-- Quatro colunas em companies e uma função de gravação. Empresas que já existem entram como concluídas
-- (onboarding_completed = true, ramo "generico"): a coluna nasce com default true e passa a false só para as novas.
-- A lista de ramos fica no código (src/config/niches.ts); o banco só confere o formato, e ramo desconhecido cai no genérico.
-- Rollback: supabase/rollback/20261211000000_company_niche_onboarding.down.sql
-- =============================================================================
begin;

alter table public.companies
  add column if not exists business_regime text not null default 'nao_informado',
  add column if not exists niche text not null default 'generico',
  add column if not exists niche_custom text,
  add column if not exists onboarding_completed boolean not null default true;

alter table public.companies alter column onboarding_completed set default false;

alter table public.companies drop constraint if exists companies_niche_check;
alter table public.companies add constraint companies_niche_check check (
  business_regime in ('mei', 'me', 'epp', 'cnpj_tecnico', 'outro', 'nao_informado')
  and niche ~ '^[a-z0-9_]{1,40}$'
  and (niche_custom is null or char_length(niche_custom) <= 80)
);

-- Parâmetro nulo = não mexe. p_complete só liga o "concluído", nunca desliga.
create or replace function public.update_company_niche(
  p_business_regime text default null,
  p_niche text default null,
  p_niche_custom text default null,
  p_complete boolean default false
)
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
  v_new public.companies;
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

  select * into v_old from public.companies where id = v_company_id for update;

  update public.companies
  set business_regime = coalesce(p_business_regime, business_regime),
      niche = coalesce(p_niche, niche),
      niche_custom = case when p_niche is null then niche_custom else nullif(btrim(coalesce(p_niche_custom, '')), '') end,
      onboarding_completed = onboarding_completed or coalesce(p_complete, false)
  where id = v_company_id
  returning * into v_new;

  if (v_old.business_regime, v_old.niche, v_old.niche_custom, v_old.onboarding_completed)
     is distinct from (v_new.business_regime, v_new.niche, v_new.niche_custom, v_new.onboarding_completed) then
    insert into public.audit_logs (company_id, actor_user_id, entity_type, entity_id, action, metadata)
    values (
      v_company_id, v_actor, 'company', v_company_id, 'company.niche_updated',
      jsonb_build_object('previous_niche', v_old.niche, 'new_niche', v_new.niche, 'business_regime', v_new.business_regime)
    );
  end if;
end;
$function$;

revoke all on function public.update_company_niche(text, text, text, boolean) from public;
revoke all on function public.update_company_niche(text, text, text, boolean) from anon;
grant execute on function public.update_company_niche(text, text, text, boolean) to authenticated, service_role;

commit;
