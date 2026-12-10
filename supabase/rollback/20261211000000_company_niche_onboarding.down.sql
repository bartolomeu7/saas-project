-- Volta: remove a função e as colunas do onboarding por ramo. As respostas gravadas se perdem.
-- Publique antes uma versão do site sem a fase 1 (a versão com ela chama a função).
begin;

drop function if exists public.update_company_niche(text, text, text, boolean);

alter table public.companies drop constraint if exists companies_niche_check;
alter table public.companies
  drop column if exists business_regime,
  drop column if exists niche,
  drop column if exists niche_custom,
  drop column if exists onboarding_completed;

commit;
