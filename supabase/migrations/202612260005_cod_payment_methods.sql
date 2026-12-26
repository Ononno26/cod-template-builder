alter table public.cod_orders add column if not exists payment_method text not null default 'cod';
alter table public.cod_orders drop constraint if exists cod_orders_payment_method_check;
alter table public.cod_orders add constraint cod_orders_payment_method_check check (payment_method in ('cod','bkash','nagad','bank'));
create or replace function public.set_cod_order_pricing()
returns trigger language plpgsql set search_path = '' as $$
declare v_page public.seller_landing_pages%rowtype; v_price_text text; v_delivery_text text; v_methods jsonb;
begin
 select p.* into v_page from public.seller_landing_pages p where p.id=new.landing_page_id and p.status='published';
 if not found then raise exception 'এই Landing Page প্রকাশিত নয়।'; end if;
 v_price_text:=regexp_replace(translate(coalesce(v_page.content->>'price','0'),'০১২৩৪৫৬৭৮৯','0123456789'),'[^0-9.]','','g');
 v_delivery_text:=regexp_replace(translate(coalesce(v_page.content->>'deliveryCharge','80'),'০১২৩৪৫৬৭৮৯','0123456789'),'[^0-9.]','','g');
 if nullif(v_price_text,'') is null or nullif(v_delivery_text,'') is null then raise exception 'পণ্যের মূল্য বা ডেলিভারি চার্জ সঠিক নয়।'; end if;
 v_methods:=v_page.content->'paymentMethods';
 if coalesce(jsonb_typeof(v_methods),'') <> 'array' or jsonb_array_length(v_methods)=0 then new.payment_method:='cod';
 elsif not exists(select 1 from jsonb_array_elements_text(v_methods) m where m=new.payment_method) then raise exception 'নির্বাচিত পেমেন্ট পদ্ধতি এই Seller চালু করেননি।'; end if;
 new.seller_id:=v_page.owner_id; new.unit_price:=v_price_text::numeric; new.delivery_charge:=v_delivery_text::numeric; new.status:='pending'; return new;
end; $$;
revoke all on function public.set_cod_order_pricing() from public;