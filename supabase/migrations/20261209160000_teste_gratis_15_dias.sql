-- Teste grátis do Prime Ges: de 1 para 15 dias, como promocional de lançamento (com selo de destaque no cartão).
-- A duração é lida do plano na hora de conceder (grant_free_trial_internal): quem já está no teste mantém o prazo que recebeu.
-- Só mexe se o plano ainda está como veio (1 dia): edição feita depois no painel admin não é sobrescrita.
begin;

update public.plans
   set access_duration_days = 15,
       description = 'Promocional de lançamento do Prime Ges: experimente grátis por 15 dias e conheça a plataforma.',
       tagline = 'Promocional de lançamento',
       highlight = 'value'
 where code = 'FREE_TRIAL' and access_duration_days = 1;

commit;
