-- Volta de 20261209160000_teste_gratis_15_dias. Quem já recebeu o teste de 15 dias mantém o prazo que recebeu.
-- Só volta se o plano ainda está como a migração deixou (edição feita depois no painel admin não é sobrescrita).
begin;

update public.plans
   set access_duration_days = 1,
       description = 'Experimente o Prime Ges por 1 dia e conheça a plataforma.',
       tagline = '1 dia',
       highlight = null
 where code = 'FREE_TRIAL' and access_duration_days = 15 and tagline = 'Promocional de lançamento';

commit;
