export const publicEnv = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "Trimitra Publication",
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "919665269059",
  supportEmail:
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "trimitrapublication@gmail.com",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
};

export function getServerEnv() {
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
    razorpayKeyId:
      process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
      process.env.RAZORPAY_KEY_ID ||
      "",
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || "",
    razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
    shiprocketEmail: process.env.SHIPROCKET_API_EMAIL || "",
    shiprocketPassword: process.env.SHIPROCKET_API_PASSWORD || "",
    shiprocketPickupLocation:
      process.env.SHIPROCKET_PICKUP_LOCATION || "Primary",
    shiprocketPickupPincode: process.env.SHIPROCKET_PICKUP_PINCODE || "422611",
    shiprocketWebhookSecret: process.env.SHIPROCKET_WEBHOOK_SECRET || "",
    resendApiKey: process.env.RESEND_API_KEY || "",
    emailFrom:
      process.env.EMAIL_FROM ||
      "Trimitra Publication <trimitrapublication@gmail.com>",
    appSecret: process.env.APP_SECRET || "",
  };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function isRazorpayConfigured(): boolean {
  return Boolean(
    (process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID) &&
      process.env.RAZORPAY_KEY_SECRET
  );
}

export function getRazorpayMode(): "live" | "test" | "unconfigured" {
  if (!isRazorpayConfigured()) return "unconfigured";
  const keyId = (
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
    process.env.RAZORPAY_KEY_ID ||
    ""
  ).trim();
  if (keyId.startsWith("rzp_live_")) return "live";
  if (keyId.startsWith("rzp_test_")) return "test";
  return "unconfigured";
}

/**
 * Payment-mode safeguard:
 * - Commercial customer checkout is enabled ONLY when Razorpay Live keys (`rzp_live_`) are configured.
 * - In local/staging/Vitest (`VERCEL_ENV !== "production"`), Test Mode (`rzp_test_`) is allowed only in
 *   Vitest (`NODE_ENV === "test"`) or when `ALLOW_RAZORPAY_TEST_CHECKOUT === "true"` is explicitly set.
 * - On Vercel Production (`VERCEL_ENV === "production"`), Test Mode keys NEVER allow commercial checkout.
 */
export function isCommercialCheckoutEnabled(): boolean {
  const mode = getRazorpayMode();
  if (mode === "live") return true;
  if (mode !== "test") return false;
  if (process.env.VERCEL_ENV === "production") return false;
  if (process.env.NODE_ENV === "test") return true;
  return process.env.ALLOW_RAZORPAY_TEST_CHECKOUT === "true";
}

export function isShiprocketConfigured(): boolean {
  return Boolean(
    process.env.SHIPROCKET_API_EMAIL && process.env.SHIPROCKET_API_PASSWORD
  );
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}
