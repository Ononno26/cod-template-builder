create table if not exists public.pixel_integrations (
 id uuid primary key default gen_random_uuid(),
 platform text not null unique check (platform in ('meta','tiktok','ga4','google_ads')),
 display_name text not null,
 pixel_id text,
 conversion_label text,
 is_enabled boolean not null default false,
 browser_enabled boolean not null default true,
 server_enabled boolean not null default false,
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id)
);
alter table public.pixel_integrations
 add column if not exists browser_enabled boolean not null default true,
 add column if not exists server_enabled boolean not null default false;
update public.pixel_integrations set browser_enabled=is_enabled where browser_enabled is distinct from is_enabled;
alter table public.pixel_integrations enable row level security;
drop policy if exists "Public can read enabled pixel IDs" on public.pixel_integrations;
create policy "Public can read enabled pixel IDs" on public.pixel_integrations
 for select to anon, authenticated
 using (browser_enabled = true or (select is_delivery_admin()));
drop policy if exists "Admins can manage pixel integrations" on public.pixel_integrations;
create policy "Admins can manage pixel integrations" on public.pixel_integrations
 for all to authenticated
 using ((select is_delivery_admin()))
 with check ((select is_delivery_admin()));
grant select on public.pixel_integrations to anon, authenticated;
grant insert, update, delete on public.pixel_integrations to authenticated;
insert into public.pixel_integrations (platform,display_name)
values ('meta','Meta Pixel'),('tiktok','TikTok Pixel'),('ga4','Google Analytics 4'),('google_ads','Google Ads Conversion')
on conflict (platform) do nothing;

create table if not exists public.pixel_server_events (
 id uuid primary key default gen_random_uuid(),
 event_id text not null unique,
 order_id uuid not null references public.cod_orders(id) on delete cascade,
 event_name text not null,
 results jsonb,
 created_at timestamptz not null default now(),
 processed_at timestamptz
);
alter table public.pixel_server_events enable row level security;
revoke all on public.pixel_server_events from anon, authenticated;
grant all on public.pixel_server_events to service_role;
