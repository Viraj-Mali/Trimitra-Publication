import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { executeIdempotentRazorpayRefund } from "@/lib/commerce/refunds";
import { isRazorpayConfigured, isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import {
  checkDistributedRateLimit,
  checkRateLimit,
} from "@/lib/security/rate-limit";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/utils/logger";

const uuidSchema = z.string().uuid();
const cancelBodySchema = z
  .object({
    reason: z.string().trim().max(400).optional(),
  })
  .optional();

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

  const rlKey = `order-cancel:${session.userId}`;
  let rl;
  try {
    rl = await checkDistributedRateLimit(rlKey, 10, 60_000);
  } catch {
    rl = checkRateLimit(rlKey, 10, 60_000);
  }
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many cancellation attempts. Please wait and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Server configuration missing" }, { status: 503 });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
  }

  let reasonText = "Cancelled by customer prior to dispatch";
  const rawBody = await request.text();
  if (rawBody.trim()) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
    const parsedBody = cancelBodySchema.safeParse(parsedJson);
    if (!parsedBody.success) {
      return NextResponse.json({ error: "Invalid cancellation reason" }, { status: 400 });
    }
    if (parsedBody.data?.reason) {
      reasonText = `Cancelled by customer: ${sanitizePlainText(parsedBody.data.reason, 400)}`;
    }
  }

  const admin = createAdminSupabaseClient();
  const { data: order, error: fetchErr } = await admin
    .from("orders")
    .select("*, payments(*), shipments(*)")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.user_id !== session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (order.status === "cancelled") {
    return NextResponse.json(
      { error: "Order is already cancelled." },
      { status: 409 }
    );
  }

  // Only pre-processing / pre-dispatch orders are eligible for customer cancellation
  if (order.status !== "new_order") {
    return NextResponse.json(
      {
        error:
          "This order can no longer be cancelled online because processing or dispatch has already started.",
      },
      { status: 400 }
    );
  }

  const shipment = Array.isArray(order.shipments)
    ? order.shipments[0]
    : order.shipments;
  if (
    shipment &&
    (shipment.awb_number || shipment.shiprocket_shipment_id || shipment.shipped_at)
  ) {
    return NextResponse.json(
      {
        error:
          "This order already has a courier shipment assigned and cannot be cancelled online.",
      },
      { status: 400 }
    );
  }

  // Unpaid pending checkout -> release stock & coupon reservations atomically
  if (order.payment_status === "pending") {
    await admin.rpc("release_order_reservation", {
      p_order_id: order.id,
      p_mark_failed: true,
    });

    await admin.from("order_status_history").insert({
      order_id: order.id,
      status: "cancelled",
      note: reasonText,
      changed_by: session.userId,
    });

    return NextResponse.json({
      ok: true,
      status: "cancelled",
      payment_status: "failed",
      message: "Pending order and stock reservation cancelled.",
    });
  }

  if (order.payment_status !== "paid") {
    return NextResponse.json(
      { error: "Order cannot be cancelled in its current payment state." },
      { status: 409 }
    );
  }

  // Paid order: verify captured payment & execute refund BEFORE cancelling order/restoring stock
  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      { error: "Payment gateway is unavailable to process your refund right now." },
      { status: 503 }
    );
  }

  const payment = Array.isArray(order.payments)
    ? order.payments.find(
        (p: { status: string; razorpay_payment_id?: string | null }) =>
          p.status === "paid" && p.razorpay_payment_id
      )
    : null;

  if (!payment?.razorpay_payment_id) {
    return NextResponse.json(
      { error: "No captured Razorpay payment found for refund." },
      { status: 400 }
    );
  }

  const refundRes = await executeIdempotentRazorpayRefund({
    admin,
    orderId: order.id,
    payment: {
      id: payment.id,
      razorpay_payment_id: payment.razorpay_payment_id,
      amount: Number(payment.amount ?? order.total_amount),
      status: payment.status,
    },
    requestedAmountInRupees: Number(order.total_amount),
    idempotencyKey: `customer-cancel:${order.id}`,
    initiatedBy: session.userId,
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

  // Atomically guard status='new_order' to prevent concurrent double-cancel races
  const { data: updatedOrder, error: updateErr } = await admin
    .from("orders")
    .update({
      status: "cancelled",
      payment_status: refundRes.isFullyRefunded ? "refunded" : "paid",
    })
    .eq("id", order.id)
    .eq("status", "new_order")
    .select("id")
    .maybeSingle();

  if (updateErr || !updatedOrder) {
    logEvent("error", "order_cancel.db_update_failed_after_refund", {
      orderId: order.id,
      razorpayRefundId: refundRes.razorpayRefundId,
      error: updateErr?.message || "concurrent status change",
    });
    return NextResponse.json(
      {
        error: `Refund ${refundRes.razorpayRefundId} succeeded, but order cancellation update failed. Contact support with Refund ID ${refundRes.razorpayRefundId}.`,
        razorpay_refund_id: refundRes.razorpayRefundId,
      },
      { status: 409 }
    );
  }

  await admin.rpc("restore_stock_for_order", { p_order_id: order.id });

  await admin.from("order_status_history").insert({
    order_id: order.id,
    status: "cancelled",
    note: `${reasonText} (Refund ID: ${refundRes.razorpayRefundId})`,
    changed_by: session.userId,
  });

  return NextResponse.json({
    ok: true,
    status: "cancelled",
    payment_status: "refunded",
    razorpay_refund_id: refundRes.razorpayRefundId,
    message:
      "Order cancelled and full refund initiated to your original Razorpay payment method.",
  });
}
