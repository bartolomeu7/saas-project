-- =============================================================================
-- Bateria SQL — avaliações do catálogo (20261230000000_catalog_reviews): código secreto do pedido, enviar uma vez, limites,
-- moderar (aprovar, ocultar, responder), permissões e o que nunca pode vazar. Rodar em uma CÓPIA do banco, DEPOIS da migration.
-- Transação que termina em erro proposital (RESULT: ...): nada persiste.
-- Empresa A: dono (1), funcionário (2), administrador (4). Empresa B: outro dono (3).
-- =============================================================================
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

insert into public.profiles (user_id, clerk_user_id, full_name, email, role, status) values
  ('cacacaca-0000-0000-0000-000000000001', 'ct_owner', 'CT Dono', 'ct-owner@example.invalid', 'user', 'active'),
  ('cacacaca-0000-0000-0000-000000000002', 'ct_func', 'CT Func', 'ct-func@example.invalid', 'user', 'active'),
  ('cacacaca-0000-0000-0000-000000000003', 'ct_outro', 'CT Outro', 'ct-outro@example.invalid', 'user', 'active'),
  ('cacacaca-0000-0000-0000-000000000004', 'ct_admin', 'CT Admin', 'ct-admin@example.invalid', 'user', 'active');
insert into public.companies (id, name, business_type, status) values
  ('cacacaca-1000-0000-0000-00000000000a', '[CTTEST] Loja A', 'other', 'active'),
  ('cacacaca-1000-0000-0000-00000000000b', '[CTTEST] Loja B', 'other', 'active');
alter table public.company_members disable trigger company_members_seat_limit;
insert into public.company_members (company_id, user_id, role) values
  ('cacacaca-1000-0000-0000-00000000000a', 'cacacaca-0000-0000-0000-000000000001', 'owner'),
  ('cacacaca-1000-0000-0000-00000000000a', 'cacacaca-0000-0000-0000-000000000002', 'employee'),
  ('cacacaca-1000-0000-0000-00000000000a', 'cacacaca-0000-0000-0000-000000000004', 'admin'),
  ('cacacaca-1000-0000-0000-00000000000b', 'cacacaca-0000-0000-0000-000000000003', 'owner');
insert into public.subscriptions (company_id, plan_id, status, starts_at, expires_at, provider)
  select c, (select id from public.plans order by created_at limit 1), 'active', now(), now() + interval '30 days', 'manual'
    from unnest(array['cacacaca-1000-0000-0000-00000000000a', 'cacacaca-1000-0000-0000-00000000000b']::uuid[]) c;
insert into public.catalog_settings (company_id, enabled, slug) values
  ('cacacaca-1000-0000-0000-00000000000a', true, 'loja-rv'),
  ('cacacaca-1000-0000-0000-00000000000b', true, 'loja-rv-b');

-- pedidos: (empresa, número, nome, etapa)
create temp table ped (company_id uuid, number int, name text, status text);
insert into ped values
  ('cacacaca-1000-0000-0000-00000000000a', 1, 'Maria Silva Souza', 'concluido'),
  ('cacacaca-1000-0000-0000-00000000000a', 2, 'João Pedro', 'novo'),
  ('cacacaca-1000-0000-0000-00000000000a', 3, 'JOSÉ DA SILVA', 'concluido'),
  ('cacacaca-1000-0000-0000-00000000000a', 4, 'ana', 'concluido'),
  ('cacacaca-1000-0000-0000-00000000000a', 5, '  carlos   eduardo  ', 'concluido'),
  ('cacacaca-1000-0000-0000-00000000000a', 6, 'Beatriz Lima', 'concluido'),
  ('cacacaca-1000-0000-0000-00000000000a', 7, 'Paulo Roberto', 'concluido'),
  ('cacacaca-1000-0000-0000-00000000000a', 8, 'Lucia Ferraz', 'concluido'),
  ('cacacaca-1000-0000-0000-00000000000a', 9, 'Rita Campos', 'concluido'),
  ('cacacaca-1000-0000-0000-00000000000a', 10, 'Vera Dias', 'concluido'),
  ('cacacaca-1000-0000-0000-00000000000a', 11, 'Caio Reis', 'em_producao'),
  ('cacacaca-1000-0000-0000-00000000000b', 1, 'Outro Cliente', 'concluido');
