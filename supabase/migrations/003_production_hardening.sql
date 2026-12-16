-- ============================================================================
-- Trimitra Publication - Migration 003: Production Hardening
-- Atomic Stock Reservations, Webhook Idempotency, Distributed Rate Limits,
-- and Scaling Indexes
-- ============================================================================

-- 1. Order reservation columns
alter table public.orders
  add column if not exists stock_reserved boolean not null default false,
  add column if not exists reservation_expires_at timestamptz;

-- 2. Scaling & reporting indexes
create index if not exists idx_orders_payment_created
  on public.orders(payment_status, created_at desc);

create index if not exists idx_orders_pending_reservation
  on public.orders(reservation_expires_at)
  where payment_status = 'pending' and stock_reserved = true;

create index if not exists idx_books_active_created
  on public.books(is_active, created_at desc);

create index if not exists idx_books_active_price
  on public.books(is_active, selling_price asc);

create index if not exists idx_returns_status_created
  on public.return_requests(status, created_at desc);

create index if not exists idx_inquiries_status_created
  on public.contact_inquiries(status, created_at desc);

-- 3. Distributed Webhook Idempotency Log
create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_key text not null unique,
  processed_at timestamptz not null default now()
);

alter table public.webhook_events enable row level security;

drop policy if exists "Admin read webhook events" on public.webhook_events;
create policy "Admin read webhook events" on public.webhook_events
  for select using (public.is_admin());

-- 4. Distributed Serverless Rate Limiting Table & RPC
create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  request_count int not null default 1
);

alter table public.rate_limits enable row level security;

