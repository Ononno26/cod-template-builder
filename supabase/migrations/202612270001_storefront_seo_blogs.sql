alter table public.store_products
  add column if not exists seo_title text,
  add column if not exists seo_description text,
  add column if not exists search_keywords text[] not null default '{}';

alter table public.store_categories
  add column if not exists description text not null default '',
  add column if not exists image_url text,
  add column if not exists seo_title text,
  add column if not exists seo_description text,
  add column if not exists search_keywords text[] not null default '{}';

create table if not exists public.store_blogs (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  title text not null,
  slug text not null,
  excerpt text not null default '',
  content text not null default '',
  cover_image_url text,
  seo_title text,
  seo_description text,
  search_keywords text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(store_id, slug)
);

alter table public.store_blogs enable row level security;

drop policy if exists "Public can view published store blogs" on public.store_blogs;
create policy "Public can view published store blogs"
  on public.store_blogs for select to anon, authenticated
  using (
    status = 'published'
    and exists (select 1 from public.seller_stores s where s.id = store_blogs.store_id and s.is_published = true)
  );

drop policy if exists "Store owners manage blogs" on public.store_blogs;
create policy "Store owners manage blogs"
  on public.store_blogs for all to authenticated
  using (exists (select 1 from public.seller_stores s where s.id = store_blogs.store_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.seller_stores s where s.id = store_blogs.store_id and s.owner_id = auth.uid()));

grant select on public.store_blogs to anon, authenticated;
grant insert, update, delete on public.store_blogs to authenticated;

create index if not exists store_blogs_store_status_published_idx
  on public.store_blogs(store_id, status, published_at desc);
create index if not exists store_products_store_category_status_idx
  on public.store_products(store_id, category_id, status, sort_order);
