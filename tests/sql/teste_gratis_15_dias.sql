-- Bateria SQL — teste grátis de 15 dias (20261209160000). Roda SOMENTE no TEST; termina em erro proposital.
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status)
  values ('ffffffff-0000-0000-0000-0000000000f1', 'tg_user', 'TG Usuario', 'tg1@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status)
  values ('ffffffff-1000-0000-0000-0000000000f1', '[TG] Empresa', 'bakery', 'active');
insert into public.trial_signup_events (user_id, ip_hash, outcome) values ('ffffffff-0000-0000-0000-0000000000f1', repeat('a', 64), 'allowed');

create temp table r (n serial, caso text, resultado text, ok boolean);
create function pg_temp.chk(p_caso text, p_got text, p_want text) returns void language sql as $$
  insert into r (caso, resultado, ok) values (p_caso, p_got, p_got = p_want) $$;

select pg_temp.chk('1 plano do teste: 15 dias, selo e destaque',
  (select concat_ws('|', access_duration_days, tagline, highlight, description like '%15 dias%', price, trial, status) from public.plans where code = 'FREE_TRIAL'),
  '15|Promocional de lançamento|value|t|0.00|t|active');

select pg_temp.chk('2 os outros planos não mudam',
  (select string_agg(code || ':' || coalesce(access_duration_days::text, '-') || ':' || coalesce(price::text, '-') || ':' || coalesce(highlight, '-'), ',' order by code)
     from public.plans where code in ('MONTHLY', 'QUARTERLY', 'YEARLY')),
  'MONTHLY:31:89.00:popular,QUARTERLY:93:240.00:-,YEARLY:365:899.00:value');

create temp table g as select public.grant_free_trial_internal('ffffffff-0000-0000-0000-0000000000f1', 'ffffffff-1000-0000-0000-0000000000f1') as ok;
select pg_temp.chk('3 conceder o teste dá 15 dias',
  (select ok::text from g) || '|' ||
  (select round(extract(epoch from (expires_at - starts_at)) / 86400)::text || '|' || status from public.subscriptions where company_id = 'ffffffff-1000-0000-0000-0000000000f1'),
  'true|15|trialing');

select pg_temp.chk('4 a empresa fica liberada até 15 dias à frente',
  (select round(extract(epoch from (access_expires_at - now())) / 86400)::text || '|' || status from public.company_entitlements where company_id = 'ffffffff-1000-0000-0000-0000000000f1'),
  '15|trialing');

do $result$
declare v jsonb;
begin
  select jsonb_build_object('total', count(*), 'pass', count(*) filter (where ok), 'fail', count(*) filter (where ok is not true),
           'falhas', coalesce(jsonb_agg(jsonb_build_object('caso', caso, 'resultado', resultado) order by n) filter (where ok is not true), '[]'::jsonb))
    into v from r;
  raise exception 'RESULT: %', v;
end $result$;
