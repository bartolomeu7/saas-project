-- Publica 1.0.0-rc.5 dos documentos legais (Termos de Uso e Política de Privacidade).
-- A rc.4 NÃO é editada: só passa de published para retired (a tabela proíbe qualquer outra mudança).
-- Todos os usuários passam a ter o aceite pendente e são levados a /aceite-termos no próximo acesso.
-- ORDEM DE PUBLICAÇÃO: aplicar esta migration e fazer o deploy do código da rc.5 em seguida (minutos): enquanto um
-- estiver sem o outro, o aceite fica bloqueado de propósito (integridade texto × banco).
-- Hashes = SHA-256 do JSON canônico (src/lib/legal/hash.ts); tests/unit/legal.test.mjs (T12) confere.
-- Mudanças: agendamento online (link público da Empresa): dados tratados no pedido de horário, papéis (a Empresa é a
-- controladora), bases legais, ausência de cookies na página, prazos (pedido vence em 48 h; recusado ou vencido é
-- apagado em 30 dias) e a seção "Agendamento online" dos Termos.
-- Só anda para frente: o arquivo em supabase/rollback/ não desfaz nada e explica o motivo e o que fazer.

update public.legal_document_versions
   set status = 'retired'
 where version = '1.0.0-rc.4' and status = 'published';

insert into public.legal_document_versions (document_type, version, effective_at, content_hash, status)
values
  ('TERMS_OF_USE', '1.0.0-rc.5', '2026-12-02T00:00:00-03:00', '8fcf4a5f62ec5ff5125d72c333eb7f47ba2742aa317be2a46831937283193cde', 'published'),
  ('PRIVACY_POLICY', '1.0.0-rc.5', '2026-12-02T00:00:00-03:00', '0e058a79204847759d89579ef7fbc0da76944ea2c41d668822ec97e64b9aa98c', 'published')
on conflict (document_type, version) do nothing;
