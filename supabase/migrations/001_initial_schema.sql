-- ============================================================================
-- Trimitra Publication - Complete PostgreSQL Schema & Row-Level Security
-- Target: Supabase PostgreSQL 15+
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.order_status as enum (
    'new_order',
    'confirmed',
    'processing',
    'shipped',
    'in_transit',
    'delivered',
    'cancelled',
    'returned'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_status as enum (
    'pending',
    'paid',
    'failed',
    'refunded'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.coupon_discount_type as enum ('percentage', 'fixed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.return_status as enum (
    'requested',
    'approved',
    'rejected',
    'refunded'
  );
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- Utility Trigger: updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- Users & Admins
-- ----------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null unique,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

create table if not exists public.admins (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null default 'super_admin' check (role in ('super_admin', 'manager')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Security-definer helper for RLS (checks admins table, never user_metadata)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admins
    where id = auth.uid()
      and is_active = true
  );
$$;

-- Auto-create customer profile when a user registers via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, full_name, email, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data->>'phone'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case
          when public.users.full_name = '' then excluded.full_name
          else public.users.full_name
        end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- Categories, Books, Book Images, Inventory
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  display_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create sequence if not exists public.book_code_seq start 1;

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  book_code text not null unique default ('BK' || lpad(nextval('public.book_code_seq')::text, 3, '0')),
  title text not null,
  slug text not null unique,
  author_name text not null default 'Trimitra Author Team',
  description text not null,
  category_id uuid references public.categories(id) on delete set null,
  language text not null default 'English',
  page_count int not null default 0 check (page_count >= 0),
  mrp numeric(10, 2) not null check (mrp >= 0),
  selling_price numeric(10, 2) not null check (selling_price >= 0),
  discount_percent int not null default 0 check (discount_percent between 0 and 100),
  isbn text,
  sample_pdf_url text,
  publication_date date,
  edition text default '1st Edition',
  weight_grams int not null default 400 check (weight_grams > 0),
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_books_updated_at on public.books;
create trigger trg_books_updated_at
  before update on public.books
  for each row execute function public.set_updated_at();

create index if not exists idx_books_category_active on public.books(category_id, is_active);
create index if not exists idx_books_language on public.books(language);
create index if not exists idx_books_featured on public.books(is_featured) where is_active = true;
create index if not exists idx_books_search_fts on public.books
  using gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(author_name, '') || ' ' || coalesce(description, '')));

create table if not exists public.book_images (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  image_url text not null,
  alt_text text,
  is_primary boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_book_images_book on public.book_images(book_id, sort_order);

create table if not exists public.inventory (
  book_id uuid primary key references public.books(id) on delete cascade,
  available_stock int not null default 0 check (available_stock >= 0),
  reserved_stock int not null default 0 check (reserved_stock >= 0),
  low_stock_threshold int not null default 5 check (low_stock_threshold >= 0),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_inventory_updated_at on public.inventory;
create trigger trg_inventory_updated_at
  before update on public.inventory
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Combos
-- ----------------------------------------------------------------------------
create table if not exists public.combos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text,
  image_url text,
  combo_price numeric(10, 2) not null check (combo_price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_combos_updated_at on public.combos;
create trigger trg_combos_updated_at
  before update on public.combos
  for each row execute function public.set_updated_at();

create table if not exists public.combo_items (
  combo_id uuid not null references public.combos(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  quantity int not null default 1 check (quantity > 0),
  primary key (combo_id, book_id)
);

-- ----------------------------------------------------------------------------
-- Customer Addresses & Wishlists & Reviews
-- ----------------------------------------------------------------------------
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  full_name text not null,
  phone text not null,
  email text not null,
  address_line1 text not null,
  address_line2 text,
  city text not null,
  state text not null,
  pin_code char(6) not null check (pin_code ~ '^[0-9]{6}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_addresses_user on public.addresses(user_id);

create table if not exists public.wishlists (
  user_id uuid not null references public.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  title text,
  comment text not null,
  is_verified_purchase boolean not null default false,
  is_approved boolean not null default true,
  created_at timestamptz not null default now(),
  unique (book_id, user_id)
);

create index if not exists idx_reviews_book_approved on public.reviews(book_id, is_approved);

-- ----------------------------------------------------------------------------
-- Coupons
-- ----------------------------------------------------------------------------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text,
  discount_type public.coupon_discount_type not null,
  discount_value numeric(10, 2) not null check (discount_value > 0),
  min_order_amount numeric(10, 2) not null default 0 check (min_order_amount >= 0),
  max_discount_amount numeric(10, 2) check (max_discount_amount is null or max_discount_amount >= 0),
  usage_limit int check (usage_limit is null or usage_limit > 0),
  used_count int not null default 0 check (used_count >= 0),
  valid_from timestamptz,
  valid_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Orders, Order Items, Status History, Payments, Shipments, Returns
-- ----------------------------------------------------------------------------
create sequence if not exists public.order_number_seq start 1;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('ORD' || lpad(nextval('public.order_number_seq')::text, 4, '0')),
  user_id uuid not null references public.users(id) on delete restrict,
  status public.order_status not null default 'new_order',
  payment_status public.payment_status not null default 'pending',
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  discount_amount numeric(10, 2) not null default 0 check (discount_amount >= 0),
  shipping_charges numeric(10, 2) not null default 0 check (shipping_charges >= 0),
  tax_amount numeric(10, 2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  coupon_id uuid references public.coupons(id) on delete set null,
  shipping_address_snapshot jsonb not null,
  customer_notes text,
  stock_deducted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create index if not exists idx_orders_user_created on public.orders(user_id, created_at desc);
create index if not exists idx_orders_status_created on public.orders(status, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  book_id uuid references public.books(id) on delete set null,
  combo_id uuid references public.combos(id) on delete set null,
  title_snapshot text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity int not null check (quantity > 0),
  weight_grams_snapshot int not null default 400 check (weight_grams_snapshot > 0),
  line_total numeric(10, 2) not null check (line_total >= 0)
);

create index if not exists idx_order_items_order on public.order_items(order_id);

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status public.order_status not null,
  note text,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_history_order on public.order_status_history(order_id, created_at asc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  gateway text not null default 'razorpay',
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_signature text,
  method text,
  amount numeric(10, 2) not null check (amount >= 0),
  currency text not null default 'INR',
  status public.payment_status not null default 'pending',
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_payments_updated_at on public.payments;
create trigger trg_payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

create index if not exists idx_payments_order on public.payments(order_id);

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  provider text not null default 'shiprocket',
  shiprocket_order_id text,
  shiprocket_shipment_id text,
  courier_name text,
  awb_number text,
  tracking_url text,
  shipping_label_url text,
  delivery_status text,
  shipped_at timestamptz,
  delivered_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists idx_shipments_awb on public.shipments(awb_number);

create table if not exists public.return_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  reason text not null,
  status public.return_status not null default 'requested',
  refund_amount numeric(10, 2),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_return_requests_updated_at on public.return_requests;
create trigger trg_return_requests_updated_at
  before update on public.return_requests
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Contact Inquiries & Site Settings
-- ----------------------------------------------------------------------------
create table if not exists public.contact_inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  subject text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved')),
  created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- Enable Row-Level Security (RLS) on ALL tables
-- ============================================================================
alter table public.users enable row level security;
alter table public.admins enable row level security;
alter table public.categories enable row level security;
alter table public.books enable row level security;
alter table public.book_images enable row level security;
alter table public.inventory enable row level security;
alter table public.combos enable row level security;
alter table public.combo_items enable row level security;
alter table public.addresses enable row level security;
alter table public.wishlists enable row level security;
alter table public.reviews enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.payments enable row level security;
alter table public.shipments enable row level security;
alter table public.return_requests enable row level security;
alter table public.contact_inquiries enable row level security;
alter table public.site_settings enable row level security;

-- Public Read Policies (Storefront Catalog & Settings)
drop policy if exists "Public read active categories" on public.categories;
create policy "Public read active categories" on public.categories
  for select using (is_active = true or public.is_admin());

drop policy if exists "Public read active books" on public.books;
create policy "Public read active books" on public.books
  for select using (is_active = true or public.is_admin());

drop policy if exists "Public read book images" on public.book_images;
create policy "Public read book images" on public.book_images
  for select using (
    exists (select 1 from public.books b where b.id = book_id and (b.is_active = true or public.is_admin()))
  );

drop policy if exists "Public read inventory" on public.inventory;
create policy "Public read inventory" on public.inventory
  for select using (true);

drop policy if exists "Public read active combos" on public.combos;
create policy "Public read active combos" on public.combos
  for select using (is_active = true or public.is_admin());

drop policy if exists "Public read combo items" on public.combo_items;
create policy "Public read combo items" on public.combo_items
  for select using (true);

drop policy if exists "Public read approved reviews" on public.reviews;
create policy "Public read approved reviews" on public.reviews
  for select using (is_approved = true or auth.uid() = user_id or public.is_admin());

drop policy if exists "Public read site settings" on public.site_settings;
create policy "Public read site settings" on public.site_settings
  for select using (true);

-- Customer Self-Service Policies
drop policy if exists "Users read own profile" on public.users;
create policy "Users read own profile" on public.users
  for select using (auth.uid() = id or public.is_admin());

drop policy if exists "Users update own profile" on public.users;
create policy "Users update own profile" on public.users
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users manage own addresses" on public.addresses;
create policy "Users manage own addresses" on public.addresses
  for all using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "Users manage own wishlist" on public.wishlists;
create policy "Users manage own wishlist" on public.wishlists
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users create own review" on public.reviews;
create policy "Users create own review" on public.reviews
  for insert with check (auth.uid() = user_id);

drop policy if exists "Users update own review" on public.reviews;
create policy "Users update own review" on public.reviews
  for update using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "Users delete own review" on public.reviews;
create policy "Users delete own review" on public.reviews
  for delete using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders" on public.orders
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Users read own order items" on public.order_items;
create policy "Users read own order items" on public.order_items
  for select using (
    exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin()))
  );

drop policy if exists "Users read own order history" on public.order_status_history;
create policy "Users read own order history" on public.order_status_history
  for select using (
    exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin()))
  );

drop policy if exists "Users read own payments" on public.payments;
create policy "Users read own payments" on public.payments
  for select using (
    exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin()))
  );

drop policy if exists "Users read own shipments" on public.shipments;
create policy "Users read own shipments" on public.shipments
  for select using (
    exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin()))
  );

