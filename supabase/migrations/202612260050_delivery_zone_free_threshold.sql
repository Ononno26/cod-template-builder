alter table public.delivery_zones
 add column if not exists free_delivery_threshold numeric(12,2)
 check (free_delivery_threshold is null or free_delivery_threshold >= 0);

create or replace function public.set_cod_order_pricing()
returns trigger
language plpgsql
set search_path=''
as $$
declare
 v_page public.seller_landing_pages%rowtype;
 v_zone public.delivery_zones%rowtype;
 v_item jsonb;
 v_product jsonb;
 v_variant jsonb;
 v_price_text text;
 v_subtotal numeric(12,2):=0;
 v_qty integer;
begin
 select p.* into v_page
 from public.seller_landing_pages p
 where p.id=new.landing_page_id and p.status='published';
 if not found then raise exception 'এই Landing Page প্রকাশিত নয়।'; end if;

 if new.delivery_zone_id is null then raise exception 'একটি Delivery Zone নির্বাচন করুন।'; end if;
 select z.* into v_zone from public.delivery_zones z
 where z.id=new.delivery_zone_id and z.is_active=true;
 if not found then raise exception 'নির্বাচিত Delivery Zone বর্তমানে চালু নেই।'; end if;

 if jsonb_typeof(new.order_items_payload)<>'array' or jsonb_array_length(new.order_items_payload)=0 then
   raise exception 'অন্তত একটি পণ্য নির্বাচন করুন।';
 end if;

 for v_item in select value from jsonb_array_elements(new.order_items_payload)
 loop
   select item into v_product
   from jsonb_array_elements(coalesce(v_page.content->'products','[]'::jsonb)) item
   where item->>'id'=v_item->>'productId' limit 1;

   if v_product is null and v_item->>'productId'='legacy-product' then
     v_product:=jsonb_build_object('id','legacy-product','name',coalesce(v_page.content->>'productName','Product'),
       'variants',jsonb_build_array(jsonb_build_object('id','legacy-standard','name','Standard','price',coalesce(v_page.content->>'price','0'))));
   end if;
   if v_product is null then raise exception 'Product is not available on this landing page'; end if;
   if jsonb_typeof(v_product->'variants')<>'array' or jsonb_array_length(v_product->'variants')<1 then
     raise exception 'প্রতিটি পণ্যে অন্তত একটি Variant থাকতে হবে।';
   end if;

   select item into v_variant
   from jsonb_array_elements(v_product->'variants') item
   where item->>'id'=v_item->>'variantId' limit 1;
   if v_variant is null then raise exception 'প্রতিটি পণ্যের বৈধ Variant নির্বাচন করুন।'; end if;

   v_price_text:=regexp_replace(translate(coalesce(v_variant->>'price',''),'০১২৩৪৫৬৭৮৯','0123456789'),'[^0-9.]','','g');
   if nullif(v_price_text,'') is null or v_price_text::numeric<=0 then
     raise exception 'Variant price must be greater than zero.';
   end if;
   v_qty:=greatest(1,least(100,coalesce((v_item->>'quantity')::integer,1)));
   v_subtotal:=v_subtotal+(v_price_text::numeric*v_qty);
 end loop;

 new.seller_id:=v_page.owner_id;
 new.delivery_charge:=case
   when v_zone.free_delivery_threshold is not null
    and v_zone.free_delivery_threshold>0
    and v_subtotal>=v_zone.free_delivery_threshold then 0
   else v_zone.charge
 end;
 new.unit_price:=0;
 new.status:='pending';
 return new;
end;
$$;
revoke all on function public.set_cod_order_pricing() from public;
