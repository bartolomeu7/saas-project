-- Métricas do próprio site (painel do administrador): visitas das páginas públicas, de onde vieram e quem está agora.
-- Sem cookie e sem guardar IP: o "visitante" é um código irreversível que o servidor do site calcula e que muda a cada dia.

create table public.site_visits (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  day date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  visitor text not null check (visitor ~ '^[0-9a-f]{32}$'),
  network text not null check (network ~ '^[0-9a-f]{32}$'), -- só da conexão (também muda a cada dia), para o limite
  path text not null check (char_length(path) between 1 and 200),
  source text check (char_length(source) between 1 and 60), -- null = navegação dentro do próprio site
  country text check (country ~ '^[A-Z]{2}$'),
  device text not null check (device in ('celular', 'tablet', 'computador'))
);
create index site_visits_day_idx on public.site_visits (day);
create index site_visits_created_idx on public.site_visits (created_at);
create index site_visits_visitor_idx on public.site_visits (visitor, created_at);
create index site_visits_network_idx on public.site_visits (network, created_at);

create table public.site_online (
  visitor text primary key check (visitor ~ '^[0-9a-f]{32}$'),
  last_seen timestamptz not null default now(),
  path text not null check (char_length(path) between 1 and 200)
);

alter table public.site_visits enable row level security;
alter table public.site_online enable row level security;
revoke all on public.site_visits, public.site_online from public, anon, authenticated;
grant all on public.site_visits, public.site_online to service_role;

