-- Catálogo público, fase 3A: avaliações dos clientes (receber e moderar; a loja pública ainda não mostra, isso é a fase 3B).
-- Cada pedido ganha um código secreto (review_token) que o dono manda no WhatsApp quando conclui o pedido. Com ele o cliente avalia UMA vez,
-- sem login. A avaliação nasce "pending": só aparece na loja depois que a empresa aprova (approved) e pode ser ocultada (hidden) e respondida.
-- Só aparece o primeiro nome e a inicial do sobrenome (author). Telefone, número do pedido e código nunca saem do servidor.
-- Funções "public_*": só a chave de serviço do servidor executa (visitante nunca chama direto). Moderar: dono ou administrador.
-- Rollback: supabase/rollback/20261230000000_catalog_reviews.down.sql (apaga as avaliações; pedidos não mudam).
begin;

alter table public.catalog_orders add column review_token uuid not null default gen_random_uuid();
create unique index catalog_orders_review_token_key on public.catalog_orders (review_token);

create table public.catalog_reviews (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  order_id uuid not null unique references public.catalog_orders(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  comment text check (comment is null or char_length(comment) between 1 and 300),
  -- "Maria S.": calculado no banco a partir do nome do pedido
  author text not null check (char_length(author) between 1 and 40),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  reply text check (reply is null or char_length(reply) between 1 and 300),
  replied_at timestamptz,
  -- HMAC do IP (o IP em si nunca é guardado); null = o servidor não soube identificar a conexão
  ip_hash text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$'),
  consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  moderated_at timestamptz,
  moderated_by uuid references public.profiles(user_id) on delete set null,
  check ((reply is null) = (replied_at is null))
);
create index catalog_reviews_company_status_idx on public.catalog_reviews (company_id, status, created_at desc);
create index catalog_reviews_ip_hash_idx on public.catalog_reviews (ip_hash, created_at);
create index catalog_reviews_moderated_by_idx on public.catalog_reviews (moderated_by);

alter table public.catalog_reviews enable row level security;
revoke all on public.catalog_reviews from public, anon, authenticated;
grant select on public.catalog_reviews to authenticated;
grant all on public.catalog_reviews to service_role;
create policy catalog_reviews_select_members on public.catalog_reviews for select to authenticated
  using (company_id in (select cm.company_id from public.company_members cm where cm.user_id = (select public.current_profile_user_id())));

-- ---------------------------------------------------------------- "Maria Silva Souza" -> "Maria S."
create or replace function public.catalog_review_author(p_name text)
returns text
language plpgsql
immutable
set search_path to ''
as $function$
declare
  v_parts text[] := regexp_split_to_array(btrim(coalesce(p_name, '')), '\s+');
begin
  if coalesce(v_parts[1], '') = '' then return 'Cliente'; end if;
  return left(initcap(lower(v_parts[1])), 30)
         || case when cardinality(v_parts) > 1 then ' ' || upper(left(v_parts[cardinality(v_parts)], 1)) || '.' else '' end;
end
$function$;

-- ---------------------------------------------------------------- página de avaliar: o que o cliente vê
-- null = endereço ou código que não existem (mesma resposta para os dois). state: open | not_ready (pedido ainda não concluído) | done.
create or replace function public.public_catalog_review_info(p_slug text, p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_set public.catalog_settings;
  v_order public.catalog_orders;
  v_review public.catalog_reviews;
begin
  v_set := public.catalog_open_settings(p_slug);
  if v_set.company_id is null or p_token is null then return null; end if;
  select * into v_order from public.catalog_orders o where o.review_token = p_token and o.company_id = v_set.company_id;
  if v_order.id is null then return null; end if;
  select * into v_review from public.catalog_reviews r where r.order_id = v_order.id;

  return jsonb_build_object(
    'company', (select c.name from public.companies c where c.id = v_set.company_id),
    'number', v_order.number,
    'state', case when v_review.id is not null then 'done' when v_order.status <> 'concluido' then 'not_ready' else 'open' end,
    'stars', v_review.stars
  );
end
$function$;

-- ---------------------------------------------------------------- enviar a avaliação
-- ok, ou um code: not_found, already, not_ready, invalid, consent, rate_limit.
create or replace function public.public_catalog_review_submit(p_slug text, p_token uuid, p_stars integer, p_comment text, p_consent boolean, p_ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_set public.catalog_settings;
  v_order public.catalog_orders;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  v_set := public.catalog_open_settings(p_slug);
  if v_set.company_id is null or p_token is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  -- trava o pedido: duas avaliações ao mesmo tempo não passam
  select * into v_order from public.catalog_orders o where o.review_token = p_token and o.company_id = v_set.company_id for update;
  if v_order.id is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if exists (select 1 from public.catalog_reviews r where r.order_id = v_order.id) then return jsonb_build_object('ok', false, 'code', 'already'); end if;
  if v_order.status <> 'concluido' then return jsonb_build_object('ok', false, 'code', 'not_ready'); end if;

  if p_stars is null or p_stars not between 1 and 5
     or (v_comment is not null and (char_length(v_comment) > 300 or v_comment ~ '[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]'))
     or (p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{64}$') then
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;
  if p_consent is not true then return jsonb_build_object('ok', false, 'code', 'consent'); end if;

  if p_ip_hash is not null then
    if (select count(*) from public.catalog_reviews r where r.ip_hash = p_ip_hash and r.created_at > now() - interval '10 minutes') >= 5
       or (select count(*) from public.catalog_reviews r where r.ip_hash = p_ip_hash and r.created_at > now() - interval '1 day') >= 20 then
      return jsonb_build_object('ok', false, 'code', 'rate_limit');
    end if;
  elsif (select count(*) from public.catalog_reviews r where r.company_id = v_set.company_id and r.ip_hash is null and r.created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'code', 'rate_limit');
  end if;

  insert into public.catalog_reviews (company_id, order_id, stars, comment, author, ip_hash, consent_at)
  values (v_set.company_id, v_order.id, p_stars, v_comment, public.catalog_review_author(v_order.customer_name), p_ip_hash, now());
  return jsonb_build_object('ok', true);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'code', 'already');
end
$function$;

-- ---------------------------------------------------------------- moderar: aprovar, ocultar e responder (dono ou administrador)
-- p_status: approved | hidden (null = não muda). p_reply: null = não muda; vazio = tira a resposta. A nota e o texto do cliente nunca mudam.
create or replace function public.moderate_catalog_review(p_review uuid, p_status text default null, p_reply text default null)
returns public.catalog_reviews
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid;
  v_company uuid;
  v_row public.catalog_reviews;
  v_reply text := nullif(btrim(coalesce(p_reply, '')), '');
begin
  select e.user_id, e.company_id into v_user, v_company from public._company_editor() e;
  if p_status is not null and p_status not in ('approved', 'hidden') then raise exception 'Situação da avaliação inválida.'; end if;
  if v_reply is not null and (char_length(v_reply) > 300 or v_reply ~ '[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]') then
    raise exception 'Resposta inválida: até 300 caracteres, sem caracteres de controle.';
  end if;

  select * into v_row from public.catalog_reviews r where r.id = p_review and r.company_id = v_company for update;
  if v_row.id is null then raise exception 'Avaliação não encontrada.'; end if;

  update public.catalog_reviews r set
    status = coalesce(p_status, r.status),
    moderated_at = case when p_status is not null and p_status <> r.status then now() else r.moderated_at end,
    moderated_by = case when p_status is not null and p_status <> r.status then v_user else r.moderated_by end,
    reply = case when p_reply is null then r.reply else v_reply end,
    replied_at = case when p_reply is null or v_reply is not distinct from r.reply then r.replied_at when v_reply is null then null else now() end
   where r.id = p_review
  returning * into v_row;
  return v_row;
end
$function$;

revoke all on function public.catalog_review_author(text) from public, anon, authenticated;
revoke all on function public.public_catalog_review_info(text, uuid) from public, anon, authenticated;
revoke all on function public.public_catalog_review_submit(text, uuid, integer, text, boolean, text) from public, anon, authenticated;
revoke all on function public.moderate_catalog_review(uuid, text, text) from public, anon;
grant execute on function public.catalog_review_author(text) to service_role;
grant execute on function public.public_catalog_review_info(text, uuid) to service_role;
grant execute on function public.public_catalog_review_submit(text, uuid, integer, text, boolean, text) to service_role;
grant execute on function public.moderate_catalog_review(uuid, text, text) to authenticated, service_role;

commit;
