import { NextRequest, NextResponse } from "next/server";
import {
  checkAndSendLowStockAlerts,
  sendOrderConfirmationEmail,
} from "@/lib/email";
import {
  isCommercialCheckoutEnabled,
  isSupabaseAdminConfigured,
  publicEnv,
} from "@/lib/env";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/utils/logger";

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  let payload: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          method?: string;
          amount?: number;
          currency?: string;
        };
      };
    };
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const eventName = payload.event || "";
  if (eventName !== "payment.captured" && eventName !== "payment.failed") {
    return NextResponse.json({ ok: true, ignored: eventName });
  }

  const paymentEntity = payload.payload?.payment?.entity;
  const rzpOrderId = paymentEntity?.order_id;
  const rzpPaymentId = paymentEntity?.id;

  if (!rzpOrderId || !rzpPaymentId) {
    return NextResponse.json({ error: "Missing payment entity IDs" }, { status: 400 });
  }

  if (!isCommercialCheckoutEnabled()) {
    logEvent("warn", "razorpay.test_mode_webhook_blocked", {
      rzpOrderId,
      rzpPaymentId,
    });
    return NextResponse.json({ ok: true, ignored: "test_mode_safeguard" });
  }

  const admin = createAdminSupabaseClient();

  // Webhook idempotency check
  const eventKey = `${eventName}:${rzpPaymentId}`;
  const { error: dupErr } = await admin.from("webhook_events").insert({
    provider: "razorpay",
    event_key: eventKey,
  });
  if (dupErr && dupErr.code === "23505") {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const { data: paymentRow } = await admin
    .from("payments")
    .select("order_id, amount, currency")
    .eq("razorpay_order_id", rzpOrderId)
    .maybeSingle();

  if (!paymentRow) {
    logEvent("warn", "razorpay.webhook_unknown_order", { rzpOrderId });
    return NextResponse.json({ ok: true });
  }

  if (eventName === "payment.failed") {
    await admin.rpc("release_order_reservation", {
      p_order_id: paymentRow.order_id,
      p_mark_failed: true,
    });
    return NextResponse.json({ ok: true, handled: "payment.failed" });
  }

  // Verify captured amount and currency match DB expectations
  const expectedPaise = Math.round(Number(paymentRow.amount) * 100);
  if (
    typeof paymentEntity?.amount === "number" &&
    paymentEntity.amount !== expectedPaise
  ) {
    logEvent("error", "razorpay.webhook_amount_mismatch", {
      orderId: paymentRow.order_id,
      expectedPaise,
      receivedPaise: paymentEntity.amount,
    });
    return NextResponse.json({ error: "Payment amount mismatch" }, { status: 400 });
  }

  if (
    paymentEntity?.currency &&
    paymentEntity.currency.toUpperCase() !== (paymentRow.currency || "INR")
  ) {
    return NextResponse.json({ error: "Payment currency mismatch" }, { status: 400 });
  }

  const { data: rpcResult, error: rpcErr } = await admin.rpc(
    "finalize_paid_order",
    {
      p_order_id: paymentRow.order_id,
      p_razorpay_order_id: rzpOrderId,
      p_razorpay_payment_id: rzpPaymentId,
      p_razorpay_signature: signature || "webhook_verified",
      p_method: paymentEntity?.method || "online",
      p_raw_payload: payload as unknown as Record<string, unknown>,
    }
  );

  if (rpcErr) {
    logEvent("error", "razorpay.webhook_finalize_error", {
      orderId: paymentRow.order_id,
      error: rpcErr.message,
    });
    // Allow Razorpay webhook retries to re-attempt after transient DB errors
    await admin
      .from("webhook_events")
      .delete()
      .eq("provider", "razorpay")
      .eq("event_key", eventKey);
    return NextResponse.json({ error: "Failed to finalize order" }, { status: 500 });
  }

  const resultObj = rpcResult as {
    ok?: boolean;
    conflict?: boolean;
    reason?: string;
    already_processed?: boolean;
  } | null;

  if (resultObj?.conflict || resultObj?.ok === false) {
    logEvent("error", "razorpay.delayed_capture_conflict", {
      orderId: paymentRow.order_id,
      rzpPaymentId,
      reason: resultObj?.reason || "insufficient_stock_after_expiry",
    });
    return NextResponse.json({
      ok: true,
      conflict: true,
      reconciliation_recorded: true,
    });
  }

  if (!resultObj?.already_processed) {
    const { data: order } = await admin
      .from("orders")
      .select("id, order_number, total_amount, shipping_address_snapshot")
      .eq("id", paymentRow.order_id)
      .maybeSingle();

    const addr = order?.shipping_address_snapshot as
      | { email?: string; full_name?: string }
      | undefined;
    if (order && addr?.email) {
      await sendOrderConfirmationEmail({
        to: addr.email,
        customerName: addr.full_name || "Customer",
        orderNumber: order.order_number,
        totalAmount: Number(order.total_amount),
        appUrl: publicEnv.appUrl,
        orderId: order.id,
      });
    }
    await checkAndSendLowStockAlerts(paymentRow.order_id);
  }

  return NextResponse.json({ ok: true });
}
