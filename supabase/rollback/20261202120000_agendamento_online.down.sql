-- Volta da etapa 6 (agendamento online): 20261202120000_agendamento_online.
-- Remove as funções, as tabelas (APAGA os pedidos e a configuração do link) e as marcas "publicar no link".
-- Os agendamentos e clientes já criados a partir de pedidos aprovados continuam como estão.
begin;

drop function public.expire_booking_requests();
drop function public.refuse_booking_request(uuid, text);
drop function public.approve_booking_request(uuid, uuid);
drop function public.save_booking_settings(boolean, integer, integer, integer, text, uuid[], uuid[]);
drop function public.public_booking_request(text, uuid, uuid, timestamptz, text, text, text, boolean, text);
drop function public.public_booking_slots(text, uuid, uuid, date);
drop function public.public_booking_info(text);
drop function public.booking_free_slots(uuid, uuid, uuid, date);
drop function public.booking_requests_cleanup();
drop function public.booking_make_slug(text);
drop function public.booking_company_open(uuid);

drop table public.booking_requests;
drop table public.company_booking_settings;

alter table public.professional_profiles drop column online_booking;
alter table public.services drop column online_booking;

commit;
