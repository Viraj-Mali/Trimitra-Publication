import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/security/csrf";
import { checkDistributedRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { reviewSchema } from "@/lib/validations/schemas";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Please log in to submit a review" }, { status: 401 });
  }

  const rl = await checkDistributedRateLimit(
    `review:${session.userId}:${getClientIp(request)}`,
    10,
    60_000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid review" },
      { status: 400 }
    );
  }

  const supabase = await createServerSupabaseClient();

  // Check if customer has a paid order containing this book
  const { data: paidOrderItems } = await supabase
    .from("order_items")
    .select("id, order:orders!inner(user_id, payment_status)")
    .eq("book_id", parsed.data.book_id)
    .eq("order.user_id", session.userId)
    .eq("order.payment_status", "paid")
    .limit(1);

  const isVerifiedPurchase = Boolean(paidOrderItems && paidOrderItems.length > 0);

  const { data, error } = await supabase
    .from("reviews")
    .upsert(
      {
        book_id: parsed.data.book_id,
        user_id: session.userId,
        rating: parsed.data.rating,
        title: parsed.data.title ? sanitizePlainText(parsed.data.title, 120) : null,
        comment: sanitizePlainText(parsed.data.comment, 1500),
        is_verified_purchase: isVerifiedPurchase,
        is_approved: true,
      },
      { onConflict: "book_id,user_id" }
    )
    .select("*, user:users(full_name)")
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to save review" }, { status: 500 });
  }

  return NextResponse.json({ review: data }, { status: 201 });
}
