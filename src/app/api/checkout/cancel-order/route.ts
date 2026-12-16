import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const cancelSchema = z.object({
  order_id: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Server configuration missing" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = cancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, user_id, payment_status")
    .eq("id", parsed.data.order_id)
    .maybeSingle();

  if (!order || order.user_id !== session.userId) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.payment_status !== "pending") {
    return NextResponse.json({ ok: true, already_finalized: true });
  }

  await admin.rpc("release_order_reservation", {
    p_order_id: order.id,
    p_mark_failed: true,
  });

  return NextResponse.json({ ok: true });
}
