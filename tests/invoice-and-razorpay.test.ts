import crypto from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature,
} from "@/lib/razorpay";
import { generateOrderInvoicePdf } from "@/lib/invoice";
import { DEFAULT_SITE_SETTINGS } from "@/lib/data/storefront";
import type { Order } from "@/types/database";

describe("Razorpay Signature Verification & Invoice PDF", () => {
  const origSecret = process.env.RAZORPAY_KEY_SECRET;
  const origWebhook = process.env.RAZORPAY_WEBHOOK_SECRET;

  afterEach(() => {
    process.env.RAZORPAY_KEY_SECRET = origSecret;
    process.env.RAZORPAY_WEBHOOK_SECRET = origWebhook;
  });

  it("verifies valid Razorpay payment HMAC-SHA256 signature and rejects tampered ones", () => {
    process.env.RAZORPAY_KEY_SECRET = "test_secret_12345";
    const orderId = "order_Test123";
    const paymentId = "pay_Test456";
    const validSig = crypto
      .createHmac("sha256", "test_secret_12345")
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(
      verifyRazorpaySignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSig,
      })
    ).toBe(true);

    expect(
      verifyRazorpaySignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: "0".repeat(validSig.length),
      })
    ).toBe(false);
  });

  it("verifies Razorpay webhook signature", () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_999";
    const payload = JSON.stringify({ event: "payment.captured" });
    const sig = crypto
      .createHmac("sha256", "whsec_test_999")
      .update(payload)
      .digest("hex");

    expect(verifyRazorpayWebhookSignature(payload, sig)).toBe(true);
    expect(verifyRazorpayWebhookSignature(payload, "invalid")).toBe(false);
  });

  it("generates a valid PDF invoice document", async () => {
    const sampleOrder: Order = {
      id: "22222222-2222-2222-2222-222222222222",
      order_number: "ORD0001",
      user_id: "33333333-3333-3333-3333-333333333333",
      status: "confirmed",
      payment_status: "paid",
      subtotal: 850,
      discount_amount: 50,
      shipping_charges: 50,
      tax_amount: 0,
      total_amount: 850,
      coupon_id: null,
      shipping_address_snapshot: {
        full_name: "Priya Patil",
        phone: "9876543210",
        email: "priya@example.com",
        address_line1: "45 MG Road",
        city: "Pune",
        state: "Maharashtra",
        pin_code: "411001",
      },
      customer_notes: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      order_items: [
        {
          id: "44444444-4444-4444-4444-444444444444",
          order_id: "22222222-2222-2222-2222-222222222222",
          book_id: "55555555-5555-5555-5555-555555555555",
          combo_id: null,
          title_snapshot: "Dravyaguna Vigyan Vol 1",
          unit_price: 425,
          quantity: 2,
          weight_grams_snapshot: 450,
          line_total: 850,
        },
      ],
    };

    const pdfBytes = await generateOrderInvoicePdf(
      sampleOrder,
      DEFAULT_SITE_SETTINGS
    );
    expect(pdfBytes.byteLength).toBeGreaterThan(500);
    // Verify PDF magic header %PDF-
    const header = Buffer.from(pdfBytes.slice(0, 5)).toString("utf8");
    expect(header).toBe("%PDF-");
  });
});
