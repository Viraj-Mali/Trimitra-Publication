import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const settingsSchema = z.object({
  brand_name: z.string().trim().min(2).max(120),
  tagline: z.string().trim().min(2).max(200),
  author_name: z.string().trim().min(2).max(120),
  author_qualifications: z.string().trim().max(160),
  author_bio: z.string().trim().max(3000),
  support_email: z.string().trim().email(),
  whatsapp_number: z.string().trim().min(10).max(20),
  support_phone: z.string().trim().min(6).max(30),
  address: z.string().trim().max(300),
  gst_rate_percent: z.coerce.number().min(0).max(28),
  flat_shipping_fee: z.coerce.number().min(0).max(1000),
  free_shipping_threshold: z.coerce.number().min(0).max(50000),
  low_stock_threshold: z.coerce.number().int().min(0).max(500),
});

export async function PUT(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAuthSession();
  if (!session?.isAdmin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid settings" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const cleaned = {
    brand_name: sanitizePlainText(d.brand_name, 120),
    tagline: sanitizePlainText(d.tagline, 200),
    author_name: sanitizePlainText(d.author_name, 120),
    author_qualifications: sanitizePlainText(d.author_qualifications, 160),
    author_bio: sanitizePlainText(d.author_bio, 3000),
    support_email: d.support_email.toLowerCase(),
    whatsapp_number: d.whatsapp_number.replace(/\D/g, ""),
    support_phone: sanitizePlainText(d.support_phone, 30),
    address: sanitizePlainText(d.address, 300),
    gst_rate_percent: d.gst_rate_percent,
    flat_shipping_fee: d.flat_shipping_fee,
    free_shipping_threshold: d.free_shipping_threshold,
    low_stock_threshold: d.low_stock_threshold,
  };

  const admin = createAdminSupabaseClient();
  const { error } = await admin.from("site_settings").upsert(
    {
      key: "storefront",
      value: cleaned,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" }
  );

  if (error) {
    return NextResponse.json({ error: "Failed to save storefront settings." }, { status: 500 });
  }
  return NextResponse.json({ settings: cleaned });
}
