-- Volta de 20261203010000_anamnese. Recusa se já houver ficha preenchida: apagar dado de saúde tem de ser decisão
-- explícita (use delete_customer_anamnesis ou um backup antes).
begin;

do $$
begin
  if exists (select 1 from public.anamnesis_records) then
    raise exception 'Há fichas de anamnese registradas. Apague-as de propósito antes de voltar esta migration.';
  end if;
end $$;

drop function if exists public.delete_customer_anamnesis(uuid);
drop function if exists public.get_anamnesis(uuid);
drop function if exists public.list_anamnesis(uuid);
drop function if exists public.create_anamnesis(uuid, jsonb, boolean, boolean, text);
drop function if exists public.save_anamnesis_template(uuid, jsonb);
drop function if exists public.set_anamnesis_access(uuid, boolean);
drop function if exists public.anamnesis_access(uuid);
drop table if exists public.anamnesis_records;
drop table if exists public.anamnesis_templates;
alter table public.professional_profiles drop column if exists health_access;

notify pgrst, 'reload schema';
commit;
