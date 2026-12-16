import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { sendShippingUpdateEmail } from "@/lib/email";
import { isRazorpayConfigured, isSupabaseAdminConfigured } from "@/lib/env";
import { createRazorpayRefund } from "@/lib/razorpay";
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

  // Optional Razorpay refund when cancelling/returning a paid order
  let nextPaymentStatus = order.payment_status;
  if (
    parsed.data.issue_refund &&
    order.payment_status === "paid" &&
    isRazorpayConfigured()
  ) {
    const payment = Array.isArray(order.payments)
      ? order.payments.find((p: { status: string }) => p.status === "paid")
      : null;

    if (payment?.razorpay_payment_id) {
      await createRazorpayRefund({
        paymentId: payment.razorpay_payment_id,
        amountInRupees: Number(order.total_amount),
      });
      await admin
        .from("payments")
        .update({ status: "refunded" })
        .eq("id", payment.id);
      nextPaymentStatus = "refunded";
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
