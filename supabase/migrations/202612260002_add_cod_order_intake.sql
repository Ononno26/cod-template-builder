-- Public published pages and seller-scoped COD order intake.
drop policy if exists "Public can view published landing pages" on public.seller_landing_pages;
create policy "Public can view published landing pages"
on public.seller_landing_pages for select to anon, authenticated
using (status = 'published');

create table if not exists public.cod_orders (
  id uuid primary key default gen_random_uuid(),
  landing_page_id uuid not null references public.seller_landing_pages(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete cascade,
  customer_name text not null check (char_length(customer_name) between 2 and 120),
  customer_phone text not null check (customer_phone ~ '^([+]88)?01[3-9][0-9]{8}$'),
  customer_address text not null check (char_length(customer_address) between 8 and 500),
  quantity integer not null default 1 check (quantity between 1 and 100),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  delivery_charge numeric(12,2) not null default 0 check (delivery_charge >= 0),
  total_amount numeric(12,2) generated always as (quantity * unit_price + delivery_charge) stored,
  status text not null default 'pending' check (status in ('pending','confirmed','processing','shipped','delivered','cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists cod_orders_seller_created_idx on public.cod_orders (seller_id, created_at desc);
create index if not exists cod_orders_page_created_idx on public.cod_orders (landing_page_id, created_at desc);
alter table public.cod_orders enable row level security;
drop policy if exists "Public can submit COD orders for published pages" on public.cod_orders;
create policy "Public can submit COD orders for published pages"
on public.cod_orders for insert to anon, authenticated
with check (exists (select 1 from public.seller_landing_pages p where p.id = landing_page_id and p.owner_id = seller_id and p.status = 'published'));
drop policy if exists "Sellers can view their COD orders" on public.cod_orders;
create policy "Sellers can view their COD orders"
on public.cod_orders for select to authenticated
using ((select auth.uid()) = seller_id);
drop policy if exists "Sellers can update their COD orders" on public.cod_orders;
create policy "Sellers can update their COD orders"
on public.cod_orders for update to authenticated
using ((select auth.uid()) = seller_id)
with check ((select auth.uid()) = seller_id);
grant select on public.seller_landing_pages to anon, authenticated;
grant insert on public.cod_orders to anon, authenticated;
grant select, update on public.cod_orders to authenticated;