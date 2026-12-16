export const publicEnv = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "Trimitra Publication",
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "919999999999",
  supportEmail:
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@trimitrapublication.in",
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
    shiprocketPickupPincode: process.env.SHIPROCKET_PICKUP_PINCODE || "411001",
    shiprocketWebhookSecret: process.env.SHIPROCKET_WEBHOOK_SECRET || "",
    resendApiKey: process.env.RESEND_API_KEY || "",
    emailFrom:
      process.env.EMAIL_FROM ||
      "Trimitra Publication <orders@trimitrapublication.in>",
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

export function isShiprocketConfigured(): boolean {
  return Boolean(
    process.env.SHIPROCKET_API_EMAIL && process.env.SHIPROCKET_API_PASSWORD
  );
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}