insert into ped select 'cacacaca-1000-0000-0000-00000000000a', n, 'Lote ' || n, 'concluido' from generate_series(21, 46) n;
insert into ped select 'cacacaca-1000-0000-0000-00000000000a', n, 'Dia ' || n, 'concluido' from generate_series(60, 81) n;
insert into ped select 'cacacaca-1000-0000-0000-00000000000a', n, 'Ip ' || n, 'concluido' from generate_series(90, 96) n;
insert into public.catalog_orders (company_id, number, customer_name, customer_phone, customer_address, subtotal, delivery_fee, total, payment_method, consent_at, status)
  select company_id, number, name, '5511999990' || lpad(number::text, 3, '0'), '{}'::jsonb, 20, 0, 20, 'pix', now(), status from ped;

create temp table r (n serial, label text, ok boolean, got text);
create temp table marca (t text);
grant all on marca to authenticated;
grant all on r to authenticated, anon, service_role;
grant all on sequence r_n_seq to authenticated, anon, service_role;
create or replace function pg_temp.chk(l text, q text, e text) returns void language plpgsql as $$
declare v text; got text;
begin
  begin execute q into v; got := 'OK=' || coalesce(v, 'null');
  exception when others then got := 'ERR=' || sqlerrm; end;
  insert into r(label, got, ok) values (l, left(got, 240), case when e like 'ERR=%' then got like 'ERR=%' and position(substr(e, 5) in got) > 0 else got = e end);
