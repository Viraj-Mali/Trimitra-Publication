import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { checkDistributedRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { evaluateCouponDiscount } from "@/lib/commerce/pricing";
import type { Coupon } from "@/types/database";

const bodySchema = z.object({
  code: z.string().trim().min(2).max(32),
  subtotal: z.coerce.number().min(0),
});

export async function POST(request: NextRequest) {
  const rl = await checkDistributedRateLimit(`coupon:${getClientIp(request)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many coupon attempts. Please wait a minute." },
      { status: 429 }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Database admin configuration missing." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid coupon request" }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { data: coupon, error } = await admin
    .from("coupons")
    .select("*")
    .eq("code", parsed.data.code.toUpperCase())
    .maybeSingle();

  if (error || !coupon) {
    return NextResponse.json({ error: "Invalid coupon code." }, { status: 404 });
  }

  const evaluation = evaluateCouponDiscount(
    coupon as Coupon,
    parsed.data.subtotal
  );

  if (!evaluation.valid) {
    return NextResponse.json(
      { error: evaluation.reason || "Coupon not applicable." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    valid: true,
    code: coupon.code,
    discount_amount: evaluation.discountAmount,
    description: coupon.description,
  });
}
