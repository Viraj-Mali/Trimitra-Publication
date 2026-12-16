import crypto from "node:crypto";
import { createRazorpayOrder, verifyRazorpaySignature } from "@/lib/razorpay";
import { loadLocalEnv, requireEnvVars } from "./env-loader";

loadLocalEnv();

async function main() {
  const keyId =
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || "";
  if (!keyId) {
    console.error(
      "[NOT VERIFIED - TASK 3: Razorpay Sandbox] Missing NEXT_PUBLIC_RAZORPAY_KEY_ID or RAZORPAY_KEY_ID"
    );
    process.exit(2);
  }
  if (!requireEnvVars(["RAZORPAY_KEY_SECRET"], "TASK 3: Razorpay Sandbox")) {
    process.exit(2);
  }

  if (!keyId.startsWith("rzp_test_")) {
    console.error(
      "[SAFETY BLOCK] Razorpay Key ID does not start with rzp_test_. Never use live payment credentials for testing."
    );
    process.exit(1);
  }

  console.log("1. Creating real Razorpay sandbox order (₹500.00 / 50000 paise)...");
  const rzpOrder = await createRazorpayOrder({
    amountInRupees: 500,
    receipt: `VERIFY-${Date.now()}`,
    notes: { purpose: "razorpay_standard_checkout_verification" },
  });
  if (!rzpOrder.id || rzpOrder.amount !== 50000 || rzpOrder.currency !== "INR") {
    throw new Error(`Unexpected Razorpay order payload: ${JSON.stringify(rzpOrder)}`);
  }
  console.log(`   PASS: Created sandbox order ${rzpOrder.id} (${rzpOrder.status}).`);

  console.log("2. Verifying HMAC-SHA256 payment signature logic against sandbox order...");
  const fakePaymentId = `pay_verify_${Date.now()}`;
  const sig = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(`${rzpOrder.id}|${fakePaymentId}`)
    .digest("hex");

  if (
    !verifyRazorpaySignature({
      razorpayOrderId: rzpOrder.id,
      razorpayPaymentId: fakePaymentId,
      razorpaySignature: sig,
    })
  ) {
    throw new Error("HMAC signature verification failed unexpectedly.");
  }

  if (
    verifyRazorpaySignature({
      razorpayOrderId: rzpOrder.id,
      razorpayPaymentId: fakePaymentId,
      razorpaySignature: "0".repeat(sig.length),
    })
  ) {
    throw new Error("Tampered HMAC signature was accepted!");
  }
  console.log("   PASS: Razorpay sandbox order creation & signature checks passed.");

  if (!process.env.RAZORPAY_WEBHOOK_SECRET?.trim()) {
    console.log(
      "   NOTE: RAZORPAY_WEBHOOK_SECRET is not set yet (webhook signature check will require it before production)."
    );
  }
}

main().catch((err) => {
  console.error("Razorpay sandbox verification failed:", err);
  process.exit(1);
});