end $$;
create or replace function pg_temp.como(quem int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', (array['ct_owner', 'ct_func', 'ct_outro', 'ct_admin'])[quem])::text, true);
end $$;
-- código secreto do pedido n (empresa A; b = true: empresa B)
create or replace function pg_temp.tk(n int, b boolean default false) returns uuid language sql security definer as $$
  select review_token from public.catalog_orders where number = n and company_id = case when b then 'cacacaca-1000-0000-0000-00000000000b'::uuid else 'cacacaca-1000-0000-0000-00000000000a'::uuid end $$;
-- envia e devolve só o código ("ok" quando deu certo)
create or replace function pg_temp.enviar(slug text, token uuid, stars int, comentario text, consent boolean default true, ip text default null) returns text language sql as $$
  select coalesce(j ->> 'code', 'ok') from (select public.public_catalog_review_submit(slug, token, stars, comentario, consent, ip) j) x $$;
create or replace function pg_temp.info(slug text, token uuid) returns text language sql as $$
  select coalesce(public.public_catalog_review_info(slug, token)::text, 'nulo') $$;
-- o que ficou gravado da avaliação do pedido n: "situação|nota|autor|comentário|resposta|moderada"
create or replace function pg_temp.rev(n int) returns text language sql security definer as $$
  select r.status || '|' || r.stars || '|' || r.author || '|' || coalesce(r.comment, '-') || '|' || coalesce(r.reply, '-') || '|' || (r.moderated_by is not null)::text
    from public.catalog_reviews r join public.catalog_orders o on o.id = r.order_id where o.number = n and o.company_id = 'cacacaca-1000-0000-0000-00000000000a' $$;
create or replace function pg_temp.rid(n int) returns uuid language sql security definer as $$
  select r.id from public.catalog_reviews r join public.catalog_orders o on o.id = r.order_id where o.number = n and o.company_id = 'cacacaca-1000-0000-0000-00000000000a' $$;
create or replace function pg_temp.repliedat(n int) returns text language sql security definer as $$
  select coalesce(r.replied_at::text, 'nulo') from public.catalog_reviews r join public.catalog_orders o on o.id = r.order_id where o.number = n and o.company_id = 'cacacaca-1000-0000-0000-00000000000a' $$;
create or replace function pg_temp.moderar(n int, st text, resp text) returns text language sql as $$
  select (public.moderate_catalog_review(pg_temp.rid(n), st, resp)).status $$;
create or replace function pg_temp.contar() returns text language sql security definer as $$ select count(*)::text from public.catalog_reviews $$;
-- lote: envia 1 avaliação por pedido, de first a last, e devolve "oks=N ultimo=código"
create or replace function pg_temp.lote(first int, last int, ip text) returns text language plpgsql as $$
declare v_ok int := 0; v_code text; n int;
begin
  for n in first..last loop
    v_code := pg_temp.enviar('loja-rv', pg_temp.tk(n), 5, null, true, ip);
    if v_code = 'ok' then v_ok := v_ok + 1; end if;
  end loop;
  return 'oks=' || v_ok || ' ultimo=' || v_code;
end $$;

-- ---------------------------------------------------------------- códigos dos pedidos
select pg_temp.chk('todo pedido tem código', $q$select count(*) filter (where review_token is null)::text from public.catalog_orders$q$, 'OK=0');
select pg_temp.chk('códigos são todos diferentes', $q$select (count(*) = count(distinct review_token))::text from public.catalog_orders$q$, 'OK=true');
select pg_temp.chk('índice único no código', $q$select count(*)::text from pg_indexes where indexname = 'catalog_orders_review_token_key' and indexdef like 'CREATE UNIQUE%'$q$, 'OK=1');
select pg_temp.chk('o código não é o id do pedido', $q$select count(*)::text from public.catalog_orders where review_token = id$q$, 'OK=0');

-- ---------------------------------------------------------------- página de avaliar (info)
select pg_temp.chk('info: pedido concluído abre', $q$select public.public_catalog_review_info('loja-rv', pg_temp.tk(1)) ->> 'state'$q$, 'OK=open');
select pg_temp.chk('info: traz o nome da loja e o número do pedido', $q$select (public.public_catalog_review_info('loja-rv', pg_temp.tk(1)) ->> 'company') || '|' || (public.public_catalog_review_info('loja-rv', pg_temp.tk(1)) ->> 'number')$q$, 'OK=[CTTEST] Loja A|1');
select pg_temp.chk('info: pedido ainda não concluído', $q$select public.public_catalog_review_info('loja-rv', pg_temp.tk(2)) ->> 'state'$q$, 'OK=not_ready');
select pg_temp.chk('info: pedido em produção também não', $q$select public.public_catalog_review_info('loja-rv', pg_temp.tk(11)) ->> 'state'$q$, 'OK=not_ready');
select pg_temp.chk('info: código que não existe', $q$select pg_temp.info('loja-rv', gen_random_uuid())$q$, 'OK=nulo');
select pg_temp.chk('info: sem código', $q$select pg_temp.info('loja-rv', null)$q$, 'OK=nulo');
select pg_temp.chk('info: código da empresa B no endereço da A', $q$select pg_temp.info('loja-rv', pg_temp.tk(1, true))$q$, 'OK=nulo');
select pg_temp.chk('info: endereço da loja que não existe', $q$select pg_temp.info('nao-existe', pg_temp.tk(1))$q$, 'OK=nulo');
select pg_temp.chk('info: só devolve company, number, state e stars', $q$select string_agg(k, ',' order by k) from jsonb_object_keys(public.public_catalog_review_info('loja-rv', pg_temp.tk(1))) k$q$, 'OK=company,number,stars,state');
select pg_temp.chk('info: não vaza telefone nem nome do cliente', $q$select (public.public_catalog_review_info('loja-rv', pg_temp.tk(1))::text ~ '5511999990|Maria|Silva|Souza')::text$q$, 'OK=false');
update public.catalog_settings set enabled = false where company_id = 'cacacaca-1000-0000-0000-00000000000a';
select pg_temp.chk('info: catálogo desligado = como se não existisse', $q$select pg_temp.info('loja-rv', pg_temp.tk(1))$q$, 'OK=nulo');
select pg_temp.chk('enviar: catálogo desligado', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), 5, 'ótimo')$q$, 'OK=not_found');
update public.catalog_settings set enabled = true where company_id = 'cacacaca-1000-0000-0000-00000000000a';

