-- Pedidos online: etapa do pedido (novo → visto → em_producao → pronto → saiu_entrega → concluido).
-- Pedido já visto entra como 'visto'; os demais como 'novo'.
begin;

alter table public.catalog_orders
  add column status text not null default 'novo'
  check (status in ('novo', 'visto', 'em_producao', 'pronto', 'saiu_entrega', 'concluido'));

update public.catalog_orders set status = 'visto' where seen_at is not null;

-- 'novo' é sempre o mesmo que "não visto" (é o que o sino e o menu contam). O gatilho também cobre o site anterior,
-- que só grava seen_at (durante a troca de versão ou numa volta atrás).
create or replace function public.catalog_orders_sync_seen()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.status = 'novo' and new.seen_at is not null then
    new.status := 'visto';
  elsif new.status <> 'novo' and new.seen_at is null then
    new.seen_at := now();
  end if;
  return new;
end
$function$;
revoke all on function public.catalog_orders_sync_seen() from public, anon, authenticated;

create trigger catalog_orders_sync_seen
  before insert or update on public.catalog_orders
  for each row execute function public.catalog_orders_sync_seen();

grant update (status) on public.catalog_orders to authenticated;

commit;
