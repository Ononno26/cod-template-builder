alter table public.pixel_server_events
  drop constraint if exists pixel_server_events_order_id_fkey;
alter table public.pixel_server_events
  add column if not exists order_source text not null default 'cod_orders';
alter table public.pixel_server_events
  drop constraint if exists pixel_server_events_order_source_check;
alter table public.pixel_server_events
  add constraint pixel_server_events_order_source_check
  check (order_source in ('cod_orders', 'store_orders'));

create table if not exists public.pixel_provider_secrets (
  platform text primary key check (platform in ('meta')),
  secret_ciphertext text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
alter table public.pixel_provider_secrets enable row level security;
revoke all on public.pixel_provider_secrets from public, anon, authenticated;
grant all on public.pixel_provider_secrets to service_role;
