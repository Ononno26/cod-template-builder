create table if not exists public.seller_stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  store_name text not null,
  tagline text not null default '',
  logo_url text,
  theme jsonb not null default '{"primary":"#0f766e","accent":"#f59e0b","font":"Noto Sans Bengali"}'::jsonb,
  settings jsonb not null default '{"currency":"BDT","payment_methods":["cod","bkash","nagad"]}'::jsonb,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seller_stores_slug_format check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint seller_stores_name_length check (char_length(trim(store_name)) between 2 and 100),
  constraint seller_stores_slug_unique unique (slug)
);
create table if not exists public.store_categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  name text not null, slug text not null, sort_order integer not null default 0,
  is_active boolean not null default true, created_at timestamptz not null default now(),
  constraint store_categories_store_slug_unique unique (store_id, slug),
  constraint store_categories_name_length check (char_length(trim(name)) between 2 and 80)
);
create table if not exists public.store_products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  category_id uuid references public.store_categories(id) on delete set null,
  name text not null, slug text not null, short_description text not null default '',
  description text not null default '', price numeric(12,2) not null default 0 check (price >= 0),
  compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= price),
  image_url text, images text[] not null default '{}', sku text,
  is_featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  sort_order integer not null default 0, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_products_store_slug_unique unique (store_id, slug),
  constraint store_products_name_length check (char_length(trim(name)) between 2 and 180)
);
create table if not exists public.store_product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.store_products(id) on delete cascade,
  name text not null, sku text, price numeric(12,2) not null check (price >= 0),
  compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= price),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  options jsonb not null default '{}'::jsonb, is_active boolean not null default true,
  sort_order integer not null default 0, created_at timestamptz not null default now(),
  constraint store_product_variants_name_length check (char_length(trim(name)) between 1 and 120)
);
create table if not exists public.store_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  order_number text not null unique default ('ST-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  customer_name text not null check (char_length(trim(customer_name)) between 2 and 120),
  customer_phone text not null check (customer_phone ~ '^([+]88)?01[3-9][0-9]{8}$'),
  customer_address text not null check (char_length(trim(customer_address)) between 8 and 500),
  delivery_zone_id uuid references public.delivery_zones(id) on delete set null,
  payment_method text not null default 'cod' check (payment_method in ('cod','bkash','nagad')),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  delivery_charge numeric(12,2) not null default 0 check (delivery_charge >= 0),
  total_amount numeric(12,2) not null check (total_amount = subtotal + delivery_charge),
  status text not null default 'pending' check (status in ('pending','confirmed','processing','shipped','delivered','cancelled')),
  customer_note text not null default '', created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.store_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.store_orders(id) on delete cascade,
  product_id uuid references public.store_products(id) on delete set null,
  variant_id uuid references public.store_product_variants(id) on delete set null,
  product_name text not null, variant_name text not null default '',
  quantity integer not null check (quantity between 1 and 100),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) generated always as (quantity * unit_price) stored
);
create index if not exists idx_seller_stores_owner on public.seller_stores(owner_id);
create index if not exists idx_store_categories_store on public.store_categories(store_id, sort_order);
create index if not exists idx_store_products_store_status on public.store_products(store_id, status, sort_order);
create index if not exists idx_store_products_category on public.store_products(category_id);
create index if not exists idx_store_variants_product on public.store_product_variants(product_id, sort_order);
create index if not exists idx_store_orders_store_created on public.store_orders(store_id, created_at desc);
create index if not exists idx_store_orders_delivery_zone on public.store_orders(delivery_zone_id);
create index if not exists idx_store_order_items_order on public.store_order_items(order_id);
create index if not exists idx_store_order_items_product on public.store_order_items(product_id);
create index if not exists idx_store_order_items_variant on public.store_order_items(variant_id);
alter table public.seller_stores enable row level security;
alter table public.store_categories enable row level security;
alter table public.store_products enable row level security;
alter table public.store_product_variants enable row level security;
alter table public.store_orders enable row level security;
alter table public.store_order_items enable row level security;
create policy "Public can view published stores and owners can view their stores" on public.seller_stores for select to anon, authenticated using (is_published = true or owner_id = (select auth.uid()));
create policy "Owners can create stores" on public.seller_stores for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Owners can update their stores" on public.seller_stores for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners can delete their stores" on public.seller_stores for delete to authenticated using (owner_id = (select auth.uid()));
create policy "Public can view active categories of published stores" on public.store_categories for select to anon, authenticated using ((is_active = true and exists (select 1 from public.seller_stores s where s.id = store_id and s.is_published = true)) or exists (select 1 from public.seller_stores s where s.id = store_id and s.owner_id = (select auth.uid())));
create policy "Store owners manage categories" on public.store_categories for all to authenticated using (exists (select 1 from public.seller_stores s where s.id = store_id and s.owner_id = (select auth.uid()))) with check (exists (select 1 from public.seller_stores s where s.id = store_id and s.owner_id = (select auth.uid())));
create policy "Public can view published products" on public.store_products for select to anon, authenticated using ((status = 'published' and exists (select 1 from public.seller_stores s where s.id = store_id and s.is_published = true)) or exists (select 1 from public.seller_stores s where s.id = store_id and s.owner_id = (select auth.uid())));
create policy "Store owners manage products" on public.store_products for all to authenticated using (exists (select 1 from public.seller_stores s where s.id = store_id and s.owner_id = (select auth.uid()))) with check (exists (select 1 from public.seller_stores s where s.id = store_id and s.owner_id = (select auth.uid())));
create policy "Public can view active variants for published products" on public.store_product_variants for select to anon, authenticated using ((is_active = true and exists (select 1 from public.store_products p join public.seller_stores s on s.id = p.store_id where p.id = product_id and p.status = 'published' and s.is_published = true)) or exists (select 1 from public.store_products p join public.seller_stores s on s.id = p.store_id where p.id = product_id and s.owner_id = (select auth.uid())));
create policy "Store owners manage variants" on public.store_product_variants for all to authenticated using (exists (select 1 from public.store_products p join public.seller_stores s on s.id = p.store_id where p.id = product_id and s.owner_id = (select auth.uid()))) with check (exists (select 1 from public.store_products p join public.seller_stores s on s.id = p.store_id where p.id = product_id and s.owner_id = (select auth.uid())));
create policy "Store owners can view their orders" on public.store_orders for select to authenticated using (exists (select 1 from public.seller_stores s where s.id = store_id and s.owner_id = (select auth.uid())));
create policy "Store owners can update their orders" on public.store_orders for update to authenticated using (exists (select 1 from public.seller_stores s where s.id = store_id and s.owner_id = (select auth.uid()))) with check (exists (select 1 from public.seller_stores s where s.id = store_id and s.owner_id = (select auth.uid())));
create policy "Store owners can view order items" on public.store_order_items for select to authenticated using (exists (select 1 from public.store_orders o join public.seller_stores s on s.id = o.store_id where o.id = order_id and s.owner_id = (select auth.uid())));
grant select on public.seller_stores, public.store_categories, public.store_products, public.store_product_variants to anon, authenticated;
grant insert, update, delete on public.seller_stores, public.store_categories, public.store_products, public.store_product_variants to authenticated;
grant select, update on public.store_orders to authenticated;
grant select on public.store_order_items to authenticated;
grant all on public.store_orders, public.store_order_items to service_role;
