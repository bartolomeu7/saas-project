-- Publica 1.0.0-rc.6 dos documentos legais (Termos de Uso e Política de Privacidade).
-- A rc.5 NÃO é editada: só passa de published para retired. Todos os usuários passam a ter o aceite pendente.
-- ORDEM DE PUBLICAÇÃO: aplicar esta migration e fazer o deploy do código da rc.6 em seguida (minutos).
-- Hashes = SHA-256 do JSON canônico (src/lib/legal/hash.ts); tests/unit/legal.test.mjs (T12) confere.
-- Mudanças: ficha de anamnese (dado de saúde): o que é guardado, papéis e base legal, quem vê, retenção, menores, a
-- única exceção à proibição de registrar dado sensível e a seção "Ficha de anamnese" dos Termos.
-- Só anda para frente: o arquivo em supabase/rollback/ não desfaz nada e explica o motivo e o que fazer.

update public.legal_document_versions
   set status = 'retired'
 where version = '1.0.0-rc.5' and status = 'published';

insert into public.legal_document_versions (document_type, version, effective_at, content_hash, status)
values
  ('TERMS_OF_USE', '1.0.0-rc.6', '2026-12-02T00:00:00-03:00', 'e9e090ba3c14020cb4a5e20dc60a4146b6841187384016c71357a630c810d8b7', 'published'),
  ('PRIVACY_POLICY', '1.0.0-rc.6', '2026-12-02T00:00:00-03:00', 'beb4358f6c89e73882c8d80a03df087124d0925841f7a917e144b7077fcb83a0', 'published')
on conflict (document_type, version) do nothing;
