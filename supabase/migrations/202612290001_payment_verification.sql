alter table public.store_orders
  add column if not exists payment_transaction_id text,
  add column if not exists payment_amount numeric(12,2) not null default 0,
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_verified_at timestamptz,
  add column if not exists payment_verified_by uuid;
alter table public.store_orders drop constraint if exists store_orders_payment_status_check;
alter table public.store_orders add constraint store_orders_payment_status_check
  check (payment_status in ('unpaid','pending_verification','verified','rejected'));
