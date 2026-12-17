import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { executeIdempotentRazorpayRefund } from "@/lib/commerce/refunds";
import { isRazorpayConfigured, isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const returnActionSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["approved", "rejected", "refunded"]),
  refund_amount: z.coerce.number().positive().optional(),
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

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

  if (ret.status === "refunded") {
    return NextResponse.json(
      { error: "This return request has already been refunded." },
      { status: 409 }
    );
  }

  let refundMeta: { razorpayRefundId: string; isFullyRefunded: boolean } | null = null;

  if (parsed.data.status === "refunded") {
    const { data: order } = await admin
      .from("orders")
      .select("id, total_amount, payment_status")
      .eq("id", ret.order_id)
      .maybeSingle();

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    if (order.payment_status === "refunded") {
      return NextResponse.json(
        { error: "Order has already been fully refunded." },
        { status: 409 }
      );
    }
    if (order.payment_status !== "paid") {
      return NextResponse.json(
        { error: "Cannot issue a refund for an unpaid order." },
        { status: 400 }
      );
    }

    const { data: payment } = await admin
      .from("payments")
      .select("id, razorpay_payment_id, amount, status")
      .eq("order_id", ret.order_id)
      .eq("status", "paid")
      .maybeSingle();

    if (!payment?.razorpay_payment_id) {
      return NextResponse.json(
        { error: "No captured Razorpay payment found for this order." },
        { status: 400 }
      );
    }

    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        { error: "Razorpay gateway is not configured to process refunds." },
        { status: 503 }
      );
    }

    const refundAmount =
      parsed.data.refund_amount ??
      (Number(ret.refund_amount || 0) || Number(order.total_amount));

    const refundRes = await executeIdempotentRazorpayRefund({
      admin,
      orderId: ret.order_id,
      payment: {
        id: payment.id,
        razorpay_payment_id: payment.razorpay_payment_id,
        amount: Number(payment.amount),
        status: payment.status,
      },
      requestedAmountInRupees: refundAmount,
      idempotencyKey: `return:${ret.id}`,
      initiatedBy: session.userId,
      returnRequestId: ret.id,
    });

    if (!refundRes.ok) {
      return NextResponse.json(
        {
          error: refundRes.error,
          razorpay_refund_id: refundRes.razorpayRefundId,
        },
        { status: refundRes.httpStatus }
      );
    }

    refundMeta = {
      razorpayRefundId: refundRes.razorpayRefundId,
      isFullyRefunded: refundRes.isFullyRefunded,
    };

    await admin
      .from("orders")
      .update({
        status: "returned",
        payment_status: refundRes.isFullyRefunded ? "refunded" : "paid",
      })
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

  return NextResponse.json({ ok: true, refund: refundMeta });
}
