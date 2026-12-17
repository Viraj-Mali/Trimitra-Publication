import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { sendShippingUpdateEmail } from "@/lib/email";
import { executeIdempotentRazorpayRefund } from "@/lib/commerce/refunds";
import { isRazorpayConfigured, isSupabaseAdminConfigured } from "@/lib/env";
import { cancelShiprocketOrder } from "@/lib/shiprocket";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ORDER_STATUS_LABELS } from "@/components/ui/StatusBadge";
import type { OrderStatus } from "@/types/database";

const uuidSchema = z.string().uuid();

const updateOrderSchema = z.object({
  status: z.enum([
    "new_order",
    "confirmed",
    "processing",
    "shipped",
    "in_transit",
    "delivered",
    "cancelled",
    "returned",
  ]),
  note: z.string().trim().max(400).optional(),
  issue_refund: z.boolean().optional().default(false),
  refund_amount: z.coerce.number().positive().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = updateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid order status payload" }, { status: 400 });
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

  const nextStatus: OrderStatus = parsed.data.status;

  const shipment = Array.isArray(order.shipments)
    ? order.shipments[0]
    : order.shipments;

  // Execute Razorpay refund BEFORE cancelling/restoring stock so failed refunds leave order state intact
  let nextPaymentStatus = order.payment_status;
  if (parsed.data.issue_refund) {
    if (order.payment_status === "refunded") {
      return NextResponse.json(
        { error: "Order has already been refunded." },
        { status: 409 }
      );
    }
    if (order.payment_status !== "paid") {
      return NextResponse.json(
        { error: "Cannot issue a refund for an unpaid order." },
        { status: 400 }
      );
    }
    if (!isRazorpayConfigured()) {
      return NextResponse.json(
        { error: "Razorpay gateway is not configured to process refunds." },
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
        { error: "No captured Razorpay payment found for this order." },
        { status: 400 }
      );
    }

    const refundAmount =
      parsed.data.refund_amount ?? Number(order.total_amount);
    const idempotencyKey = `order:${id}:${Math.round(refundAmount * 100)}`;

    const refundRes = await executeIdempotentRazorpayRefund({
      admin,
      orderId: id,
      payment: {
        id: payment.id,
        razorpay_payment_id: payment.razorpay_payment_id,
        amount: Number(payment.amount ?? order.total_amount),
        status: payment.status,
      },
      requestedAmountInRupees: refundAmount,
      idempotencyKey,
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

    nextPaymentStatus = refundRes.isFullyRefunded ? "refunded" : "paid";
  }

  // Release any stock reservation or restore deducted stock on cancel/return
  if (nextStatus === "cancelled" || nextStatus === "returned") {
    if (order.stock_reserved) {
      await admin.rpc("release_order_reservation", {
        p_order_id: id,
        p_mark_failed: false,
      });
    }
    if (order.stock_deducted) {
      await admin.rpc("restore_stock_for_order", { p_order_id: id });
    }
    if (nextStatus === "cancelled" && shipment?.shiprocket_order_id) {
      await cancelShiprocketOrder(shipment.shiprocket_order_id);
    }
  }

  const { data: updated, error: updateErr } = await admin
    .from("orders")
    .update({
      status: nextStatus,
      payment_status: nextPaymentStatus,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  await admin.from("order_status_history").insert({
    order_id: id,
    status: nextStatus,
    note: parsed.data.note
      ? sanitizePlainText(parsed.data.note, 400)
      : `Status updated to ${ORDER_STATUS_LABELS[nextStatus]}`,
    changed_by: session.userId,
  });

  const addr = order.shipping_address_snapshot as {
    email?: string;
    full_name?: string;
  };

  if (addr?.email) {
    await sendShippingUpdateEmail({
      to: addr.email,
      customerName: addr.full_name || "Customer",
      orderNumber: order.order_number,
      statusLabel: ORDER_STATUS_LABELS[nextStatus],
      orderId: id,
      statusCode: nextStatus,
      awbNumber: shipment?.awb_number,
      trackingUrl: shipment?.tracking_url,
    });
  }

  return NextResponse.json({ order: updated });
}
