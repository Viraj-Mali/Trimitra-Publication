-- ============================================================================
-- Trimitra Publication - Migration 005: Security & Performance Hardening
-- Resolves Supabase Security & Performance Advisor warnings:
--   1. Revoke anon/authenticated EXECUTE on internal SECURITY DEFINER RPCs
--   2. Pin search_path on set_updated_at()
--   3. Add explicit admin-only policy on rate_limits
--   4. Wrap auth.uid() in (select auth.uid()) for RLS initplan optimization
--   5. Add covering indexes for foreign keys
-- ============================================================================

-- 1. Pin search_path on set_updated_at()
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Revoke public/anon/authenticated EXECUTE on internal server-only RPCs
revoke all on function public.check_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, int, int) to service_role;

revoke all on function public.finalize_paid_order(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.finalize_paid_order(uuid, text, text, text, text, jsonb) to service_role;

revoke all on function public.release_expired_reservations() from public, anon, authenticated;
grant execute on function public.release_expired_reservations() to service_role;

revoke all on function public.release_order_reservation(uuid, boolean) from public, anon, authenticated;
grant execute on function public.release_order_reservation(uuid, boolean) to service_role;

revoke all on function public.reserve_stock_for_order(uuid, int) from public, anon, authenticated;
grant execute on function public.reserve_stock_for_order(uuid, int) to service_role;

revoke all on function public.restore_stock_for_order(uuid) from public, anon, authenticated;
grant execute on function public.restore_stock_for_order(uuid) to service_role;

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- 3. Explicit admin policy on rate_limits
drop policy if exists "Admin read rate limits" on public.rate_limits;
create policy "Admin read rate limits" on public.rate_limits
  for select using (public.is_admin());

-- 4. Optimize RLS policies with (select auth.uid())
drop policy if exists "Public read approved reviews" on public.reviews;
create policy "Public read approved reviews" on public.reviews
  for select using (is_approved = true or (select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Users read own profile" on public.users;
create policy "Users read own profile" on public.users
  for select using ((select auth.uid()) = id or public.is_admin());

drop policy if exists "Users update own profile" on public.users;
create policy "Users update own profile" on public.users
  for update using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "Users manage own addresses" on public.addresses;
create policy "Users manage own addresses" on public.addresses
  for all using ((select auth.uid()) = user_id or public.is_admin())
  with check ((select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Users manage own wishlist" on public.wishlists;
create policy "Users manage own wishlist" on public.wishlists
  for all using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users create own review" on public.reviews;
create policy "Users create own review" on public.reviews
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own review" on public.reviews;
create policy "Users update own review" on public.reviews
  for update using ((select auth.uid()) = user_id or public.is_admin())
  with check ((select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Users delete own review" on public.reviews;
create policy "Users delete own review" on public.reviews
  for delete using ((select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders" on public.orders
  for select using ((select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Users read own order items" on public.order_items;
create policy "Users read own order items" on public.order_items
  for select using (
    exists (select 1 from public.orders o where o.id = order_id and (o.user_id = (select auth.uid()) or public.is_admin()))
  );

drop policy if exists "Users read own order history" on public.order_status_history;
create policy "Users read own order history" on public.order_status_history
  for select using (
    exists (select 1 from public.orders o where o.id = order_id and (o.user_id = (select auth.uid()) or public.is_admin()))
  );

drop policy if exists "Users read own payments" on public.payments;
create policy "Users read own payments" on public.payments
  for select using (
    exists (select 1 from public.orders o where o.id = order_id and (o.user_id = (select auth.uid()) or public.is_admin()))
  );

drop policy if exists "Users read own shipments" on public.shipments;
create policy "Users read own shipments" on public.shipments
  for select using (
    exists (select 1 from public.orders o where o.id = order_id and (o.user_id = (select auth.uid()) or public.is_admin()))
  );

drop policy if exists "Users manage own returns" on public.return_requests;
create policy "Users manage own returns" on public.return_requests
  for select using ((select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Users create own return" on public.return_requests;
create policy "Users create own return" on public.return_requests
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "Admins read own admin row" on public.admins;
create policy "Admins read own admin row" on public.admins
  for select using ((select auth.uid()) = id or public.is_admin());

-- 5. Covering indexes for foreign keys
create index if not exists idx_combo_items_book on public.combo_items(book_id);
create index if not exists idx_order_items_book on public.order_items(book_id);
create index if not exists idx_order_items_combo on public.order_items(combo_id);
create index if not exists idx_order_history_changed_by on public.order_status_history(changed_by);
create index if not exists idx_orders_coupon on public.orders(coupon_id);
create index if not exists idx_return_requests_order on public.return_requests(order_id);
create index if not exists idx_return_requests_user on public.return_requests(user_id);
create index if not exists idx_reviews_user on public.reviews(user_id);
create index if not exists idx_wishlists_book on public.wishlists(book_id);
