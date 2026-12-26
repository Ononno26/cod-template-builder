drop policy if exists "Admins can view all COD orders" on public.cod_orders;
create policy "Admins can view all COD orders" on public.cod_orders
for select to authenticated using ((select public.is_delivery_admin()));

drop policy if exists "Admins can update all COD orders" on public.cod_orders;
create policy "Admins can update all COD orders" on public.cod_orders
for update to authenticated
using ((select public.is_delivery_admin()))
with check ((select public.is_delivery_admin()));

drop policy if exists "Admins can view all COD order items" on public.cod_order_items;
create policy "Admins can view all COD order items" on public.cod_order_items
for select to authenticated using ((select public.is_delivery_admin()));

drop policy if exists "Admins can view all landing pages" on public.seller_landing_pages;
create policy "Admins can view all landing pages" on public.seller_landing_pages
for select to authenticated using ((select public.is_delivery_admin()));
