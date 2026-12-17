import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import {
  checkAndSendLowStockAlerts,
  sendOrderConfirmationEmail,
} from "@/lib/email";
import {
  isCommercialCheckoutEnabled,
  isSupabaseAdminConfigured,
  publicEnv,
} from "@/lib/env";
import { verifyRazorpaySignature } from "@/lib/razorpay";
import { verifySameOrigin } from "@/lib/security/csrf";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/utils/logger";
import { verifyPaymentSchema } from "@/lib/validations/schemas";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isCommercialCheckoutEnabled()) {
    return NextResponse.json(
      {
        error:
          "Online payment verification is disabled while the store is in Test Mode.",
        code: "LIVE_PAYMENTS_UNAVAILABLE",
      },
      { status: 503 }
    );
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

  const parsed = verifyPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment verification data" }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, user_id, order_number, total_amount, shipping_address_snapshot")
    .eq("id", parsed.data.order_id)
    .maybeSingle();

  if (!order || order.user_id !== session.userId) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  // Verify razorpay_order_id strictly belongs to this order in payments table
  const { data: paymentRow } = await admin
    .from("payments")
    .select("id, razorpay_order_id, amount, status")
    .eq("order_id", order.id)
    .eq("razorpay_order_id", parsed.data.razorpay_order_id)
    .maybeSingle();

  if (!paymentRow) {
    logEvent("warn", "payment.order_mismatch", {
      orderId: order.id,
      userId: session.userId,
    });
    return NextResponse.json(
      { error: "Payment order does not match this order." },
      { status: 400 }
    );
  }

  const validSig = verifyRazorpaySignature({
    razorpayOrderId: parsed.data.razorpay_order_id,
    razorpayPaymentId: parsed.data.razorpay_payment_id,
    razorpaySignature: parsed.data.razorpay_signature,
  });

  if (!validSig) {
    logEvent("warn", "payment.invalid_signature", {
      orderId: order.id,
      userId: session.userId,
    });
    return NextResponse.json(
      { error: "Payment signature verification failed." },
      { status: 400 }
    );
  }

  const { data: rpcResult, error: rpcErr } = await admin.rpc(
    "finalize_paid_order",
    {
      p_order_id: order.id,
      p_razorpay_order_id: parsed.data.razorpay_order_id,
      p_razorpay_payment_id: parsed.data.razorpay_payment_id,
      p_razorpay_signature: parsed.data.razorpay_signature,
      p_method: "online",
    }
  );

  if (rpcErr) {
    logEvent("error", "payment.finalize_rpc_error", {
      orderId: order.id,
      error: rpcErr.message,
    });
    return NextResponse.json(
      { error: "Stock reservation failed during payment confirmation. Please contact support." },
      { status: 409 }
    );
  }

  const resultObj = rpcResult as {
    ok?: boolean;
    conflict?: boolean;
    reason?: string;
    already_processed?: boolean;
  } | null;

  if (resultObj?.conflict || resultObj?.ok === false) {
    logEvent("error", "payment.delayed_capture_conflict", {
      orderId: order.id,
      reason: resultObj?.reason || "stock_unavailable",
    });
    return NextResponse.json(
      {
        error:
          "Payment was captured after your reservation expired and stock is no longer available. Your payment has been recorded for refund reconciliation.",
        conflict: true,
      },
      { status: 409 }
    );
  }

  const addr = order.shipping_address_snapshot as {
    email?: string;
    full_name?: string;
  };
  if (!resultObj?.already_processed && addr?.email) {
    await sendOrderConfirmationEmail({
      to: addr.email,
      customerName: addr.full_name || "Customer",
      orderNumber: order.order_number,
      totalAmount: Number(order.total_amount),
      appUrl: publicEnv.appUrl,
      orderId: order.id,
    });
  }

  if (!resultObj?.already_processed) {
    await checkAndSendLowStockAlerts(order.id);
  }

  return NextResponse.json({
    ok: true,
    order_id: order.id,
    order_number: order.order_number,
    result: rpcResult,
  });
}
