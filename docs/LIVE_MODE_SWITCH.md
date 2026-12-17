# Switching Trimitra Publication to Razorpay Live Mode

Currently, the application runs with a **Payment-Mode Safeguard** (`isCommercialCheckoutEnabled()` in `src/lib/env.ts`) that disables commercial customer checkout on `/checkout`, `/api/checkout/create-order`, `/api/payments/verify`, and `/api/payments/webhook` whenever `RAZORPAY_KEY_ID` / `NEXT_PUBLIC_RAZORPAY_KEY_ID` uses `rzp_test_...` in production (`NODE_ENV === "production"` / `VERCEL_ENV === "production"`).

## Prerequisites Before Enabling Live Payments
1. **Production Database Backup:** Confirm a fresh Supabase backup/snapshot of `bcthoibrfalumodjqyck`.
2. **Apply Migrations `006`–`009`:** Run in exact order in Supabase Dashboard SQL Editor for `bcthoibrfalumodjqyck`:
   - `supabase/migrations/006_payment_and_transaction_hardening.sql`
   - `supabase/migrations/007_shipping_and_rto_review.sql`
   - `supabase/migrations/008_atomic_book_creation.sql`
   - `supabase/migrations/009_fix_atomic_book_code_default.sql`
3. **Complete Razorpay KYC & Live Keys:** Obtain `rzp_live_...` Key ID, Live Key Secret, and Live Webhook Secret from the Razorpay Dashboard (Live Mode).

## Steps to Switch to Live Mode
1. **Configure Razorpay Live Webhook:**
   - URL: `https://<your-production-domain>/api/payments/webhook`
   - Active events: `payment.captured`, `payment.failed`
   - Secret: match `RAZORPAY_WEBHOOK_SECRET` in Vercel Production env.
2. **Update Vercel Production Environment Variables:**
   - `RAZORPAY_KEY_ID` → `rzp_live_...`
   - `NEXT_PUBLIC_RAZORPAY_KEY_ID` → `rzp_live_...`
   - `RAZORPAY_KEY_SECRET` → `<live_secret>`
   - `RAZORPAY_WEBHOOK_SECRET` → `<live_webhook_secret>`
   - Ensure `ALLOW_RAZORPAY_TEST_CHECKOUT` is **not** set in Vercel Production.
3. **Redeploy & Verify:**
   - Trigger a production redeploy on Vercel so `NEXT_PUBLIC_RAZORPAY_KEY_ID` (`rzp_live_...`) is bundled into the client.
   - Verify `GET https://<your-production-domain>/api/health` returns `"razorpayMode": "live"` and `"commercialCheckoutEnabled": true`.
   - Execute one small controlled live order + refund verification to confirm end-to-end Live Mode settlement.
