-- Preserve compatibility for published landing pages created before multi-product support.
create or replace function public.set_cod_order_item_pricing()
returns trigger
language plpgsql
security invoker
set search_path=''
as $$
declare
  v_page_content jsonb;
  v_product jsonb;
  v_variant jsonb;
begin
  select p.content into v_page_content
  from public.cod_orders o
  join public.seller_landing_pages p on p.id=o.landing_page_id
  where o.id=new.order_id
    and p.status='published'
    and p.owner_id=o.seller_id;

  if v_page_content is null then
    raise exception 'Published landing page not found for this order';
  end if;

  select item into v_product
  from jsonb_array_elements(coalesce(v_page_content->'products','[]'::jsonb)) item
  where item->>'id'=new.product_id
  limit 1;

  -- Older published pages store one product in top-level content fields.
  if v_product is null and new.product_id='legacy-product' then
    v_product := jsonb_build_object(
      'id','legacy-product',
      'name',coalesce(v_page_content->>'productName','Product'),
      'price',coalesce(v_page_content->>'price','0'),
      'variants',jsonb_build_array(
        jsonb_build_object(
          'id','legacy-standard',
          'name','Standard',
          'price',coalesce(v_page_content->>'price','0')
        )
      )
    );
  end if;

  if v_product is null then
    raise exception 'Product is not available on this landing page';
  end if;

  if coalesce(new.variant_id,'')<>'' then
    select item into v_variant
    from jsonb_array_elements(coalesce(v_product->'variants','[]'::jsonb)) item
    where item->>'id'=new.variant_id
    limit 1;

    if v_variant is null then
      raise exception 'Selected variant is not available';
    end if;

    new.variant_name := coalesce(v_variant->>'name','');
    new.unit_price := coalesce(
      nullif(regexp_replace(coalesce(v_variant->>'price',''), '[^0-9.]', '', 'g'), '')::numeric,
      0
    );
  else
    new.variant_name := null;
    new.unit_price := coalesce(
      nullif(regexp_replace(coalesce(v_product->>'price',''), '[^0-9.]', '', 'g'), '')::numeric,
      0
    );
  end if;

  new.product_name := coalesce(v_product->>'name','Product');
  return new;
end;
$$;

revoke all on function public.set_cod_order_item_pricing() from public, anon, authenticated;
