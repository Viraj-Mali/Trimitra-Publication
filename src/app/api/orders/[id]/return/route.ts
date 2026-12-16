import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { returnRequestSchema } from "@/lib/validations/schemas";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = returnRequestSchema.safeParse({
    ...(typeof body === "object" && body !== null ? body : {}),
    order_id: id,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid return request" },
      { status: 400 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data: order } = await supabase
    .from("orders")
    .select("id, user_id, status, total_amount")
    .eq("id", id)
    .eq("user_id", session.userId)
    .maybeSingle();

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.status !== "delivered") {
    return NextResponse.json(
      { error: "Returns can only be requested for delivered orders." },
      { status: 400 }
    );
  }

  const { data: existing } = await supabase
    .from("return_requests")
    .select("id")
    .eq("order_id", id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { error: "A return request has already been submitted for this order." },
      { status: 409 }
    );
  }

  const { data, error } = await supabase
    .from("return_requests")
    .insert({
      order_id: id,
      user_id: session.userId,
      reason: sanitizePlainText(parsed.data.reason, 1000),
      status: "requested",
      refund_amount: Number(order.total_amount),
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: "Failed to submit return request" }, { status: 500 });
  }

  return NextResponse.json({ returnRequest: data }, { status: 201 });
}
