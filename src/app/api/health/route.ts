import { NextResponse } from "next/server";
import {
  getRazorpayMode,
  isCommercialCheckoutEnabled,
  isEmailConfigured,
  isRazorpayConfigured,
  isShiprocketConfigured,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET() {
  let databaseStatus: "connected" | "not_configured" | "error" =
    "not_configured";

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const { error } = await supabase
        .from("categories")
        .select("id")
        .limit(1);
      databaseStatus = error ? "error" : "connected";
    } catch {
      databaseStatus = "error";
    }
  }

  return NextResponse.json(
    {
      status: databaseStatus === "error" ? "degraded" : "ok",
      timestamp: new Date().toISOString(),
      services: {
        supabase: isSupabaseConfigured(),
        supabaseAdmin: isSupabaseAdminConfigured(),
        database: databaseStatus,
        razorpay: isRazorpayConfigured(),
        razorpayMode: getRazorpayMode(),
        commercialCheckoutEnabled: isCommercialCheckoutEnabled(),
        shiprocket: isShiprocketConfigured(),
        email: isEmailConfigured(),
      },
    },
    { status: databaseStatus === "error" ? 503 : 200 }
  );
}
