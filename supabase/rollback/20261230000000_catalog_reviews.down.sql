-- Volta da 20261230000000_catalog_reviews: tira as avaliações (a tabela e tudo que os clientes escreveram nela se perdem) e o código de
-- avaliação dos pedidos. Os pedidos em si não mudam.
begin;

drop function public.moderate_catalog_review(uuid, text, text);
drop function public.public_catalog_review_submit(text, uuid, integer, text, boolean, text);
drop function public.public_catalog_review_info(text, uuid);
drop function public.catalog_review_author(text);
drop table public.catalog_reviews;
alter table public.catalog_orders drop column review_token;

commit;
