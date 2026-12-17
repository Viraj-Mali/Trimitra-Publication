-- ============================================================================
-- Trimitra Publication - Migration 007: Shipping & RTO Warehouse Inspection
-- Addresses:
--   F-10: Separates courier RTO/return stages from physical receipt,
--         warehouse inspection, resale approval, and single stock restoration.
-- ============================================================================

create table if not exists public.rto_inspections (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  shipment_id uuid references public.shipments(id) on delete set null,
  stage text not null default 'return_initiated'
    check (
      stage in (
        'return_initiated',
        'return_in_transit',
        'returned_to_origin',
        'physically_received',
        'inspected',
        'approved_for_resale',
        'inventory_restored',
        'rejected_damaged'
      )
    ),
  courier_status text,
  refund_attention_required boolean not null default false,
  stock_restored boolean not null default false,
  inspector_notes text,
  inspected_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_rto_inspections_stage
  on public.rto_inspections(stage, created_at desc);

drop trigger if exists trg_rto_inspections_updated_at on public.rto_inspections;
create trigger trg_rto_inspections_updated_at
  before update on public.rto_inspections
  for each row execute function public.set_updated_at();

alter table public.rto_inspections enable row level security;

drop policy if exists "Admin manage rto inspections" on public.rto_inspections;
create policy "Admin manage rto inspections" on public.rto_inspections
  for all using (public.is_admin()) with check (public.is_admin());
