-- Admin-managed delivery zones and mandatory priced variants.
alter table public.cod_orders add column if not exists delivery_zone_id uuid;
create table if not exists public.delivery_zones (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(trim(name)) between 2 and 80),
 charge numeric(12,2) not null check (charge >= 0),
 is_active boolean not null default true,
 sort_order integer not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.cod_orders add constraint cod_orders_delivery_zone_id_fkey foreign key (delivery_zone_id) references public.delivery_zones(id) on delete restrict;
alter table public.delivery_zones enable row level security;
create or replace function public.is_delivery_admin() returns boolean language sql stable set search_path='' as $$
 select coalesce((auth.jwt()->'app_metadata'->>'role')='admin',false);
$$;
revoke all on function public.is_delivery_admin() from public;
grant execute on function public.is_delivery_admin() to anon, authenticated;
drop policy if exists "Public can view active delivery zones" on public.delivery_zones;
create policy "Public can view active delivery zones" on public.delivery_zones for select to anon,authenticated using (is_active=true or (select public.is_delivery_admin()));
drop policy if exists "Admins can create delivery zones" on public.delivery_zones;
create policy "Admins can create delivery zones" on public.delivery_zones for insert to authenticated with check ((select public.is_delivery_admin()));
drop policy if exists "Admins can update delivery zones" on public.delivery_zones;
create policy "Admins can update delivery zones" on public.delivery_zones for update to authenticated using ((select public.is_delivery_admin())) with check ((select public.is_delivery_admin()));
drop policy if exists "Admins can delete delivery zones" on public.delivery_zones;
create policy "Admins can delete delivery zones" on public.delivery_zones for delete to authenticated using ((select public.is_delivery_admin()));
grant select on public.delivery_zones to anon,authenticated;
grant insert,update,delete on public.delivery_zones to authenticated;

create or replace function public.set_cod_order_pricing() returns trigger language plpgsql set search_path='' as $$
declare v_page public.seller_landing_pages%rowtype; v_zone public.delivery_zones%rowtype;
begin
 select p.* into v_page from public.seller_landing_pages p where p.id=new.landing_page_id and p.status='published';
 if not found then raise exception 'এই Landing Page প্রকাশিত নয়।'; end if;
 if new.delivery_zone_id is null then raise exception 'একটি Delivery Zone নির্বাচন করুন।'; end if;
 select z.* into v_zone from public.delivery_zones z where z.id=new.delivery_zone_id and z.is_active=true;
 if not found then raise exception 'নির্বাচিত Delivery Zone বর্তমানে চালু নেই।'; end if;
 new.seller_id:=v_page.owner_id; new.delivery_charge:=v_zone.charge; new.unit_price:=0; new.status:='pending';
 return new;
end;
$$;
drop trigger if exists cod_orders_set_pricing on public.cod_orders;
create trigger cod_orders_set_pricing before insert on public.cod_orders for each row execute function public.set_cod_order_pricing();
revoke all on function public.set_cod_order_pricing() from public;

create or replace function public.set_cod_order_item_pricing() returns trigger language plpgsql security invoker set search_path='' as $$
declare v_page_content jsonb; v_product jsonb; v_variant jsonb; v_variant_price text;
begin
 select p.content into v_page_content from public.cod_orders o join public.seller_landing_pages p on p.id=o.landing_page_id
 where o.id=new.order_id and p.status='published' and p.owner_id=o.seller_id;
 if v_page_content is null then raise exception 'Published landing page not found for this order'; end if;
 select item into v_product from jsonb_array_elements(coalesce(v_page_content->'products','[]'::jsonb)) item where item->>'id'=new.product_id limit 1;
 if v_product is null and new.product_id='legacy-product' then
  v_product:=jsonb_build_object('id','legacy-product','name',coalesce(v_page_content->>'productName','Product'),
   'variants',jsonb_build_array(jsonb_build_object('id','legacy-standard','name','Standard','price',coalesce(v_page_content->>'price','0'))));
 end if;
 if v_product is null then raise exception 'Product is not available on this landing page'; end if;
 if jsonb_typeof(v_product->'variants')<>'array' or jsonb_array_length(v_product->'variants')<1 then
  raise exception 'প্রতিটি পণ্যে অন্তত একটি Variant থাকতে হবে।';
 end if;
 if coalesce(new.variant_id,'')='' then raise exception 'প্রতিটি পণ্যের Variant নির্বাচন বাধ্যতামূলক।'; end if;
 select item into v_variant from jsonb_array_elements(v_product->'variants') item where item->>'id'=new.variant_id limit 1;
 if v_variant is null then raise exception 'Selected variant is not available'; end if;
 v_variant_price:=regexp_replace(translate(coalesce(v_variant->>'price',''),'০১২৩৪৫৬৭৮৯','0123456789'),'[^0-9.]','','g');
 if nullif(v_variant_price,'') is null or v_variant_price::numeric<=0 then raise exception 'Variant price must be greater than zero.'; end if;
 new.variant_name:=coalesce(v_variant->>'name',''); new.unit_price:=v_variant_price::numeric; new.product_name:=coalesce(v_product->>'name','Product');
 return new;
end;
$$;
revoke all on function public.set_cod_order_item_pricing() from public,anon,authenticated;
