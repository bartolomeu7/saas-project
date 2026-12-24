-- Publica 1.0.0-rc.8 da Política de Privacidade (os Termos de Uso continuam na rc.6).
-- A rc.7 da Política NÃO é editada: só passa de published para retired. Todos os usuários passam a ter o aceite pendente.
-- ORDEM DE PUBLICAÇÃO: aplicar esta migration e fazer o deploy do código da rc.8 em seguida (minutos).
-- Hash = SHA-256 do JSON canônico (src/lib/legal/hash.ts); tests/unit/legal.test.mjs (T12) confere.
-- Mudança: o catálogo online entra na Política (pedido do cliente final e avaliação com primeiro nome e inicial, mostrada só se a empresa aprovar).
-- Só anda para frente: o arquivo em supabase/rollback/ não desfaz nada e explica o motivo e o que fazer.
begin;

update public.legal_document_versions
   set status = 'retired'
 where document_type = 'PRIVACY_POLICY' and version = '1.0.0-rc.7' and status = 'published';

insert into public.legal_document_versions (document_type, version, effective_at, content_hash, status)
values
  ('PRIVACY_POLICY', '1.0.0-rc.8', '2026-12-24T00:00:00-03:00', '5f664a090a6afc46b5dd52d7692df048de159280116be6aeecaee60e0cfe3113', 'published')
on conflict (document_type, version) do nothing;

commit;
