-- ============================================================================
-- Trimitra Publication - Migration 006: Payment & Transaction Integrity Hardening
-- Addresses:
--   F-05: Atomic coupon reservation ledger (coupon_reservations)
--   F-06: Delayed Razorpay capture reconciliation (payment_reconciliations)
--   F-07: Durable refund state & idempotency tracking (refunds)
-- ============================================================================

-- 1. Coupon Reservations Ledger (keeps coupons.used_count = completed redemptions)
create table if not exists public.coupon_reservations (
  order_id uuid primary key references public.orders(id) on delete cascade,
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'reserved'
    check (status in ('reserved', 'redeemed', 'released')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_coupon_reservations_coupon_status
  on public.coupon_reservations(coupon_id, status);
create index if not exists idx_coupon_reservations_user
  on public.coupon_reservations(user_id);

drop trigger if exists trg_coupon_reservations_updated_at on public.coupon_reservations;
create trigger trg_coupon_reservations_updated_at
  before update on public.coupon_reservations
  for each row execute function public.set_updated_at();

alter table public.coupon_reservations enable row level security;

drop policy if exists "Admin manage coupon reservations" on public.coupon_reservations;
create policy "Admin manage coupon reservations" on public.coupon_reservations
  for all using (public.is_admin()) with check (public.is_admin());

-- 2. Payment Reconciliations Table (for delayed captures on expired/out-of-stock orders)
create table if not exists public.payment_reconciliations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  payment_id uuid references public.payments(id) on delete set null,
  razorpay_order_id text not null,
  razorpay_payment_id text not null,
  amount numeric(10, 2) not null check (amount >= 0),
  reason text not null,
  status text not null default 'pending_review'
    check (status in ('pending_review', 'refund_initiated', 'refunded', 'resolved')),
  refund_id text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payment_reconciliations_status
  on public.payment_reconciliations(status, created_at desc);

drop trigger if exists trg_payment_reconciliations_updated_at on public.payment_reconciliations;
create trigger trg_payment_reconciliations_updated_at
  before update on public.payment_reconciliations
  for each row execute function public.set_updated_at();

alter table public.payment_reconciliations enable row level security;

drop policy if exists "Admin manage payment reconciliations" on public.payment_reconciliations;
create policy "Admin manage payment reconciliations" on public.payment_reconciliations
  for all using (public.is_admin()) with check (public.is_admin());

-- 3. Durable Refunds Table (prevents duplicate refunds & tracks uncertain outcomes)
create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  payment_id uuid not null references public.payments(id) on delete restrict,
  return_request_id uuid references public.return_requests(id) on delete set null,
  idempotency_key text not null unique,
  razorpay_payment_id text not null,
  razorpay_refund_id text unique,
  amount numeric(10, 2) not null check (amount > 0),
  status text not null default 'pending'
    check (status in ('pending', 'processed', 'failed', 'unknown')),
  error_message text,
  initiated_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_refunds_order on public.refunds(order_id, created_at desc);
create index if not exists idx_refunds_payment on public.refunds(payment_id);
create index if not exists idx_refunds_status on public.refunds(status);

drop trigger if exists trg_refunds_updated_at on public.refunds;
create trigger trg_refunds_updated_at
  before update on public.refunds
  for each row execute function public.set_updated_at();

alter table public.refunds enable row level security;

drop policy if exists "Admin manage refunds" on public.refunds;
create policy "Admin manage refunds" on public.refunds
  for all using (public.is_admin()) with check (public.is_admin());

-- 4. Update release_expired_reservations() to also release active coupon reservations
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

    update public.coupon_reservations
    set status = 'released',
        updated_at = now()
    where order_id = v_order.id
      and status = 'reserved';

    update public.orders
    set stock_reserved = false,
        payment_status = 'failed',
        status = 'cancelled'
    where id = v_order.id;

    insert into public.order_status_history (order_id, status, note)
    values (v_order.id, 'cancelled', 'Payment window expired; stock and coupon reservations released');

    v_released_count := v_released_count + 1;
  end loop;

  return v_released_count;
end;
$$;

-- 5. Update reserve_stock_for_order() to atomically reserve coupon capacity + stock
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
  v_coupon public.coupons%rowtype;
  v_active_reserved int := 0;
  v_existing_coupon_res text;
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

  -- Atomically reserve coupon capacity before reserving stock
  if v_order.coupon_id is not null then
    select status into v_existing_coupon_res
    from public.coupon_reservations
    where order_id = p_order_id
    for update;

    if not found then
      select * into v_coupon
      from public.coupons
      where id = v_order.coupon_id
      for update;

      if not found or not v_coupon.is_active then
        raise exception 'Coupon is inactive or no longer valid';
      end if;

      if v_coupon.valid_from is not null and v_coupon.valid_from > now() then
        raise exception 'Coupon is not yet active';
      end if;

      if v_coupon.valid_until is not null and v_coupon.valid_until < now() then
        raise exception 'Coupon has expired';
      end if;

      select count(*)::int into v_active_reserved
      from public.coupon_reservations
      where coupon_id = v_order.coupon_id
        and status = 'reserved';

      if v_coupon.usage_limit is not null
         and (v_coupon.used_count + v_active_reserved) >= v_coupon.usage_limit then
        raise exception 'Coupon usage limit exceeded';
      end if;

      insert into public.coupon_reservations (order_id, coupon_id, user_id, status)
      values (p_order_id, v_order.coupon_id, v_order.user_id, 'reserved')
      on conflict (order_id) do nothing;
    end if;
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

-- 6. Update release_order_reservation() to idempotently release coupon reservations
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

  -- Idempotently release only active ('reserved') coupon reservation
  update public.coupon_reservations
  set status = 'released',
      updated_at = now()
  where order_id = p_order_id
    and status = 'reserved';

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

-- 7. Hardened finalize_paid_order() with delayed-capture reconciliation & idempotent coupon redemption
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
  v_payment_id uuid;
  v_req record;
  v_inv public.inventory%rowtype;
  v_stock_ok boolean := true;
  v_shortage_book uuid;
  v_was_cancelled boolean := false;
  v_coupon_res_status text;
  v_existing_reconciliation uuid;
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
    return jsonb_build_object(
      'ok', true,
      'already_processed', true,
      'order_number', v_order.order_number
    );
  end if;

  -- Idempotent return if a payment reconciliation conflict was already logged
  select id into v_existing_reconciliation
  from public.payment_reconciliations
  where order_id = p_order_id;

  if found then
    return jsonb_build_object(
      'ok', false,
      'conflict', true,
      'already_processed', true,
      'reason', 'insufficient_stock_after_expiry',
      'order_number', v_order.order_number,
      'razorpay_payment_id', p_razorpay_payment_id
    );
  end if;

  v_was_cancelled := (v_order.status = 'cancelled');

  -- Verify & durably record payment capture regardless of stock availability
  update public.payments
  set razorpay_payment_id = p_razorpay_payment_id,
      razorpay_signature = p_razorpay_signature,
      method = coalesce(p_method, method),
      status = 'paid',
      raw_payload = coalesce(p_raw_payload, raw_payload)
  where order_id = p_order_id
    and razorpay_order_id = p_razorpay_order_id
  returning id into v_payment_id;

  if not found then
    raise exception 'Payment record mismatch for order % and razorpay_order_id %', p_order_id, p_razorpay_order_id;
  end if;

  -- First pass: lock inventory rows in deterministic order and verify stock availability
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
        v_stock_ok := false;
        v_shortage_book := v_req.book_id;
        exit;
      end if;

      if v_order.stock_reserved then
        if v_inv.available_stock < v_req.total_qty then
          v_stock_ok := false;
          v_shortage_book := v_req.book_id;
          exit;
        end if;
      else
        if (v_inv.available_stock - v_inv.reserved_stock) < v_req.total_qty then
          v_stock_ok := false;
          v_shortage_book := v_req.book_id;
          exit;
        end if;
      end if;
    end loop;

    -- Scenario C: Delayed capture after expiry with insufficient stock -> preserve payment & create reconciliation task
    if not v_stock_ok then
      update public.orders
      set payment_status = 'paid',
          stock_reserved = false,
          stock_deducted = false,
          reservation_expires_at = null
      where id = p_order_id;

      insert into public.payment_reconciliations (
        order_id,
        payment_id,
        razorpay_order_id,
        razorpay_payment_id,
        amount,
        reason,
        status,
        notes
      )
      values (
        p_order_id,
        v_payment_id,
        p_razorpay_order_id,
        p_razorpay_payment_id,
        v_order.total_amount,
        'insufficient_stock_after_expiry',
        'pending_review',
        format('Insufficient stock for book %s when payment captured after reservation expiry.', v_shortage_book)
      )
      on conflict (order_id) do nothing;

      insert into public.order_status_history (order_id, status, note)
      values (
        p_order_id,
        v_order.status,
        format('Payment %s captured after reservation expiry with insufficient stock; queued for refund reconciliation.', p_razorpay_payment_id)
      );

      return jsonb_build_object(
        'ok', false,
        'conflict', true,
        'already_processed', false,
        'reason', 'insufficient_stock_after_expiry',
        'order_number', v_order.order_number,
        'razorpay_payment_id', p_razorpay_payment_id
      );
    end if;

    -- Second pass: deduct stock atomically (locks already held in transaction)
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
      if v_order.stock_reserved then
        update public.inventory
        set available_stock = available_stock - v_req.total_qty,
            reserved_stock = greatest(0, reserved_stock - v_req.total_qty)
        where book_id = v_req.book_id;
      else
        update public.inventory
        set available_stock = available_stock - v_req.total_qty
        where book_id = v_req.book_id;
      end if;
    end loop;
  end if;

  -- Redeem coupon exactly once via reservation ledger
  if v_order.coupon_id is not null then
    perform 1 from public.coupons where id = v_order.coupon_id for update;

    select status into v_coupon_res_status
    from public.coupon_reservations
    where order_id = p_order_id
    for update;

    if not found then
      insert into public.coupon_reservations (order_id, coupon_id, user_id, status)
      values (p_order_id, v_order.coupon_id, v_order.user_id, 'redeemed')
      on conflict (order_id) do nothing;

      update public.coupons
      set used_count = used_count + 1
      where id = v_order.coupon_id;
    elsif v_coupon_res_status <> 'redeemed' then
      update public.coupon_reservations
      set status = 'redeemed',
          updated_at = now()
      where order_id = p_order_id;

      update public.coupons
      set used_count = used_count + 1
      where id = v_order.coupon_id;
    end if;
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
  values (
    p_order_id,
    'new_order',
    case
      when v_was_cancelled then 'Late payment verified via Razorpay after expiry; stock re-allocated and order confirmed'
      else 'Online payment verified via Razorpay'
    end
  );

  return jsonb_build_object(
    'ok', true,
    'already_processed', false,
    'recovered_from_expiry', v_was_cancelled,
    'order_number', v_order.order_number
  );
end;
$$;

-- 8. Maintain strict execution privileges matching Migration 005
revoke all on function public.finalize_paid_order(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.finalize_paid_order(uuid, text, text, text, text, jsonb) to service_role;

revoke all on function public.release_expired_reservations() from public, anon, authenticated;
grant execute on function public.release_expired_reservations() to service_role;

revoke all on function public.release_order_reservation(uuid, boolean) from public, anon, authenticated;
grant execute on function public.release_order_reservation(uuid, boolean) to service_role;

revoke all on function public.reserve_stock_for_order(uuid, int) from public, anon, authenticated;
grant execute on function public.reserve_stock_for_order(uuid, int) to service_role;
