import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadLocalEnv } from "./env-loader";

const PRODUCTION_PROJECT_REF = "bcthoibrfalumodjqyck";

function main() {
  const stagingEnvPath = path.resolve(process.cwd(), ".env.staging");
  if (!fs.existsSync(stagingEnvPath)) {
    console.error(
      "BLOCKED: .env.staging not found. Copy .env.staging.example to .env.staging with separate staging credentials."
    );
    process.exit(1);
  }

  // Verify .env.staging is ignored by Git so secrets cannot be committed
  try {
    execSync("git check-ignore -q .env.staging", { stdio: "ignore" });
  } catch {
    console.error(
      "BLOCKED: .env.staging is not ignored by Git (.gitignore). Refusing to proceed."
    );
    process.exit(1);
  }

  loadLocalEnv({ staging: true });

  const expectedRef = process.env.STAGING_SUPABASE_PROJECT_REF?.trim() || "";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  const rzpKey =
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() ||
    process.env.RAZORPAY_KEY_ID?.trim() ||
    "";

  let parsedHost = "";
  try {
    parsedHost = new URL(supabaseUrl).hostname;
  } catch {
    console.error("BLOCKED: NEXT_PUBLIC_SUPABASE_URL is missing or invalid.");
    process.exit(1);
  }

  const urlRef = parsedHost.split(".")[0] || "";

  if (
    urlRef === PRODUCTION_PROJECT_REF ||
    expectedRef === PRODUCTION_PROJECT_REF ||
    supabaseUrl.includes(PRODUCTION_PROJECT_REF)
  ) {
    console.error(
      `BLOCKED: Staging guard detected production Supabase project (${PRODUCTION_PROJECT_REF}). Aborting!`
    );
    process.exit(1);
  }

  if (!expectedRef || expectedRef === "your-staging-project-ref" || urlRef !== expectedRef) {
    console.error(
      "BLOCKED: STAGING_SUPABASE_PROJECT_REF must be set to your real staging project ref and match NEXT_PUBLIC_SUPABASE_URL."
    );
    process.exit(1);
  }

  if (
    !anonKey ||
    anonKey.includes("your-staging") ||
    !serviceKey ||
    serviceKey.includes("your-staging")
  ) {
    console.error(
      "BLOCKED: Staging Supabase anon and service-role keys must be populated in .env.staging."
    );
    process.exit(1);
  }

  if (!rzpKey || !rzpKey.startsWith("rzp_test_")) {
    console.error(
      "BLOCKED: Staging requires Razorpay Test Mode credentials (rzp_test_...). Live keys (rzp_live_...) are forbidden."
    );
    process.exit(1);
  }

  console.log(
    `PASS: Staging identity guard verified (project_ref=${expectedRef}, razorpay_mode=test, gitignored=true).`
  );
}

main();
