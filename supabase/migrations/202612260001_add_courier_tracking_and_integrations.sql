alter table public.cod_orders
  add column if not exists courier_provider text,
  add column if not exists courier_tracking_id text,
  add column if not exists courier_tracking_url text,
  add column if not exists courier_status text,
  add column if not exists courier_updated_at timestamptz;

create index if not exists cod_orders_courier_tracking_idx
  on public.cod_orders (courier_provider, courier_status, created_at desc)
  where courier_tracking_id is not null;

create table if not exists public.courier_integrations (
  id uuid primary key default gen_random_uuid(),
  provider text not null unique check (provider in ('steadfast','pathao','redx','paperfly','ecourier')),
  display_name text not null,
  is_enabled boolean not null default false,
  tracking_url_template text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

alter table public.courier_integrations enable row level security;
drop policy if exists "Admins can view courier integrations" on public.courier_integrations;
create policy "Admins can view courier integrations" on public.courier_integrations
  for select to authenticated using ((select is_delivery_admin()));
drop policy if exists "Admins can manage courier integrations" on public.courier_integrations;
create policy "Admins can manage courier integrations" on public.courier_integrations
  for all to authenticated using ((select is_delivery_admin()))
  with check ((select is_delivery_admin()));

insert into public.courier_integrations (provider, display_name, tracking_url_template)
values
 ('steadfast','Steadfast','https://steadfast.com.bd/user/track/{tracking_id}'),
 ('pathao','Pathao Courier','https://merchant.pathao.com/'),
 ('redx','RedX','https://redx.com.bd/'),
 ('paperfly','Paperfly','https://paperfly.com.bd/'),
 ('ecourier','eCourier','https://ecourier.com.bd/')
on conflict (provider) do nothing;
