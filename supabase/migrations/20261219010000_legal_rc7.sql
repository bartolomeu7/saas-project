-- Publica 1.0.0-rc.7 da Política de Privacidade (os Termos de Uso continuam na rc.6).
-- A rc.6 da Política NÃO é editada: só passa de published para retired. Todos os usuários passam a ter o aceite pendente.
-- ORDEM DE PUBLICAÇÃO: aplicar esta migration e fazer o deploy do código da rc.7 em seguida (minutos).
-- Hash = SHA-256 do JSON canônico (src/lib/legal/hash.ts); tests/unit/legal.test.mjs (T12) confere.
-- Mudança: a GGPix entra entre os prestadores de pagamento Pix (recebe nome e CPF ou CNPJ do pagador, quando ativada).
-- Só anda para frente: o arquivo em supabase/rollback/ não desfaz nada e explica o motivo e o que fazer.
begin;

update public.legal_document_versions
   set status = 'retired'
 where document_type = 'PRIVACY_POLICY' and version = '1.0.0-rc.6' and status = 'published';

insert into public.legal_document_versions (document_type, version, effective_at, content_hash, status)
values
  ('PRIVACY_POLICY', '1.0.0-rc.7', '2026-12-18T00:00:00-03:00', '6688ade2767380cb3e32c46620045bba4abcdc5fe3aa2ed41bc26f65a3566271', 'published')
on conflict (document_type, version) do nothing;

commit;
