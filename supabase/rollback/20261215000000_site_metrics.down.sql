-- Volta da 20261215000000_site_metrics (apaga as visitas já registradas).
drop function if exists public.get_platform_metrics(text);
drop function if exists public.record_site_visit(text, text, text, text, text, text, boolean);
drop table if exists public.site_online;
drop table if exists public.site_visits;