-- ---------------------------------------------------------------- enviar: o que recusa
select pg_temp.chk('enviar: pedido não concluído', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(2), 5, 'bom')$q$, 'OK=not_ready');
select pg_temp.chk('enviar: código que não existe', $q$select pg_temp.enviar('loja-rv', gen_random_uuid(), 5, 'bom')$q$, 'OK=not_found');
select pg_temp.chk('enviar: sem código', $q$select pg_temp.enviar('loja-rv', null, 5, 'bom')$q$, 'OK=not_found');
select pg_temp.chk('enviar: código da empresa B no endereço da A', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1, true), 5, 'bom')$q$, 'OK=not_found');
select pg_temp.chk('enviar: endereço que não existe', $q$select pg_temp.enviar('nao-existe', pg_temp.tk(1), 5, 'bom')$q$, 'OK=not_found');
select pg_temp.chk('enviar: nota 0', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), 0, 'bom')$q$, 'OK=invalid');
select pg_temp.chk('enviar: nota 6', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), 6, 'bom')$q$, 'OK=invalid');
select pg_temp.chk('enviar: nota negativa', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), -1, 'bom')$q$, 'OK=invalid');
select pg_temp.chk('enviar: sem nota', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), null, 'bom')$q$, 'OK=invalid');
select pg_temp.chk('enviar: comentário de 301 letras', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), 5, repeat('a', 301))$q$, 'OK=invalid');
select pg_temp.chk('enviar: caractere de controle no comentário', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), 5, 'bom' || chr(7) || 'dia')$q$, 'OK=invalid');
select pg_temp.chk('enviar: marca de IP mal formada', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), 5, 'bom', true, 'xyz')$q$, 'OK=invalid');
select pg_temp.chk('enviar: sem consentimento', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), 5, 'bom', false)$q$, 'OK=consent');
select pg_temp.chk('enviar: consentimento nulo', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), 5, 'bom', null)$q$, 'OK=consent');
select pg_temp.chk('nada foi gravado pelas recusas', $q$select pg_temp.contar()$q$, 'OK=0');

-- ---------------------------------------------------------------- enviar: o que aceita
select pg_temp.chk('enviar: nota e comentário', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), 5, '  Muito bom, chegou quente!  ', true, repeat('a', 64))$q$, 'OK=ok');
select pg_temp.chk('gravou pendente, com autor curto e comentário aparado', $q$select pg_temp.rev(1)$q$, 'OK=pending|5|Maria S.|Muito bom, chegou quente!|-|false');
select pg_temp.chk('gravou o aceite e a marca da conexão', $q$select (r.consent_at is not null)::text || ' ' || r.ip_hash from public.catalog_reviews r join public.catalog_orders o on o.id = r.order_id where o.number = 1 and o.company_id = 'cacacaca-1000-0000-0000-00000000000a'$q$, 'OK=true ' || repeat('a', 64));
select pg_temp.chk('segunda avaliação do mesmo pedido', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(1), 1, 'mudei de ideia')$q$, 'OK=already');
select pg_temp.chk('a primeira não mudou', $q$select pg_temp.rev(1)$q$, 'OK=pending|5|Maria S.|Muito bom, chegou quente!|-|false');
select pg_temp.chk('info depois de avaliar: done com a nota', $q$select (public.public_catalog_review_info('loja-rv', pg_temp.tk(1)) ->> 'state') || ' ' || (public.public_catalog_review_info('loja-rv', pg_temp.tk(1)) ->> 'stars')$q$, 'OK=done 5');
select pg_temp.chk('autor: nome em maiúsculas com "da"', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(3), 4, null) || ' ' || pg_temp.rev(3)$q$, 'OK=ok pending|4|José S.|-|-|false');
select pg_temp.chk('autor: um nome só', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(4), 3, '') || ' ' || pg_temp.rev(4)$q$, 'OK=ok pending|3|Ana|-|-|false');
select pg_temp.chk('autor: espaços sobrando', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(5), 2, '   ') || ' ' || pg_temp.rev(5)$q$, 'OK=ok pending|2|Carlos E.|-|-|false');
select pg_temp.chk('comentário de exatamente 300 letras', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(6), 5, repeat('é', 300))$q$, 'OK=ok');
select pg_temp.chk('com quebra de linha e tab', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(7), 4, E'linha 1\n\tlinha 2') || ' ' || pg_temp.rev(7)$q$, E'OK=ok pending|4|Paulo R.|linha 1\n\tlinha 2|-|false');
select pg_temp.chk('HTML e aspas ficam como texto, sem mexer', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(8), 1, '<script>alert("x")</script> ''quote''') || ' ' || pg_temp.rev(8)$q$, 'OK=ok pending|1|Lucia F.|<script>alert("x")</script> ''quote''|-|false');
select pg_temp.chk('autor: só funciona a função direto (vazio vira Cliente)', $q$select public.catalog_review_author('   ') || '|' || public.catalog_review_author(null) || '|' || public.catalog_review_author(repeat('a', 50) || ' Silva')$q$, 'OK=Cliente|Cliente|' || initcap(repeat('a', 30)) || ' S.');
select pg_temp.chk('só as 7 válidas foram gravadas', $q$select pg_temp.contar()$q$, 'OK=7');

