# Staging Environment Setup & Running Guide

## 1. Next.js Environment Loading Behavior (Important)
Next.js (`next dev`, `next build`, `next start`) **does not automatically load `.env.staging`**. By default it reads `.env`, `.env.local`, and `.env.<NODE_ENV>` (which in this workspace hold production Supabase credentials in `.env`).

Because `.env` exists in the repository root, running `npm run dev` or `npm start` without explicitly injecting `.env.staging` would connect to `.env`.

## 2. Creating `.env.staging`
1. Create a separate **staging** Supabase project (never reuse production `bcthoibrfalumodjqyck`).
2. Copy `.env.staging.example` to `.env.staging` (`.env.staging` is gitignored).
3. Fill in:
   - `STAGING_SUPABASE_PROJECT_REF` & staging `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY`
   - Razorpay **Test Mode** keys (`rzp_test_...`) only
   - `CRON_SECRET` (random 16+ char secret)
   - Leave `SHIPROCKET_*` and `RESEND_API_KEY` blank if not yet configured.

## 3. Mandatory Staging Identity Check (Before Migrations or Tests)
Always run the staging guard before applying migrations (`006`–`008`) or running staging scripts:

```powershell
npm.cmd run verify:staging-env
```

This verifies:
- `.env.staging` is gitignored.
- `NEXT_PUBLIC_SUPABASE_URL` and `STAGING_SUPABASE_PROJECT_REF` match and do **not** target the production project (`bcthoibrfalumodjqyck`).
- Razorpay key starts with `rzp_test_` (rejects `rzp_live_`).

## 4. Running Scripts & Next.js Against Staging (Without Modifying `.env`)
- **Verification scripts:**
  ```powershell
  $env:STAGING_ENV="1"; npm.cmd run verify:db
  ```
- **Next.js local staging server (Node 24 `--env-file`):**
  ```powershell
  node --env-file=.env.staging ./node_modules/next/dist/bin/next dev -p 3001
  ```
  *(Note: In PowerShell, process-level variables loaded by `--env-file` take precedence over `.env` for Next.js runtime/build).*
