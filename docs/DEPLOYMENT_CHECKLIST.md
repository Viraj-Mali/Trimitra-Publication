# Trimitra Publication — Production Deployment & Launch Checklist

> **Launch Safety Rule**: Keep Razorpay in **Test Mode (`rzp_test_...`)** until all verification scripts (`verify:db`, `verify:auth`, `verify:razorpay`, `verify:shiprocket`, `verify:journey`) pass and the owner explicitly approves live customer launch.

---

## 1. Supabase Setup & Backups

1. Create or open your production Supabase project.
2. Execute SQL migrations **in exact order** in the Supabase SQL Editor:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_storage_and_rpcs.sql`
   - `supabase/migrations/003_production_hardening.sql`
   - `supabase/migrations/004_email_notifications.sql`
   - `supabase/migrations/005_security_and_performance_hardening.sql`
   - `supabase/seed.sql`
3. Verify Storage buckets `book-covers` (public, 5 MB limit) and `sample-pdfs` (public, 15 MB limit) exist under **Storage → Buckets**.
4. **Auth Redirect URLs** (**Authentication → URL Configuration**):
   - Site URL: `https://your-production-domain.com`
   - Redirect URLs:
     - `http://localhost:3000/api/auth/callback`
     - `https://*.vercel.app/api/auth/callback` (preview deployments)
     - `https://your-production-domain.com/api/auth/callback`
5. **Backups**: Enable Supabase Daily Backups / Point-in-Time Recovery (PITR) under **Database → Backups**.
6. **Bootstrap Admin**: Register your admin user on `/register` (or create in Auth), then promote in SQL Editor:
   ```sql
   insert into public.admins (id, full_name, email, role, is_active)
   select id, 'Trimitra Admin', email, 'super_admin', true
   from auth.users
   where email = 'admin@trimitrapublication.in'
   on conflict (id) do update set is_active = true;
   ```

---

## 2. Vercel Environment Variables & Domain

Add every variable from `.env.example` in **Vercel Project → Settings → Environment Variables**:

- **Public**: `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` (start with `rzp_test_...`)
- **Server-Only Secrets** (never prefix with `NEXT_PUBLIC_`):
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
  - `SHIPROCKET_API_EMAIL`, `SHIPROCKET_API_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_PICKUP_PINCODE`, `SHIPROCKET_WEBHOOK_SECRET`
  - `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_ALERT_EMAIL`
  - `CRON_SECRET`, `APP_SECRET`
- **Custom Domain & HTTPS**: Attach domain under **Vercel → Domains** (automatic TLS/HTTPS + HSTS enabled in `next.config.ts`).
- **Vercel Cron**: `vercel.json` schedules `/api/cron/release-reservations` daily (`0 0 * * *`, Hobby-tier compatible) using `CRON_SECRET`; expired stock reservations are also released automatically during every new checkout in `create-order` / `reserve_stock_for_order`.

---

## 3. Webhook Endpoints

- **Razorpay Dashboard → Webhooks**:
  - URL: `https://your-production-domain.com/api/payments/webhook`
  - Events: `payment.captured`, `payment.failed`
  - Secret: matches `RAZORPAY_WEBHOOK_SECRET`
- **Shiprocket Dashboard → Settings → Webhooks**:
  - URL: `https://your-production-domain.com/api/webhooks/shiprocket`
  - Header `x-api-key`: matches `SHIPROCKET_WEBHOOK_SECRET`

---

## 4. Pre-Launch Verification Commands

Run locally against staging/test `.env.local`:

```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run verify:db
npm run verify:auth
npm run verify:razorpay
npm run verify:shiprocket
npm run verify:journey
```

---

## 5. Monitoring, Health Check & Rollback

- **Health Check**: Poll `GET https://your-production-domain.com/api/health` (must return `200`, `"status": "ok"`, `"database": "connected"`).
- **Logging**: Structured JSON logs (`logEvent`) write to Vercel Runtime Logs with secrets/passwords/tokens redacted.
- **Rollback**:
  1. Application rollback: Promote the previous known-good deployment in **Vercel → Deployments → Instant Rollback**.
  2. Database rollback: Restore via Supabase PITR / daily snapshot before running any destructive schema changes.