-- ---------------------------------------------------------------- limites
select pg_temp.chk('limite por conexão: 5 em 10 minutos, a 6ª recusa', $q$select pg_temp.lote(90, 95, repeat('b', 64))$q$, 'OK=oks=5 ultimo=rate_limit');
select pg_temp.chk('outra conexão não é afetada', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(96), 5, null, true, repeat('c', 64))$q$, 'OK=ok');
insert into public.catalog_reviews (company_id, order_id, stars, author, ip_hash, consent_at, created_at)
  select o.company_id, o.id, 5, 'Dia', repeat('d', 64), now(), now() - interval '2 hours'
    from public.catalog_orders o where o.company_id = 'cacacaca-1000-0000-0000-00000000000a' and o.number between 60 and 79;
select pg_temp.chk('limite por conexão: 20 em um dia', $q$select pg_temp.enviar('loja-rv', pg_temp.tk(80), 5, null, true, repeat('d', 64))$q$, 'OK=rate_limit');
select pg_temp.chk('sem marca de conexão: 20 por hora na loja (6 já feitas), recusa a partir da 21ª', $q$select pg_temp.lote(21, 46, null)$q$, 'OK=oks=14 ultimo=rate_limit');

-- ---------------------------------------------------------------- moderar: quem pode
set local role authenticated;
select pg_temp.como(2);
select pg_temp.chk('funcionário não aprova', $q$select pg_temp.moderar(1, 'approved', null)$q$, 'ERR=Apenas o proprietário ou um administrador');
select pg_temp.como(3);
select pg_temp.chk('dono de outra empresa não acha a avaliação', $q$select pg_temp.moderar(1, 'approved', null)$q$, 'ERR=Avaliação não encontrada');
select pg_temp.como(1);
select pg_temp.chk('dono aprova', $q$select pg_temp.moderar(1, 'approved', null) || ' ' || pg_temp.rev(1)$q$, 'OK=approved approved|5|Maria S.|Muito bom, chegou quente!|-|true');
select pg_temp.chk('dono oculta', $q$select pg_temp.moderar(1, 'hidden', null)$q$, 'OK=hidden');
select pg_temp.chk('dono aprova de novo', $q$select pg_temp.moderar(1, 'approved', null)$q$, 'OK=approved');
select pg_temp.chk('situação "pending" não vale', $q$select pg_temp.moderar(1, 'pending', null)$q$, 'ERR=Situação da avaliação inválida');
select pg_temp.chk('situação qualquer não vale', $q$select pg_temp.moderar(1, 'xyz', null)$q$, 'ERR=Situação da avaliação inválida');
select pg_temp.chk('avaliação que não existe', $q$select (public.moderate_catalog_review(gen_random_uuid(), 'approved', null)).status$q$, 'ERR=Avaliação não encontrada');
select pg_temp.chk('nota e texto do cliente nunca mudam', $q$select pg_temp.rev(1)$q$, 'OK=approved|5|Maria S.|Muito bom, chegou quente!|-|true');

-- ---------------------------------------------------------------- moderar: resposta
select pg_temp.chk('responder grava a resposta', $q$select pg_temp.moderar(1, null, '  Obrigado, volte sempre!  ') || ' ' || pg_temp.rev(1)$q$, 'OK=approved approved|5|Maria S.|Muito bom, chegou quente!|Obrigado, volte sempre!|true');
insert into marca values (pg_temp.repliedat(1));
select pg_temp.chk('a resposta tem hora', $q$select (t <> 'nulo')::text from marca$q$, 'OK=true');
select pg_temp.chk('repetir a mesma resposta não muda a hora', $q$select pg_temp.moderar(1, 'approved', 'Obrigado, volte sempre!') || ' ' || (pg_temp.repliedat(1) = (select t from marca))::text$q$, 'OK=approved true');
select pg_temp.chk('resposta nula não mexe na resposta', $q$select pg_temp.moderar(1, 'hidden', null) || ' ' || pg_temp.rev(1)$q$, 'OK=hidden hidden|5|Maria S.|Muito bom, chegou quente!|Obrigado, volte sempre!|true');
select pg_temp.chk('resposta nova troca o texto', $q$select pg_temp.moderar(1, null, 'Valeu!') || ' ' || pg_temp.rev(1)$q$, 'OK=hidden hidden|5|Maria S.|Muito bom, chegou quente!|Valeu!|true');
select pg_temp.chk('resposta vazia tira a resposta e a hora', $q$select pg_temp.moderar(1, null, '   ') || ' ' || pg_temp.rev(1) || ' ' || pg_temp.repliedat(1)$q$, 'OK=hidden hidden|5|Maria S.|Muito bom, chegou quente!|-|true nulo');
select pg_temp.chk('resposta de 301 letras', $q$select pg_temp.moderar(1, null, repeat('a', 301))$q$, 'ERR=Resposta inválida');
select pg_temp.chk('resposta com caractere de controle', $q$select pg_temp.moderar(1, null, 'oi' || chr(1))$q$, 'ERR=Resposta inválida');
select pg_temp.chk('resposta de 300 letras', $q$select pg_temp.moderar(1, null, repeat('r', 300))$q$, 'OK=hidden');
select pg_temp.como(4);
select pg_temp.chk('administrador também modera', $q$select pg_temp.moderar(3, 'approved', null)$q$, 'OK=approved');
select pg_temp.chk('o administrador fica registrado', $q$select pg_temp.rev(3)$q$, 'OK=approved|4|José S.|-|-|true');

