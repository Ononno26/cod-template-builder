-- Derive COD order pricing from the published landing page.
-- Client-submitted unit_price, delivery_charge, seller_id and status are not trusted.

create or replace function public.set_cod_order_pricing()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_page public.seller_landing_pages%rowtype;
  v_price_text text;
  v_delivery_text text;
begin
  select p.*
    into v_page
    from public.seller_landing_pages p
   where p.id = new.landing_page_id
     and p.status = 'published';

  if not found then
    raise exception 'এই Landing Page প্রকাশিত নয়।';
  end if;

  v_price_text := regexp_replace(
    translate(coalesce(v_page.content->>'price', '0'), '০১২৩৪৫৬৭৮৯', '0123456789'),
    '[^0-9.]', '', 'g'
  );
  v_delivery_text := regexp_replace(
    translate(coalesce(v_page.content->>'deliveryCharge', '80'), '০১২৩৪৫৬৭৮৯', '0123456789'),
    '[^0-9.]', '', 'g'
  );

  if nullif(v_price_text, '') is null then
    raise exception 'পণ্যের মূল্য সঠিক নয়।';
  end if;
  if nullif(v_delivery_text, '') is null then
    raise exception 'ডেলিভারি চার্জ সঠিক নয়।';
  end if;

  new.seller_id := v_page.owner_id;
  new.unit_price := v_price_text::numeric;
  new.delivery_charge := v_delivery_text::numeric;
  new.total_amount := (new.unit_price * new.quantity) + new.delivery_charge;
  new.status := 'pending';

  return new;
end;
$$;

drop trigger if exists cod_orders_set_pricing on public.cod_orders;
create trigger cod_orders_set_pricing
before insert on public.cod_orders
for each row
execute function public.set_cod_order_pricing();

revoke all on function public.set_cod_order_pricing() from public;
