-- Reverte 20261212000000_company_modules: todos os módulos voltam a aparecer (a escolha das empresas se perde).
begin;

drop function if exists public.update_company_modules(text[], boolean);
alter table public.companies drop constraint if exists companies_disabled_modules_check;
alter table public.companies drop column if exists disabled_modules;

commit;
