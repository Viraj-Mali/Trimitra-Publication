-- ============================================================================
-- Trimitra Publication - Storage Buckets & Atomic Inventory / Order RPCs
-- ============================================================================

-- 1. Create Supabase Storage Buckets for book covers and sample PDFs
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('book-covers', 'book-covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('sample-pdfs', 'sample-pdfs', true, 15728640, array['application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS Policies: public read, admin-only write/delete
drop policy if exists "Public read book covers" on storage.objects;
create policy "Public read book covers"
  on storage.objects for select
  using (bucket_id in ('book-covers', 'sample-pdfs'));

drop policy if exists "Admin upload book assets" on storage.objects;
create policy "Admin upload book assets"
  on storage.objects for insert
  with check (bucket_id in ('book-covers', 'sample-pdfs') and public.is_admin());

drop policy if exists "Admin update book assets" on storage.objects;
create policy "Admin update book assets"
  on storage.objects for update
  using (bucket_id in ('book-covers', 'sample-pdfs') and public.is_admin());

drop policy if exists "Admin delete book assets" on storage.objects;
create policy "Admin delete book assets"
  on storage.objects for delete
  using (bucket_id in ('book-covers', 'sample-pdfs') and public.is_admin());

-- 2. Atomic Stock Deduction RPC (idempotent per order)
create or replace function public.finalize_paid_order(
  p_order_id uuid,
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_razorpay_signature text,
  p_method text default null,
  p_raw_payload jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_combo_item record;
  v_needed int;
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Order not found');
  end if;

  -- Idempotent return if already paid and stock deducted
  if v_order.payment_status = 'paid' and v_order.stock_deducted = true then
    return jsonb_build_object('ok', true, 'already_processed', true, 'order_number', v_order.order_number);
  end if;

  -- Deduct stock atomically for all order items (books and combo components)
  if v_order.stock_deducted = false then
    for v_item in
      select book_id, combo_id, quantity
      from public.order_items
      where order_id = p_order_id
    loop
      if v_item.book_id is not null then
        update public.inventory
        set available_stock = available_stock - v_item.quantity
        where book_id = v_item.book_id
          and available_stock >= v_item.quantity;

        if not found then
          raise exception 'Insufficient stock for book %', v_item.book_id;
        end if;
      elsif v_item.combo_id is not null then
        for v_combo_item in
          select book_id, quantity
          from public.combo_items
          where combo_id = v_item.combo_id
        loop
          v_needed := v_combo_item.quantity * v_item.quantity;
          update public.inventory
          set available_stock = available_stock - v_needed
          where book_id = v_combo_item.book_id
            and available_stock >= v_needed;

          if not found then
            raise exception 'Insufficient stock for combo book %', v_combo_item.book_id;
          end if;
        end loop;
      end if;
    end loop;
  end if;

  -- Update coupon usage count if applied
  if v_order.coupon_id is not null then
    update public.coupons
    set used_count = used_count + 1
    where id = v_order.coupon_id
      and (usage_limit is null or used_count < usage_limit);
  end if;

  -- Update payment record
  update public.payments
  set razorpay_payment_id = p_razorpay_payment_id,
      razorpay_signature = p_razorpay_signature,
      method = coalesce(p_method, method),
      status = 'paid',
      raw_payload = coalesce(p_raw_payload, raw_payload)
  where order_id = p_order_id
    and razorpay_order_id = p_razorpay_order_id;

  -- Mark order as paid & new_order
  update public.orders
  set payment_status = 'paid',
      status = 'new_order',
      stock_deducted = true
  where id = p_order_id;

  insert into public.order_status_history (order_id, status, note)
  values (p_order_id, 'new_order', 'Online payment verified via Razorpay');

  return jsonb_build_object(
    'ok', true,
    'already_processed', false,
    'order_number', v_order.order_number
  );
end;
$$;

-- 3. Restore Stock on Admin Cancel/Reject (when stock had been deducted)
create or replace function public.restore_stock_for_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_combo_item record;
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found or v_order.stock_deducted = false then
    return;
  end if;

  for v_item in
    select book_id, combo_id, quantity
    from public.order_items
    where order_id = p_order_id
  loop
    if v_item.book_id is not null then
      update public.inventory
      set available_stock = available_stock + v_item.quantity
      where book_id = v_item.book_id;
    elsif v_item.combo_id is not null then
      for v_combo_item in
        select book_id, quantity
        from public.combo_items
        where combo_id = v_item.combo_id
      loop
        update public.inventory
        set available_stock = available_stock + (v_combo_item.quantity * v_item.quantity)
        where book_id = v_combo_item.book_id;
      end loop;
    end if;
  end loop;

  update public.orders
  set stock_deducted = false
  where id = p_order_id;
end;
$$;