-- ---------------------------------------------------------------- quem lê e quem escreve na tabela
select pg_temp.como(1);
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role authenticated;
select pg_temp.como(1);
select pg_temp.chk('dono vê todas as da empresa A', $q$select (count(*)::text = pg_temp.contar() and count(*) > 0)::text from public.catalog_reviews$q$, 'OK=true');
select pg_temp.como(2);
select pg_temp.chk('funcionário também lê (é da empresa)', $q$select (count(*)::text = pg_temp.contar() and count(*) > 0)::text from public.catalog_reviews$q$, 'OK=true');
select pg_temp.como(3);
select pg_temp.chk('dono de outra empresa não vê nenhuma', $q$select count(*)::text from public.catalog_reviews$q$, 'OK=0');
select pg_temp.como(1);
select pg_temp.chk('ninguém grava direto: insert', $q$with u as (insert into public.catalog_reviews (company_id, order_id, stars, author, consent_at) select company_id, id, 5, 'X', now() from public.catalog_orders where number = 9 returning 1) select count(*)::text from u$q$, 'ERR=permission denied');
select pg_temp.chk('ninguém grava direto: update', $q$with u as (update public.catalog_reviews set status = 'approved' returning 1) select count(*)::text from u$q$, 'ERR=permission denied');
select pg_temp.chk('ninguém grava direto: delete', $q$with u as (delete from public.catalog_reviews returning 1) select count(*)::text from u$q$, 'ERR=permission denied');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- ---------------------------------------------------------------- visitante e funções
set local role anon;
select pg_temp.chk('visitante não lê a tabela', $q$select count(*)::text from public.catalog_reviews$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não executa a página de avaliar', $q$select public.public_catalog_review_info('loja-rv', pg_temp.tk(1))::text$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não envia avaliação', $q$select public.public_catalog_review_submit('loja-rv', pg_temp.tk(9), 5, 'oi', true, null)::text$q$, 'ERR=permission denied');
select pg_temp.chk('visitante não modera', $q$select (public.moderate_catalog_review(pg_temp.rid(1), 'approved', null)).status$q$, 'ERR=permission denied');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.chk('logado não executa as funções públicas', $q$select has_function_privilege('authenticated', 'public.public_catalog_review_info(text,uuid)', 'execute')::text || has_function_privilege('authenticated', 'public.public_catalog_review_submit(text,uuid,integer,text,boolean,text)', 'execute')::text || has_function_privilege('authenticated', 'public.catalog_review_author(text)', 'execute')::text$q$, 'OK=falsefalsefalse');
select pg_temp.chk('serviço executa as funções públicas', $q$select has_function_privilege('service_role', 'public.public_catalog_review_info(text,uuid)', 'execute')::text || has_function_privilege('service_role', 'public.public_catalog_review_submit(text,uuid,integer,text,boolean,text)', 'execute')::text$q$, 'OK=truetrue');
select pg_temp.chk('moderar: logado sim, visitante não', $q$select has_function_privilege('authenticated', 'public.moderate_catalog_review(uuid,text,text)', 'execute')::text || has_function_privilege('anon', 'public.moderate_catalog_review(uuid,text,text)', 'execute')::text$q$, 'OK=truefalse');
select pg_temp.chk('as 4 funções têm o caminho de busca fixo', $q$select count(*)::text from pg_proc where proname in ('catalog_review_author', 'public_catalog_review_info', 'public_catalog_review_submit', 'moderate_catalog_review') and exists (select 1 from unnest(proconfig) c where c like 'search_path=%')$q$, 'OK=4');
select pg_temp.chk('só existe uma versão de cada função', $q$select count(*)::text from pg_proc where proname in ('catalog_review_author', 'public_catalog_review_info', 'public_catalog_review_submit', 'moderate_catalog_review')$q$, 'OK=4');