-- Só o servidor do site grava. p_ping = "continuo aqui" (não conta como página vista).
create function public.record_site_visit(
  p_visitor text, p_network text, p_path text, p_source text, p_country text, p_device text, p_ping boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_visitor is null or p_visitor !~ '^[0-9a-f]{32}$' or p_path is null then return; end if;

  -- o "continuo aqui" só renova quem já abriu uma página: não cria visitante online do nada
  if p_ping is true then
    update public.site_online o set last_seen = now(), path = left(p_path, 200) where o.visitor = p_visitor;
    return;
  end if;

  -- tetos contra enxurrada: por visitante, por conexão (trocar o navegador muda o visitante, não a conexão) e no total
  if (select count(*) from public.site_visits v where v.visitor = p_visitor and v.created_at > now() - interval '1 hour') >= 120
     or (select count(*) from public.site_visits v where v.network = p_network and v.created_at > now() - interval '1 hour') >= 300
     or (select count(*) from public.site_visits v where v.created_at > now() - interval '1 hour') >= 5000 then
    return;
  end if;
  insert into public.site_visits (visitor, network, path, source, country, device)
  values (p_visitor, p_network, left(p_path, 200), left(p_source, 60), p_country, p_device);

  insert into public.site_online (visitor, path) values (p_visitor, left(p_path, 200))
  on conflict (visitor) do update set last_seen = now(), path = excluded.path;

  -- faxina ocasional: visitas guardadas por 25 meses (o ano corrente sempre cabe)
  if random() < 0.002 then
    delete from public.site_visits v where v.created_at < now() - interval '25 months';
    delete from public.site_online o where o.last_seen < now() - interval '1 day';
  end if;
end $$;

revoke all on function public.record_site_visit(text, text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.record_site_visit(text, text, text, text, text, text, boolean) to service_role;

-- Tudo o que a aba Métricas mostra, numa consulta só. p_period: hoje | semana | mes | ano.
-- shortcut: soma direto nas visitas; criar resumo diário se passar de alguns milhões de linhas.
create function public.get_platform_metrics(p_period text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_week date;
  v_month date;
  v_year date;
  v_from date;
  v_online_secs integer := public.platform_setting_int('presence_online_seconds', 120);
  v_series jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;

  v_week := date_trunc('week', v_today)::date;
  v_month := date_trunc('month', v_today)::date;
  v_year := date_trunc('year', v_today)::date;
  v_from := case p_period when 'semana' then v_week when 'mes' then v_month when 'ano' then v_year else v_today end;

  if p_period = 'ano' then
    select jsonb_agg(jsonb_build_object('label', to_char(b.d, 'MM/YYYY'), 'visitors', coalesce(x.visitors, 0), 'views', coalesce(x.views, 0)) order by b.d)
      into v_series
    from generate_series(v_year::timestamp, v_today::timestamp, interval '1 month') b(d)
    left join (select date_trunc('month', v.day::timestamp) d, count(distinct v.visitor) visitors, count(*) views
                 from public.site_visits v where v.day >= v_year group by 1) x on x.d = b.d;
  elsif p_period in ('semana', 'mes') then
    select jsonb_agg(jsonb_build_object('label', to_char(b.d, 'DD/MM'), 'visitors', coalesce(x.visitors, 0), 'views', coalesce(x.views, 0)) order by b.d)
      into v_series
    from generate_series(v_from::timestamp, v_today::timestamp, interval '1 day') b(d)
    left join (select v.day::timestamp d, count(distinct v.visitor) visitors, count(*) views
                 from public.site_visits v where v.day >= v_from group by 1) x on x.d = b.d;
  else
    select jsonb_agg(jsonb_build_object('label', lpad(b.h::text, 2, '0') || 'h', 'visitors', coalesce(x.visitors, 0), 'views', coalesce(x.views, 0)) order by b.h)
      into v_series
    from generate_series(0, extract(hour from v_now)::integer) b(h)
    left join (select extract(hour from v.created_at at time zone 'America/Sao_Paulo')::integer h, count(distinct v.visitor) visitors, count(*) views
                 from public.site_visits v where v.day = v_today group by 1) x on x.h = b.h;
  end if;

  return jsonb_build_object(
    'online_site', (select count(*) from public.site_online o where o.last_seen > now() - interval '2 minutes'),
    'online_app', (select count(*) from public.user_presence u where u.last_seen_at >= now() - make_interval(secs => v_online_secs)),
    'online_pages', (select coalesce(jsonb_agg(jsonb_build_object('label', t.path, 'value', t.n) order by t.n desc, t.path), '[]'::jsonb)
                       from (select o.path, count(*) n from public.site_online o where o.last_seen > now() - interval '2 minutes'
                              group by o.path order by 2 desc, 1 limit 5) t),
    -- o código do visitante muda a cada dia: em semana, mês e ano a soma é "visitantes por dia"
    'totals', (select jsonb_build_object(
                  'today', jsonb_build_object('visitors', count(distinct v.visitor) filter (where v.day = v_today), 'views', count(*) filter (where v.day = v_today)),
                  'week', jsonb_build_object('visitors', count(distinct v.visitor) filter (where v.day >= v_week), 'views', count(*) filter (where v.day >= v_week)),
                  'month', jsonb_build_object('visitors', count(distinct v.visitor) filter (where v.day >= v_month), 'views', count(*) filter (where v.day >= v_month)),
                  'year', jsonb_build_object('visitors', count(distinct v.visitor) filter (where v.day >= v_year), 'views', count(*) filter (where v.day >= v_year)))
                 from public.site_visits v where v.day >= least(v_year, v_week)),
    'series', coalesce(v_series, '[]'::jsonb),
    -- origem de cada visitante: a primeira de fora; "Direto" só quando não houve outra
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('label', t.source, 'value', t.n) order by t.n desc, t.source), '[]'::jsonb)
                  from (select coalesce(s.source, 'Direto') source, count(*) n
                          from (select distinct v.visitor from public.site_visits v where v.day >= v_from) a
                          left join (select distinct on (v.visitor) v.visitor, v.source from public.site_visits v
                                      where v.day >= v_from and v.source is not null
                                      order by v.visitor, (v.source = 'Direto'), v.created_at, v.id) s on s.visitor = a.visitor
                         group by 1 order by 2 desc, 1 limit 12) t),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object('label', t.path, 'value', t.n) order by t.n desc, t.path), '[]'::jsonb)
                from (select v.path, count(*) n from public.site_visits v where v.day >= v_from group by v.path order by 2 desc, 1 limit 10) t),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('label', t.device, 'value', t.n) order by t.n desc, t.device), '[]'::jsonb)
                  from (select v.device, count(distinct v.visitor) n from public.site_visits v where v.day >= v_from group by v.device) t),
    'countries', (select coalesce(jsonb_agg(jsonb_build_object('label', t.country, 'value', t.n) order by t.n desc, t.country), '[]'::jsonb)
                    from (select v.country, count(distinct v.visitor) n from public.site_visits v
                           where v.day >= v_from and v.country is not null group by v.country order by 2 desc, 1 limit 8) t),
    'since', (select min(v.created_at) from public.site_visits v),
    'generated_at', now()
  );
end $$;

revoke all on function public.get_platform_metrics(text) from public, anon;
grant execute on function public.get_platform_metrics(text) to authenticated;
