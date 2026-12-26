-- Multi-product COD order support
alter table public.cod_orders add column if not exists order_items_payload jsonb not null default '[]'::jsonb;
alter table public.cod_orders alter column total_amount drop expression if exists;

create table if not exists public.cod_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.cod_orders(id) on delete cascade,
  product_id text not null,
  variant_id text,
  product_name text not null,
  variant_name text,
  quantity integer not null check (quantity between 1 and 100),
  unit_price numeric(12,2) not null,
  line_total numeric(12,2) generated always as (quantity * unit_price) stored,
  created_at timestamptz not null default now()
);
alter table public.cod_order_items enable row level security;
drop policy if exists "Public can add items to published orders" on public.cod_order_items;
create policy "Public can add items to published orders" on public.cod_order_items
for insert to anon, authenticated with check (
  exists (select 1 from public.cod_orders o join public.seller_landing_pages p on p.id=o.landing_page_id
  where o.id=order_id and p.status='published' and o.seller_id=p.owner_id)
);
drop policy if exists "Sellers can read their own order items" on public.cod_order_items;
create policy "Sellers can read their own order items" on public.cod_order_items
for select to authenticated using (
  exists (select 1 from public.cod_orders o where o.id=order_id and o.seller_id=(select auth.uid()))
);
grant select on public.cod_order_items to authenticated;
grant insert on public.cod_order_items to anon, authenticated;

create or replace function public.set_cod_order_item_pricing()
returns trigger language plpgsql security invoker set search_path='' as $$
declare v_page_content jsonb; v_product jsonb; v_variant jsonb;
begin
  select p.content into v_page_content from public.cod_orders o
  join public.seller_landing_pages p on p.id=o.landing_page_id
  where o.id=new.order_id and p.status='published' and p.owner_id=o.seller_id;
  if v_page_content is null then raise exception 'Published landing page not found for this order'; end if;
  select item into v_product from jsonb_array_elements(coalesce(v_page_content->'products','[]'::jsonb)) item
  where item->>'id'=new.product_id limit 1;
  if v_product is null then raise exception 'Product is not available on this landing page'; end if;
  if coalesce(new.variant_id,'')<>'' then
    select item into v_variant from jsonb_array_elements(coalesce(v_product->'variants','[]'::jsonb)) item
    where item->>'id'=new.variant_id limit 1;
    if v_variant is null then raise exception 'Selected variant is not available'; end if;
    new.variant_name:=coalesce(v_variant->>'name','');
    new.unit_price:=coalesce(nullif(regexp_replace(coalesce(v_variant->>'price',''),'[^0-9.]','','g'),'')::numeric,0);
  else
    new.variant_name:=null;
    new.unit_price:=coalesce(nullif(regexp_replace(coalesce(v_product->>'price',''),'[^0-9.]','','g'),'')::numeric,0);
  end if;
  new.product_name:=coalesce(v_product->>'name','Product');
  return new;
end $$;
revoke all on function public.set_cod_order_item_pricing() from public;
drop trigger if exists cod_order_items_set_pricing on public.cod_order_items;
create trigger cod_order_items_set_pricing before insert on public.cod_order_items
for each row execute function public.set_cod_order_item_pricing();

create or replace function public.create_cod_order_items()
returns trigger language plpgsql security definer set search_path='' as $
declare v_item jsonb; v_owner uuid; v_status text;
begin
  select p.owner_id,p.status into v_owner,v_status from public.seller_landing_pages p where p.id=new.landing_page_id;
  if v_owner is null or v_owner<>new.seller_id or v_status<>'published' then
    raise exception 'Published landing page not found for this seller';
  end if;
  if jsonb_typeof(new.order_items_payload)<>'array' or jsonb_array_length(new.order_items_payload)=0 then
    raise exception 'At least one order item is required';
  end if;
  for v_item in select value from jsonb_array_elements(new.order_items_payload)
  loop
    insert into public.cod_order_items(order_id,product_id,variant_id,product_name,variant_name,quantity,unit_price)
    values (new.id,v_item->>'productId',nullif(v_item->>'variantId',''),
      coalesce(v_item->>'productName','Product'),nullif(v_item->>'variantName',''),
      greatest(1,least(100,coalesce((v_item->>'quantity')::integer,1))),0);
  end loop;
  update public.cod_orders o set total_amount=coalesce((select sum(i.line_total) from public.cod_order_items i where i.order_id=new.id),0)+new.delivery_charge where o.id=new.id;
  return new;
end $;
revoke all on function public.create_cod_order_items() from public, anon, authenticated;
drop trigger if exists cod_orders_create_items on public.cod_orders;
create trigger cod_orders_create_items after insert on public.cod_orders
for each row execute function public.create_cod_order_items();
