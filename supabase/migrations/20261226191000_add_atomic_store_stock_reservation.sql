create or replace function public.reserve_store_variant_stock(p_variant_id uuid, p_quantity integer)
returns boolean
language plpgsql
set search_path = public
as $$
begin
  if p_quantity < 1 or p_quantity > 100 then return false; end if;
  update public.store_product_variants
  set stock_quantity = stock_quantity - p_quantity
  where id = p_variant_id and is_active = true and stock_quantity >= p_quantity;
  return found;
end;
$$;
create or replace function public.release_store_variant_stock(p_variant_id uuid, p_quantity integer)
returns boolean
language plpgsql
set search_path = public
as $$
begin
  if p_quantity < 1 or p_quantity > 100 then return false; end if;
  update public.store_product_variants
  set stock_quantity = stock_quantity + p_quantity
  where id = p_variant_id;
  return found;
end;
$$;
revoke all on function public.reserve_store_variant_stock(uuid, integer) from public, anon, authenticated;
revoke all on function public.release_store_variant_stock(uuid, integer) from public, anon, authenticated;
grant execute on function public.reserve_store_variant_stock(uuid, integer) to service_role;
grant execute on function public.release_store_variant_stock(uuid, integer) to service_role;

