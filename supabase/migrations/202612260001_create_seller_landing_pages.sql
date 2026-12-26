-- Seller landing page drafts with owner-scoped access.
create table if not exists public.seller_landing_pages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  template_slug text not null,
  title text not null default 'Untitled landing page',
  content jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seller_landing_pages_owner_template_unique unique (owner_id, template_slug)
);

alter table public.seller_landing_pages enable row level security;

drop policy if exists "Owners can view their landing pages" on public.seller_landing_pages;
create policy "Owners can view their landing pages"
on public.seller_landing_pages for select to authenticated
using ((select auth.uid()) = owner_id);

drop policy if exists "Owners can create their landing pages" on public.seller_landing_pages;
create policy "Owners can create their landing pages"
on public.seller_landing_pages for insert to authenticated
with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can update their landing pages" on public.seller_landing_pages;
create policy "Owners can update their landing pages"
on public.seller_landing_pages for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can delete their landing pages" on public.seller_landing_pages;
create policy "Owners can delete their landing pages"
on public.seller_landing_pages for delete to authenticated
using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.seller_landing_pages to authenticated;
