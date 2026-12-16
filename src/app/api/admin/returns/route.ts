import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { isRazorpayConfigured, isSupabaseAdminConfigured } from "@/lib/env";
import { createRazorpayRefund } from "@/lib/razorpay";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const returnActionSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["approved", "rejected", "refunded"]),
  admin_notes: z.string().trim().max(500).optional(),
});

export async function PATCH(request: NextRequest) {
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

  const body = await request.json();
  const parsed = returnActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid return action" }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { data: ret } = await admin
    .from("return_requests")
    .select("*")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (!ret) {
    return NextResponse.json({ error: "Return request not found" }, { status: 404 });
  }

  if (parsed.data.status === "refunded") {
    const { data: payment } = await admin
      .from("payments")
      .select("id, razorpay_payment_id, status")
      .eq("order_id", ret.order_id)
      .eq("status", "paid")
      .maybeSingle();

    if (payment?.razorpay_payment_id && isRazorpayConfigured()) {
      await createRazorpayRefund({
        paymentId: payment.razorpay_payment_id,
        amountInRupees: Number(ret.refund_amount || 0) || undefined,
      });
      await admin
        .from("payments")
        .update({ status: "refunded" })
        .eq("id", payment.id);
    }

    await admin
      .from("orders")
      .update({ status: "returned", payment_status: "refunded" })
      .eq("id", ret.order_id);

    await admin.rpc("restore_stock_for_order", { p_order_id: ret.order_id });
  }

  const { error } = await admin
    .from("return_requests")
    .update({
      status: parsed.data.status,
      admin_notes: parsed.data.admin_notes
        ? sanitizePlainText(parsed.data.admin_notes, 500)
        : null,
    })
    .eq("id", parsed.data.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
