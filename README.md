# Trimitra Publication — BAMS & Medical Book E-Commerce Platform

Production-ready, mobile-first online bookstore and publishing platform built with **Next.js 16 (App Router, TypeScript)**, **Tailwind CSS v4**, **Supabase (PostgreSQL, Auth, Storage, RLS)**, **Razorpay**, and **Shiprocket**.

---

## 1. System Architecture

- **Frontend & Storefront**: Next.js App Router with React Server Components, Partial Prerendering (`cacheComponents`), and accessible Tailwind CSS UI (`Navy #0F2342`, `White`, `Soft Beige #F6F1E7`, `Devanagari` + Latin typography).
- **Backend APIs**: Next.js Route Handlers (`/api/*`) enforcing Zod validation, sliding-window rate limiting, same-origin CSRF checks, and server-side secrets.
- **Database & Security**: Supabase PostgreSQL with Row-Level Security (RLS) on all 20 tables, `is_admin()` security-definer RBAC checks against `public.admins`, and atomic PostgreSQL RPCs (`finalize_paid_order`, `restore_stock_for_order`) to prevent stock overselling.
- **Storage**: Supabase Storage buckets (`book-covers` max 5 MB JPG/PNG/WebP; `sample-pdfs` max 15 MB PDF) protected by admin-only upload policies and server-side magic-byte validation.
- **Payments**: Razorpay Checkout (UPI, Google Pay, PhonePe, Debit/Credit Cards, Net Banking) with timing-safe HMAC-SHA256 verification (`/api/payments/verify`) and idempotent webhook reconciliation (`/api/payments/webhook`).
- **Delivery**: Shiprocket PIN-code serviceability & rate quote (`/api/shipping/rates`), automated courier booking & label generation (`/api/admin/shipments`), and delivery webhook (`/api/webhooks/shiprocket`), with configurable fallback shipping when Shiprocket keys are unset.
- **Invoices & Emails**: On-demand server-side PDF invoice generation (`pdf-lib` at `/api/orders/[id]/invoice`) and transactional order/shipping emails via Resend.

---

## 2. Folder Structure

```text
├── supabase/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql      # Tables, indexes, enums, triggers, RLS
│   │   └── 002_storage_and_rpcs.sql    # Storage buckets & atomic stock RPCs
│   └── seed.sql                        # 10 BAMS categories & default settings
├── src/
│   ├── app/
│   │   ├── (storefront)/               # Customer website pages
│   │   ├── admin/                      # Protected Admin Dashboard pages
│   │   └── api/                        # Backend Route Handlers & webhooks
│   ├── components/                     # Storefront, Account, Auth, Checkout, Admin UI
│   ├── hooks/useCart.tsx               # Persistent shopping cart context
│   ├── lib/
│   │   ├── auth/session.ts             # Session & admins-table RBAC guards
│   │   ├── commerce/pricing.ts         # Coupon & order total engine
│   │   ├── data/storefront.ts          # Catalog & settings queries
│   │   ├── security/                   # Rate limiter, CSRF, sanitization
│   │   ├── supabase/                   # Client, SSR server, and service-role clients
│   │   ├── validations/schemas.ts      # Shared Zod schemas
│   │   ├── email.ts                    # Resend transactional emails
│   │   ├── invoice.ts                  # A4 PDF invoice generator
│   │   ├── razorpay.ts                 # Razorpay Orders, HMAC, Refunds
│   │   └── shiprocket.ts               # Shiprocket auth, rates, booking
│   ├── proxy.ts                        # Next.js 16 session refresh & route protection
│   └── types/database.ts               # TypeScript domain models
└── tests/                              # Vitest unit, security & integration tests
```

---

## 3. Local Installation & Setup

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env.local` and populate your credentials:
```bash
cp .env.example .env.local
```

Required variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only, never expose publicly)
- `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `SHIPROCKET_API_EMAIL`, `SHIPROCKET_API_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_PICKUP_PINCODE`, `SHIPROCKET_WEBHOOK_SECRET`
- `RESEND_API_KEY`, `EMAIL_FROM`