-- ---------------------------------------------------------------- tabela: regras que o banco garante
select pg_temp.chk('tabela: nota 9', $q$with u as (insert into public.catalog_reviews (company_id, order_id, stars, author, consent_at) select company_id, id, 9, 'X', now() from public.catalog_orders where number = 10 and company_id = 'cacacaca-1000-0000-0000-00000000000a' returning 1) select count(*)::text from u$q$, 'ERR=catalog_reviews_stars_check');
select pg_temp.chk('tabela: situação inventada', $q$with u as (insert into public.catalog_reviews (company_id, order_id, stars, author, status, consent_at) select company_id, id, 5, 'X', 'foo', now() from public.catalog_orders where number = 10 and company_id = 'cacacaca-1000-0000-0000-00000000000a' returning 1) select count(*)::text from u$q$, 'ERR=catalog_reviews_status_check');
select pg_temp.chk('tabela: comentário de 301', $q$with u as (insert into public.catalog_reviews (company_id, order_id, stars, author, comment, consent_at) select company_id, id, 5, 'X', repeat('a', 301), now() from public.catalog_orders where number = 10 and company_id = 'cacacaca-1000-0000-0000-00000000000a' returning 1) select count(*)::text from u$q$, 'ERR=catalog_reviews_comment_check');
select pg_temp.chk('tabela: resposta sem hora', $q$with u as (update public.catalog_reviews set reply = 'oi', replied_at = null where order_id = (select id from public.catalog_orders where number = 3 and company_id = 'cacacaca-1000-0000-0000-00000000000a') returning 1) select count(*)::text from u$q$, 'ERR=catalog_reviews_check');
select pg_temp.chk('tabela: duas avaliações do mesmo pedido', $q$with u as (insert into public.catalog_reviews (company_id, order_id, stars, author, consent_at) select company_id, id, 5, 'X', now() from public.catalog_orders where number = 1 and company_id = 'cacacaca-1000-0000-0000-00000000000a' returning 1) select count(*)::text from u$q$, 'ERR=catalog_reviews_order_id_key');
select pg_temp.chk('tabela: marca de IP mal formada', $q$with u as (insert into public.catalog_reviews (company_id, order_id, stars, author, ip_hash, consent_at) select company_id, id, 5, 'X', 'zz', now() from public.catalog_orders where number = 10 and company_id = 'cacacaca-1000-0000-0000-00000000000a' returning 1) select count(*)::text from u$q$, 'ERR=catalog_reviews_ip_hash_check');
select pg_temp.chk('apagar a empresa leva as avaliações junto (cascata)', $q$select confdeltype::text from pg_constraint where conrelid = 'public.catalog_reviews'::regclass and confrelid = 'public.companies'::regclass$q$, 'OK=c');
select pg_temp.chk('apagar o pedido leva a avaliação junto (cascata)', $q$select confdeltype::text from pg_constraint where conrelid = 'public.catalog_reviews'::regclass and confrelid = 'public.catalog_orders'::regclass$q$, 'OK=c');
select pg_temp.chk('apagar quem moderou só limpa o campo', $q$select confdeltype::text from pg_constraint where conrelid = 'public.catalog_reviews'::regclass and confrelid = 'public.profiles'::regclass$q$, 'OK=n');
delete from public.catalog_orders where company_id = 'cacacaca-1000-0000-0000-00000000000a' and number = 4;
select pg_temp.chk('pedido apagado: a avaliação dele some', $q$select count(*)::text from public.catalog_reviews r where r.author = 'Ana'$q$, 'OK=0');
select pg_temp.chk('os pedidos não ganharam nada além do código', $q$select count(*)::text from information_schema.columns where table_name = 'catalog_orders' and table_schema = 'public'$q$, 'OK=17');

do $$
declare total int; falhas int; lista text;
begin
  select count(*), count(*) filter (where not ok), coalesce(string_agg(case when not ok then n || ' ' || label || ' => ' || got end, E'\n' order by n), '') into total, falhas, lista from r;
  raise exception E'RESULT: % casos, % falhas\n%', total, falhas, lista;
end $$;
rollback;
