-- Remove as mensagens prontas. APAGA os textos personalizados (o histórico em audit_logs permanece); os botões voltam
-- ao texto padrão. Voltar junto a versão anterior do site, que não usa a tabela.
begin;
drop function if exists public.set_message_template(uuid, text, text);
drop table if exists public.company_message_templates;
commit;
