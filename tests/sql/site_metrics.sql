-- =============================================================================
-- Bateria SQL — métricas do site (20261215000000_site_metrics). Rodar em uma CÓPIA do banco. Transação que termina em
-- erro proposital (RESULT: ...): nada persiste.
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('cacacaca-0000-0000-0000-000000000011', 'mt_admin', 'MT Admin', 'mt-admin@example.invalid', 'super_admin', 'active'),
  ('cacacaca-0000-0000-0000-000000000012', 'mt_user', 'MT User', 'mt-user@example.invalid', 'user', 'active');
delete from public.site_visits;
delete from public.site_online;
delete from public.user_presence;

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
create or replace function pg_temp.visita(v text, p text, s text, d text default 'celular', ping boolean default false) returns void language plpgsql as $$
begin perform public.record_site_visit(repeat(v, 32), repeat(v, 32), p, s, 'BR', d, ping); end $$;

-- visitante a: veio do Instagram e navegou (interna); b: entrou direto; c: direto e depois voltou pelo Google
select pg_temp.visita('a', '/', 'Instagram');
select pg_temp.visita('a', '/precos', null);
select pg_temp.visita('b', '/', 'Direto', 'computador');
select pg_temp.visita('c', '/', 'Direto');
select pg_temp.visita('c', '/recursos', 'Google');
select pg_temp.visita('a', '/precos', null, 'celular', true);
select pg_temp.visita('z', '/', 'Direto');
delete from public.site_online where visitor = repeat('z', 32);
select pg_temp.visita('e', '/', null, 'celular', true);
select pg_temp.chk('continuo aqui sem pagina aberta nao cria online', $q$select count(*)::text from public.site_online where visitor = repeat('e', 32)$q$, 'OK=0');
select pg_temp.chk('codigo de visitante invalido e ignorado', $q$select count(*)::text from public.site_visits where visitor like 'z%'$q$, 'OK=0');
select pg_temp.chk('continuo aqui nao conta pagina', $q$select count(*)::text from public.site_visits$q$, 'OK=5');
select pg_temp.chk('um registro de online por visitante', $q$select count(*)::text from public.site_online$q$, 'OK=3');

-- visita de outro ano nao entra nos totais
insert into public.site_visits (created_at, day, visitor, network, path, source, country, device)
values (now() - interval '400 days', current_date - 400, repeat('d', 32), repeat('d', 32), '/', 'Bing', 'BR', 'computador');
insert into public.user_presence (user_id, last_seen_at) values ('cacacaca-0000-0000-0000-000000000012', now());

-- ---------------------------------------------------------------- quem pode
set local role anon;
select pg_temp.chk('anon nao le visitas', $q$select count(*)::text from public.site_visits$q$, 'ERR=permission denied');
select pg_temp.chk('anon nao grava', $q$select public.record_site_visit(repeat('e', 32), repeat('e', 32), '/', 'Direto', 'BR', 'celular', false)::text$q$, 'ERR=permission denied');
select pg_temp.chk('anon nao le metricas', $q$select public.get_platform_metrics('hoje')::text$q$, 'ERR=permission denied');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"mt_user"}', true);
select pg_temp.chk('usuario comum nao ve metricas', $q$select public.get_platform_metrics('hoje')::text$q$, 'ERR=Acesso negado');
select pg_temp.chk('usuario comum nao grava', $q$select public.record_site_visit(repeat('e', 32), repeat('e', 32), '/', 'Direto', 'BR', 'celular', false)::text$q$, 'ERR=permission denied');
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"mt_admin"}', true);

select pg_temp.chk('hoje: 3 visitantes, 5 paginas', $q$select (m -> 'totals' -> 'today' ->> 'visitors') || '/' || (m -> 'totals' -> 'today' ->> 'views') from (select public.get_platform_metrics('hoje') m) x$q$, 'OK=3/5');
select pg_temp.chk('ano: sem a visita antiga', $q$select (public.get_platform_metrics('ano') -> 'totals' -> 'year' ->> 'visitors')$q$, 'OK=3');
select pg_temp.chk('origem: 1 por visitante, direto so sem outra', $q$select string_agg((e ->> 'label') || ':' || (e ->> 'value'), ',' order by e ->> 'label') from jsonb_array_elements(public.get_platform_metrics('hoje') -> 'sources') e$q$, 'OK=Direto:1,Google:1,Instagram:1');
select pg_temp.chk('paginas', $q$select (public.get_platform_metrics('hoje') -> 'pages' -> 0 ->> 'label') || ':' || (public.get_platform_metrics('hoje') -> 'pages' -> 0 ->> 'value')$q$, 'OK=/:3');
select pg_temp.chk('aparelhos', $q$select string_agg((e ->> 'label') || ':' || (e ->> 'value'), ',' order by e ->> 'label') from jsonb_array_elements(public.get_platform_metrics('mes') -> 'devices') e$q$, 'OK=celular:2,computador:1');
select pg_temp.chk('online no site e no sistema', $q$select (m ->> 'online_site') || '/' || (m ->> 'online_app') from (select public.get_platform_metrics('hoje') m) x$q$, 'OK=3/1');
select pg_temp.chk('serie de hoje soma os visitantes da hora', $q$select sum((e ->> 'views')::int)::text from jsonb_array_elements(public.get_platform_metrics('hoje') -> 'series') e$q$, 'OK=5');
select pg_temp.chk('serie da semana', $q$select (jsonb_array_length(public.get_platform_metrics('semana') -> 'series') = extract(isodow from now() at time zone 'America/Sao_Paulo'))::text$q$, 'OK=true');
select pg_temp.chk('serie do mes', $q$select (jsonb_array_length(public.get_platform_metrics('mes') -> 'series') = extract(day from now() at time zone 'America/Sao_Paulo'))::text$q$, 'OK=true');
select pg_temp.chk('serie do ano', $q$select (jsonb_array_length(public.get_platform_metrics('ano') -> 'series') = extract(month from now() at time zone 'America/Sao_Paulo'))::text$q$, 'OK=true');
select pg_temp.chk('periodo desconhecido vira hoje', $q$select (public.get_platform_metrics('x') -> 'totals' -> 'today' ->> 'views')$q$, 'OK=5');
reset role;

-- teto por visitante
select pg_temp.visita('f', '/', 'Direto') from generate_series(1, 130);
select pg_temp.chk('teto de 120 por hora por visitante', $q$select count(*)::text from public.site_visits where visitor = repeat('f', 32)$q$, 'OK=120');
-- mesma conexao trocando de navegador: o teto da conexao segura
select public.record_site_visit(md5(g::text), repeat('9', 32), '/', 'Direto', 'BR', 'celular', false) from generate_series(1, 320) g;
select pg_temp.chk('teto de 300 por hora por conexao', $q$select count(*)::text from public.site_visits where network = repeat('9', 32)$q$, 'OK=300');

do $$
declare total int; falhas int; lista text;
begin
  select count(*), count(*) filter (where not ok), coalesce(string_agg(case when not ok then n || ' ' || label || ' => ' || got end, E'\n' order by n), '') into total, falhas, lista from r;
  raise exception E'RESULT: % casos, % falhas\n%', total, falhas, lista;
end $$;
rollback;