drop policy if exists "Users manage own returns" on public.return_requests;
create policy "Users manage own returns" on public.return_requests
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Users create own return" on public.return_requests;
create policy "Users create own return" on public.return_requests
  for insert with check (auth.uid() = user_id);

-- Contact inquiries: public insert, admin read/manage
drop policy if exists "Public submit contact inquiry" on public.contact_inquiries;
create policy "Public submit contact inquiry" on public.contact_inquiries
  for insert with check (true);

drop policy if exists "Admin read contact inquiries" on public.contact_inquiries;
create policy "Admin read contact inquiries" on public.contact_inquiries
  for all using (public.is_admin()) with check (public.is_admin());

-- Admin-only Policies
drop policy if exists "Admins read own admin row" on public.admins;
create policy "Admins read own admin row" on public.admins
  for select using (auth.uid() = id or public.is_admin());

drop policy if exists "Admin manage categories" on public.categories;
create policy "Admin manage categories" on public.categories
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage books" on public.books;
create policy "Admin manage books" on public.books
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage book images" on public.book_images;
create policy "Admin manage book images" on public.book_images
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage inventory" on public.inventory;
create policy "Admin manage inventory" on public.inventory
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage combos" on public.combos;
create policy "Admin manage combos" on public.combos
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage combo items" on public.combo_items;
create policy "Admin manage combo items" on public.combo_items
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage coupons" on public.coupons;
create policy "Admin manage coupons" on public.coupons
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage orders" on public.orders;
create policy "Admin manage orders" on public.orders
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage order items" on public.order_items;
create policy "Admin manage order items" on public.order_items
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage order history" on public.order_status_history;
create policy "Admin manage order history" on public.order_status_history
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage payments" on public.payments;
create policy "Admin manage payments" on public.payments
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage shipments" on public.shipments;
create policy "Admin manage shipments" on public.shipments
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage returns" on public.return_requests;
create policy "Admin manage returns" on public.return_requests
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admin manage site settings" on public.site_settings;
create policy "Admin manage site settings" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());
