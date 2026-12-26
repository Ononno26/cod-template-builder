alter table public.cod_orders drop constraint if exists cod_orders_customer_phone_check;
alter table public.cod_orders add constraint cod_orders_customer_phone_check
check (customer_phone ~ '^([+]88)?01[3-9][0-9]{8}$');