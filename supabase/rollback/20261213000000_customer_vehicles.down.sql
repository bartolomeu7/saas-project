-- Reverte 20261213000000_customer_vehicles. Os veículos cadastrados se perdem.
begin;

drop table if exists public.customer_vehicles;

commit;
