import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSiteSettings } from "@/lib/data/storefront";
import { calculateShippingQuote } from "@/lib/shiprocket";
import { INDIAN_PIN_REGEX } from "@/lib/validations/schemas";

const rateSchema = z.object({
  pin_code: z.string().trim().regex(INDIAN_PIN_REGEX, "Invalid 6-digit PIN code"),
  total_weight_grams: z.coerce.number().int().min(10).max(50000),
  subtotal: z.coerce.number().min(0),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = rateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid shipping parameters" },
      { status: 400 }
    );
  }

  const settings = await getSiteSettings();
  const quote = await calculateShippingQuote({
    deliveryPincode: parsed.data.pin_code,
    totalWeightGrams: parsed.data.total_weight_grams,
    subtotal: parsed.data.subtotal,
    settings,
  });

  return NextResponse.json(quote);
}