create or replace function public.check_rate_limit(
  p_key text,
  p_limit int,
  p_window_ms int
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_window interval := make_interval(secs => greatest(1, p_window_ms / 1000.0));
  v_row public.rate_limits%rowtype;
  v_allowed boolean;
  v_remaining int;
  v_retry_after int := 0;
begin
  -- Opportunistic cleanup of stale buckets (~1% of calls)
  if random() < 0.01 then
    delete from public.rate_limits
    where window_start < v_now - interval '1 hour';
  end if;

  insert into public.rate_limits (key, window_start, request_count)
  values (p_key, v_now, 1)
  on conflict (key) do update
    set
      request_count = case
        when public.rate_limits.window_start + v_window <= v_now then 1
        else public.rate_limits.request_count + 1
      end,
      window_start = case
        when public.rate_limits.window_start + v_window <= v_now then v_now
        else public.rate_limits.window_start
      end
  returning * into v_row;

  if v_row.request_count > p_limit then
    v_allowed := false;
    v_remaining := 0;
    v_retry_after := greatest(
      1,
      ceil(extract(epoch from ((v_row.window_start + v_window) - v_now)))::int
    );
  else
    v_allowed := true;
    v_remaining := greatest(0, p_limit - v_row.request_count);
  end if;

  return jsonb_build_object(
    'allowed', v_allowed,
    'remaining', v_remaining,
    'retry_after_seconds', v_retry_after
  );
end;
$$;

-- 5. Release Expired Stock Reservations (for abandoned pending checkouts)
create or replace function public.release_expired_reservations()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_item record;
  v_combo_item record;
  v_released_count int := 0;
begin
  for v_order in
    select id
    from public.orders
    where payment_status = 'pending'
      and stock_reserved = true
      and reservation_expires_at is not null
      and reservation_expires_at < now()
    for update skip locked
  loop
    for v_item in
      select book_id, combo_id, quantity
      from public.order_items
      where order_id = v_order.id
    loop
      if v_item.book_id is not null then
        update public.inventory
        set reserved_stock = greatest(0, reserved_stock - v_item.quantity)
        where book_id = v_item.book_id;
      elsif v_item.combo_id is not null then
        for v_combo_item in
          select book_id, quantity
          from public.combo_items
          where combo_id = v_item.combo_id
        loop
          update public.inventory
          set reserved_stock = greatest(0, reserved_stock - (v_combo_item.quantity * v_item.quantity))
          where book_id = v_combo_item.book_id;
        end loop;
      end if;
    end loop;

    update public.orders
    set stock_reserved = false,
        payment_status = 'failed',
        status = 'cancelled'
    where id = v_order.id;

    insert into public.order_status_history (order_id, status, note)
    values (v_order.id, 'cancelled', 'Payment window expired; stock reservation released');

    v_released_count := v_released_count + 1;
  end loop;

  return v_released_count;
end;
$$;

-- 6. Atomic Stock Reservation RPC (locks inventory rows in deterministic order)
create or replace function public.reserve_stock_for_order(
  p_order_id uuid,
  p_ttl_minutes int default 15
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_req record;
  v_inv public.inventory%rowtype;
begin
  perform public.release_expired_reservations();

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Order not found');
  end if;

  if v_order.stock_reserved then
    return jsonb_build_object('ok', true, 'already_reserved', true);
  end if;

  -- Aggregate required quantities per book_id in deterministic order to avoid deadlocks
  for v_req in
    with required_books as (
      select oi.book_id, oi.quantity as qty
      from public.order_items oi
      where oi.order_id = p_order_id and oi.book_id is not null
      union all
      select ci.book_id, (ci.quantity * oi.quantity) as qty
      from public.order_items oi
      join public.combo_items ci on ci.combo_id = oi.combo_id
      where oi.order_id = p_order_id and oi.combo_id is not null
    )
    select book_id, sum(qty)::int as total_qty
    from required_books
    group by book_id
    order by book_id asc
  loop
    select * into v_inv
    from public.inventory
    where book_id = v_req.book_id
    for update;

    if not found or (v_inv.available_stock - v_inv.reserved_stock) < v_req.total_qty then
      raise exception 'Insufficient available stock for book %', v_req.book_id;
    end if;

    update public.inventory
    set reserved_stock = reserved_stock + v_req.total_qty
    where book_id = v_req.book_id;
  end loop;

  update public.orders
  set stock_reserved = true,
      reservation_expires_at = now() + make_interval(mins => greatest(5, p_ttl_minutes))
  where id = p_order_id;

  return jsonb_build_object('ok', true, 'already_reserved', false);
end;
$$;

-- 7. Release Reservation on Explicit Cancel / Payment Failure
create or replace function public.release_order_reservation(
  p_order_id uuid,
  p_mark_failed boolean default true
)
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

  if not found then
    return;
  end if;

  if v_order.stock_reserved then
    for v_item in
      select book_id, combo_id, quantity
      from public.order_items
      where order_id = p_order_id
    loop
      if v_item.book_id is not null then
        update public.inventory
        set reserved_stock = greatest(0, reserved_stock - v_item.quantity)
        where book_id = v_item.book_id;
      elsif v_item.combo_id is not null then
        for v_combo_item in
          select book_id, quantity
          from public.combo_items
          where combo_id = v_item.combo_id
        loop
          update public.inventory
          set reserved_stock = greatest(0, reserved_stock - (v_combo_item.quantity * v_item.quantity))
          where book_id = v_combo_item.book_id;
        end loop;
      end if;
    end loop;
  end if;

  if p_mark_failed and v_order.payment_status = 'pending' then
    update public.orders
    set stock_reserved = false,
        payment_status = 'failed',
        status = 'cancelled'
    where id = p_order_id;

    update public.payments
    set status = 'failed'
    where order_id = p_order_id and status = 'pending';
  else
    update public.orders
    set stock_reserved = false
    where id = p_order_id;
  end if;
end;
$$;

-- 8. Hardened Atomic Finalize Paid Order RPC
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
  v_req record;
  v_inv public.inventory%rowtype;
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

  -- Verify the payment record matches BOTH order_id and razorpay_order_id
  update public.payments
  set razorpay_payment_id = p_razorpay_payment_id,
      razorpay_signature = p_razorpay_signature,
      method = coalesce(p_method, method),
      status = 'paid',
      raw_payload = coalesce(p_raw_payload, raw_payload)
  where order_id = p_order_id
    and razorpay_order_id = p_razorpay_order_id;

  if not found then
    raise exception 'Payment record mismatch for order % and razorpay_order_id %', p_order_id, p_razorpay_order_id;
  end if;

  -- Convert reserved stock or deduct unreserved stock atomically
  if v_order.stock_deducted = false then
    for v_req in
      with required_books as (
        select oi.book_id, oi.quantity as qty
        from public.order_items oi
        where oi.order_id = p_order_id and oi.book_id is not null
        union all
        select ci.book_id, (ci.quantity * oi.quantity) as qty
        from public.order_items oi
        join public.combo_items ci on ci.combo_id = oi.combo_id
        where oi.order_id = p_order_id and oi.combo_id is not null
      )
      select book_id, sum(qty)::int as total_qty
      from required_books
      group by book_id
      order by book_id asc
    loop
      select * into v_inv
      from public.inventory
      where book_id = v_req.book_id
      for update;

      if not found then
        raise exception 'Inventory record missing for book %', v_req.book_id;
      end if;

      if v_order.stock_reserved then
        if v_inv.available_stock < v_req.total_qty then
          raise exception 'Insufficient available stock for reserved book %', v_req.book_id;
        end if;
        update public.inventory
        set available_stock = available_stock - v_req.total_qty,
            reserved_stock = greatest(0, reserved_stock - v_req.total_qty)
        where book_id = v_req.book_id;
      else
        if (v_inv.available_stock - v_inv.reserved_stock) < v_req.total_qty then
          raise exception 'Insufficient stock for book %', v_req.book_id;
        end if;
        update public.inventory
        set available_stock = available_stock - v_req.total_qty
        where book_id = v_req.book_id;
      end if;
    end loop;
  end if;

  -- Update coupon usage count atomically if applied
  if v_order.coupon_id is not null then
    update public.coupons
    set used_count = used_count + 1
    where id = v_order.coupon_id
      and (usage_limit is null or used_count < usage_limit);
  end if;

  -- Mark order as paid & new_order
  update public.orders
  set payment_status = 'paid',
      status = 'new_order',
      stock_deducted = true,
      stock_reserved = false,
      reservation_expires_at = null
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
