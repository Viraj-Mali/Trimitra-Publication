import type { SupabaseClient } from "@supabase/supabase-js";
import { createRazorpayRefund, RazorpayGatewayError } from "@/lib/razorpay";
import { logEvent } from "@/lib/utils/logger";

export interface RefundExecutionInput {
  admin: SupabaseClient;
  orderId: string;
  payment: {
    id: string;
    razorpay_payment_id: string | null;
    amount: number;
    status: string;
  };
  requestedAmountInRupees: number;
  idempotencyKey: string;
  initiatedBy: string;
  returnRequestId?: string | null;
}

export type RefundExecutionResult =
  | {
      ok: true;
      refundId: string;
      razorpayRefundId: string;
      refundedAmount: number;
      isFullyRefunded: boolean;
    }
  | {
      ok: false;
      httpStatus: number;
      error: string;
      razorpayRefundId?: string;
    };

/**
 * Executes an idempotent Razorpay refund with durable DB state tracking:
 * - Prevents duplicate or overlapping pending/unknown refunds
 * - Validates remaining refundable balance against captured payment amount
 * - Distinguishes gateway timeouts ('unknown') from definite failures ('failed')
 * - Preserves recovery metadata if external refund succeeds but DB confirmation fails
 */
export async function executeIdempotentRazorpayRefund(
  input: RefundExecutionInput
): Promise<RefundExecutionResult> {
  const {
    admin,
    orderId,
    payment,
    requestedAmountInRupees,
    idempotencyKey,
    initiatedBy,
    returnRequestId = null,
  } = input;

  if (!payment.razorpay_payment_id) {
    return {
      ok: false,
      httpStatus: 400,
      error: "Captured Razorpay payment ID is missing for this order.",
    };
  }

  if (payment.status !== "paid") {
    return {
      ok: false,
      httpStatus: 409,
      error:
        payment.status === "refunded"
          ? "Payment has already been fully refunded."
          : "Only captured paid payments can be refunded.",
    };
  }

  const normalizedAmount = Math.round(requestedAmountInRupees * 100) / 100;
  if (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) {
    return {
      ok: false,
      httpStatus: 400,
      error: "Refund amount must be greater than zero.",
    };
  }

  // Check existing refund ledger rows for this payment
  const { data: existingRefunds, error: listErr } = await admin
    .from("refunds")
    .select("id, idempotency_key, amount, status, razorpay_refund_id")
    .eq("payment_id", payment.id);

  if (listErr) {
    return {
      ok: false,
      httpStatus: 500,
      error: "Failed to verify existing refund history.",
    };
  }

  const rows = existingRefunds ?? [];

  const sameKeyActive = rows.find(
    (r) =>
      r.idempotency_key === idempotencyKey &&
      (r.status === "processed" || r.status === "pending" || r.status === "unknown")
  );
  if (sameKeyActive) {
    if (sameKeyActive.status === "processed") {
      return {
        ok: false,
        httpStatus: 409,
        error: `This refund has already been processed (Razorpay Refund ID: ${sameKeyActive.razorpay_refund_id || "recorded"}).`,
      };
    }
    return {
      ok: false,
      httpStatus: 409,
      error:
        "A refund attempt is already pending or in an unknown state. Reconcile in Razorpay before retrying.",
    };
  }

  const blockingInFlight = rows.find(
    (r) => r.status === "pending" || r.status === "unknown"
  );
  if (blockingInFlight) {
    return {
      ok: false,
      httpStatus: 409,
      error:
        "Another refund for this payment is pending or in an unknown state. Reconcile before initiating another refund.",
    };
  }

  const committedTotal = rows
    .filter((r) => r.status === "processed")
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const totalCaptured = Number(payment.amount);
  const remainingRefundable = Math.round((totalCaptured - committedTotal) * 100) / 100;

  if (remainingRefundable <= 0) {
    return {
      ok: false,
      httpStatus: 409,
      error: "No remaining refundable balance on this payment.",
    };
  }

  if (normalizedAmount > remainingRefundable) {
    return {
      ok: false,
      httpStatus: 400,
      error: `Refund amount (${normalizedAmount}) exceeds remaining refundable balance (${remainingRefundable}).`,
    };
  }

  // Atomically claim durable pending record (or retry a previously definite-failed key)
  const existingFailed = rows.find(
    (r) => r.idempotency_key === idempotencyKey && r.status === "failed"
  );

  let refundRow: { id: string } | null = null;
  let insertErr: { code?: string; message?: string } | null = null;

  if (existingFailed) {
    const res = await admin
      .from("refunds")
      .update({
        status: "pending",
        error_message: null,
        initiated_by: initiatedBy,
      })
      .eq("id", existingFailed.id)
      .eq("status", "failed")
      .select("id")
      .single();
    refundRow = res.data;
    insertErr = res.error;
  } else {
    const res = await admin
      .from("refunds")
      .insert({
        order_id: orderId,
        payment_id: payment.id,
        return_request_id: returnRequestId,
        idempotency_key: idempotencyKey,
        razorpay_payment_id: payment.razorpay_payment_id,
        amount: normalizedAmount,
        status: "pending",
        initiated_by: initiatedBy,
      })
      .select("id")
      .single();
    refundRow = res.data;
    insertErr = res.error;
  }

  if (insertErr || !refundRow) {
    return {
      ok: false,
      httpStatus: insertErr?.code === "23505" ? 409 : 500,
      error:
        insertErr?.code === "23505"
          ? "Duplicate refund request detected."
          : "Failed to initialize durable refund record.",
    };
  }

  let rzpRefundId: string;
  try {
    const rzpRefund = await createRazorpayRefund({
      paymentId: payment.razorpay_payment_id,
      amountInRupees: normalizedAmount,
      notes: {
        order_id: orderId,
        idempotency_key: idempotencyKey,
      },
    });
    rzpRefundId = rzpRefund.id;
  } catch (err) {
    const isTimeout = err instanceof RazorpayGatewayError && err.isTimeout;
    const message =
      err instanceof Error ? err.message : "Razorpay refund request failed";

    await admin
      .from("refunds")
      .update({
        status: isTimeout ? "unknown" : "failed",
        error_message: message.slice(0, 500),
      })
      .eq("id", refundRow.id);

    logEvent("error", "refund.gateway_error", {
      orderId,
      refundRowId: refundRow.id,
      isTimeout,
      error: message,
    });

    return {
      ok: false,
      httpStatus: isTimeout ? 504 : 502,
      error: isTimeout
        ? "Razorpay refund timed out; outcome is unknown. Verify in Razorpay Dashboard before retrying."
        : `Razorpay refund failed: ${message}`,
    };
  }

  // External refund succeeded: durably confirm in refunds & payments tables
  const { error: confirmErr } = await admin
    .from("refunds")
    .update({
      status: "processed",
      razorpay_refund_id: rzpRefundId,
    })
    .eq("id", refundRow.id);

  if (confirmErr) {
    logEvent("error", "refund.db_confirmation_failed_after_gateway_success", {
      orderId,
      refundRowId: refundRow.id,
      razorpayRefundId: rzpRefundId,
      error: confirmErr.message,
    });
    return {
      ok: false,
      httpStatus: 500,
      razorpayRefundId: rzpRefundId,
      error: `Refund ${rzpRefundId} succeeded at Razorpay, but local confirmation failed. Reconcile using Refund ID ${rzpRefundId}.`,
    };
  }

  const isFullyRefunded =
    committedTotal + normalizedAmount >= totalCaptured - 0.01;

  if (isFullyRefunded) {
    await admin
      .from("payments")
      .update({ status: "refunded" })
      .eq("id", payment.id);
  }

  return {
    ok: true,
    refundId: refundRow.id,
    razorpayRefundId: rzpRefundId,
    refundedAmount: normalizedAmount,
    isFullyRefunded,
  };
}
