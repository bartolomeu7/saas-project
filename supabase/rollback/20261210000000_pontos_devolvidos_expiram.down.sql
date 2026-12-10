-- Volta de 20261210000000_pontos_devolvidos_expiram. Validades já gravadas em lotes devolvidos permanecem.
begin;

drop trigger if exists loyalty_returned_points_expiry on public.loyalty_transactions;
drop function if exists public.set_returned_points_expiry();

do $$
declare
  v_def text := pg_get_functiondef('public.expire_loyalty_points_batch()'::regprocedure);
begin
  execute replace(v_def, 'type in (''ganho'', ''reversao'')', 'type = ''ganho''');
end $$;

alter table public.loyalty_transactions alter column created_at set default now();

commit;
