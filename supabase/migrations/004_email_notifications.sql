-- ============================================================================
-- Trimitra Publication - Migration 004: Email Notification Logs & Deduplication
-- ============================================================================

create table if not exists public.email_logs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  recipient text not null,
  template text not null,
  subject text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  attempts int not null default 0,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.email_logs enable row level security;

drop policy if exists "Admin read email logs" on public.email_logs;
create policy "Admin read email logs" on public.email_logs
  for select using (public.is_admin());

create index if not exists idx_email_logs_created
  on public.email_logs(created_at desc);