### Step 3: Initialize Supabase Database
In your Supabase SQL Editor (or Supabase CLI), execute in order:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_storage_and_rpcs.sql`
3. `supabase/migrations/003_production_hardening.sql`
4. `supabase/migrations/004_email_notifications.sql`
5. `supabase/seed.sql`

### Step 4: Create Your Admin Account
1. Register a user account on `/register` (or create a user in Supabase Auth).
2. Promote that user to Admin in Supabase SQL Editor:
```sql
insert into public.admins (id, full_name, email, role, is_active)
select id, 'Trimitra Admin', email, 'super_admin', true
from auth.users
where email = 'your-admin-email@example.com';
```

### Step 5: Run Development Server
```bash
npm run dev
```

---

## 4. API Endpoints Overview

- `GET /api/health` — Service & database connectivity health check
- `GET /api/auth/callback` — Supabase PKCE auth callback
- `GET, PATCH /api/account/profile` — Customer profile
- `GET, POST, DELETE /api/account/addresses` — Customer saved addresses
- `GET, POST, DELETE /api/account/wishlist` — Customer wishlist
- `POST /api/reviews` — Submit verified/unverified book review
- `POST /api/coupons/validate` — Validate coupon discount server-side
- `POST /api/shipping/rates` — Shiprocket / fallback shipping quote by PIN code & weight
- `POST /api/checkout/create-order` — Server-verified order creation + Razorpay order
- `POST /api/payments/verify` — Razorpay HMAC-SHA256 verification + atomic stock deduction
- `POST /api/payments/webhook` — Razorpay `payment.captured` webhook
- `GET /api/orders/[id]/invoice` — Download A4 PDF invoice (owner or admin only)
- `POST /api/orders/[id]/return` — Submit return request for delivered orders
- `GET /api/orders/track` — Public order tracking with order number + email/phone verification
- `POST /api/contact` — Rate-limited & honeypot-protected contact inquiry
- `POST /api/admin/upload` — Admin file upload (magic-byte verified)
- `POST /api/admin/books`, `PATCH, DELETE /api/admin/books/[id]` — Book CRUD
- `POST, DELETE /api/admin/combos` — Combo Offers management
- `PATCH /api/admin/orders/[id]` — Accept/Reject/Update order status & optional Razorpay refund
- `POST /api/admin/shipments` — Book Shiprocket courier or manual AWB dispatch
- `POST /api/webhooks/shiprocket` — Shiprocket delivery status sync
- `POST, PATCH, DELETE /api/admin/coupons` — Coupon management
- `PATCH /api/admin/returns` — Return & refund processing
- `PUT /api/admin/settings` — Brand, author, GST %, shipping & WhatsApp settings

---

## 5. Testing

```bash
npm run typecheck
npm test
npm run test:e2e
npm run lint
npm run build
```

---

## 6. Deployment & Rollback (Vercel + Supabase)

1. Push the repository to GitHub/GitLab (ensure `.env.local` is gitignored).
2. Import the project in **Vercel** and configure all environment variables from `.env.example` under **Project Settings → Environment Variables**.
3. Set `NEXT_PUBLIC_APP_URL` to your production `https://` domain.
4. Configure Razorpay Webhook URL to `https://your-domain.com/api/payments/webhook` (`payment.captured`) and Shiprocket Webhook URL to `https://your-domain.com/api/webhooks/shiprocket`.
5. **Health Verification**: Check `GET https://your-domain.com/api/health` returns `"status": "ok"` and `"database": "connected"`.
6. **Backups & Rollback**: Enable Supabase Point-in-Time Recovery / daily backups; on Vercel, roll back to any previous immutable deployment with one click in **Deployments**.

---

## 7. Known Limitations

- Rate limiting uses a distributed solution: Upstash Redis REST when `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` are set, or the shared Supabase PostgreSQL `check_rate_limit` RPC (with in-memory fallback when unconfigured).
- Razorpay and Shiprocket live transactions require valid merchant/API keys in `.env.local` (until Shiprocket keys are added, checkout automatically uses configurable fallback shipping rates from Admin Settings).
