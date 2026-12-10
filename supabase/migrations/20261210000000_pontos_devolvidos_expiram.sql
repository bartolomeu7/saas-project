-- 1) Pontos devolvidos (resgate desfeito ou venda cancelada) ganhavam um lote sem validade e nunca expiravam.
--    Passam a valer pelo mesmo prazo dos pontos ganhos. Lotes já criados não são alterados.
-- 2) Lançamentos da mesma operação tinham o mesmo created_at e o histórico saía fora de ordem.
begin;

create or replace function public.set_returned_points_expiry()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  select now() + make_interval(days => s.points_expire_after_days) into new.expires_at
    from public.loyalty_settings s
    where s.company_id = new.company_id and s.points_expire and s.points_expire_after_days is not null;
  return new;
end;
$$;

revoke execute on function public.set_returned_points_expiry() from public, anon, authenticated;

drop trigger if exists loyalty_returned_points_expiry on public.loyalty_transactions;
create trigger loyalty_returned_points_expiry
  before insert on public.loyalty_transactions
  for each row
  when (new.type = 'reversao' and new.remaining_points > 0 and new.expires_at is null)
  execute function public.set_returned_points_expiry();

-- A rotina de expiração passa a enxergar também esses lotes (só tem validade quem a recebeu acima).
do $$
declare
  v_def text := pg_get_functiondef('public.expire_loyalty_points_batch()'::regprocedure);
begin
  if position('type = ''ganho''' in v_def) > 0 then
    execute replace(v_def, 'type = ''ganho''', 'type in (''ganho'', ''reversao'')');
  end if;
end $$;

alter table public.loyalty_transactions alter column created_at set default clock_timestamp();

commit;
