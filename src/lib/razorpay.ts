import crypto from "node:crypto";
import Razorpay from "razorpay";
import { getServerEnv, isRazorpayConfigured } from "@/lib/env";

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export class RazorpayGatewayError extends Error {
  statusCode: number;
  isTimeout: boolean;
  constructor(message: string, statusCode = 500, isTimeout = false) {
    super(message);
    this.name = "RazorpayGatewayError";
    this.statusCode = statusCode;
    this.isTimeout = isTimeout;
  }
}

function getRazorpayClient() {
  if (!isRazorpayConfigured()) {
    throw new RazorpayGatewayError(
      "Razorpay keys are not configured. Set NEXT_PUBLIC_RAZORPAY_KEY_ID (or RAZORPAY_KEY_ID) and RAZORPAY_KEY_SECRET.",
      503
    );
  }
  const { razorpayKeyId, razorpayKeySecret } = getServerEnv();
  return new Razorpay({
    key_id: razorpayKeyId,
    key_secret: razorpayKeySecret,
  });
}

export async function createRazorpayOrder(params: {
  amountInRupees: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  const client = getRazorpayClient();
  const amountPaise = Math.round(params.amountInRupees * 100);
  if (amountPaise < 100) {
    throw new RazorpayGatewayError(
      "Order total must be at least 100 paise (₹1.00) for online payment.",
      400
    );
  }

  try {
    const created = await client.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: params.receipt,
      notes: params.notes ?? {},
    });

    return {
      id: created.id,
      amount: Number(created.amount),
      currency: created.currency,
      receipt: created.receipt || params.receipt,
      status: created.status,
    };
  } catch (err) {
    const rzpErr = err as { statusCode?: number; error?: { description?: string }; message?: string };
    const status = rzpErr?.statusCode === 401 ? 401 : 500;
    const desc =
      rzpErr?.error?.description || rzpErr?.message || "Razorpay order creation failed";
    throw new RazorpayGatewayError(desc, status);
  }
}

export function verifyRazorpaySignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const { razorpayKeySecret } = getServerEnv();
  if (!razorpayKeySecret) return false;

  const expected = crypto
    .createHmac("sha256", razorpayKeySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(params.razorpaySignature, "utf8");

  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const { razorpayWebhookSecret } = getServerEnv();
  if (!razorpayWebhookSecret || !signatureHeader) return false;

  const expected = crypto
    .createHmac("sha256", razorpayWebhookSecret)
    .update(rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signatureHeader, "utf8");

  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function createRazorpayRefund(params: {
  paymentId: string;
  amountInRupees?: number;
  notes?: Record<string, string>;
}) {
  const client = getRazorpayClient();
  const payload: { amount?: number; notes?: Record<string, string> } = {};
  if (params.amountInRupees && params.amountInRupees > 0) {
    payload.amount = Math.round(params.amountInRupees * 100);
  }
  if (params.notes) {
    payload.notes = params.notes;
  }

  try {
    return await client.payments.refund(params.paymentId, payload);
  } catch (err) {
    const rzpErr = err as {
      statusCode?: number;
      code?: string;
      name?: string;
      error?: { description?: string };
      message?: string;
    };
    const desc =
      rzpErr?.error?.description || rzpErr?.message || "Razorpay refund failed";
    const isTimeout =
      rzpErr?.code === "ETIMEDOUT" ||
      rzpErr?.code === "ECONNABORTED" ||
      rzpErr?.code === "UND_ERR_CONNECT_TIMEOUT" ||
      rzpErr?.name === "AbortError" ||
      /timeout|timed out|socket hang up/i.test(desc);
    const status = isTimeout ? 504 : rzpErr?.statusCode === 401 ? 401 : 502;
    throw new RazorpayGatewayError(desc, status, isTimeout);
  }
}
