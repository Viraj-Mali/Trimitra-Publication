import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRazorpayMode, isCommercialCheckoutEnabled } from "@/lib/env";

const mockGetAuthSession = vi.fn();
const mockRpc = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthSession: () => mockGetAuthSession(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: vi.fn(),
  }),
}));

describe("Payment-Mode Safeguard (Test Mode Protection in Production)", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...origEnv };
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    process.env.RAZORPAY_KEY_SECRET = "secret_test_123";
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_123";
  });

  afterEach(() => {
    process.env = origEnv;
  });

  it("blocks commercial checkout on Vercel production when Razorpay uses rzp_test_ keys even if ALLOW_RAZORPAY_TEST_CHECKOUT is set", () => {
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = "rzp_test_ABC123";
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";
    process.env.ALLOW_RAZORPAY_TEST_CHECKOUT = "true";

    expect(getRazorpayMode()).toBe("test");
    expect(isCommercialCheckoutEnabled()).toBe(false);
  });

  it("blocks commercial checkout in production NODE_ENV without explicit staging override", () => {
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = "rzp_test_ABC123";
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.VERCEL_ENV;
    delete process.env.ALLOW_RAZORPAY_TEST_CHECKOUT;

    expect(isCommercialCheckoutEnabled()).toBe(false);
  });

  it("allows commercial checkout when rzp_live_ keys are configured", () => {
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = "rzp_live_ABC123";
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";

    expect(getRazorpayMode()).toBe("live");
    expect(isCommercialCheckoutEnabled()).toBe(true);
  });

  it("returns 503 on create-order and verify, and ignores webhook finalization when safeguard is active", async () => {
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = "rzp_test_ABC123";
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";

    mockGetAuthSession.mockResolvedValue({
      userId: "cust-1",
      email: "cust@example.com",
      isAdmin: false,
      adminRole: null,
    });

    const { POST: createOrder } = await import("@/app/api/checkout/create-order/route");
    const { POST: verifyPayment } = await import("@/app/api/payments/verify/route");
    const { POST: webhook } = await import("@/app/api/payments/webhook/route");

    const coRes = await createOrder(
      new NextRequest("http://localhost:3000/api/checkout/create-order", {
        method: "POST",
        headers: { origin: "http://localhost:3000", host: "localhost:3000" },
        body: JSON.stringify({}),
      })
    );
    expect(coRes.status).toBe(503);
    expect((await coRes.json()).code).toBe("LIVE_PAYMENTS_UNAVAILABLE");

    const vRes = await verifyPayment(
      new NextRequest("http://localhost:3000/api/payments/verify", {
        method: "POST",
        headers: { origin: "http://localhost:3000", host: "localhost:3000" },
        body: JSON.stringify({}),
      })
    );
    expect(vRes.status).toBe(503);
    expect((await vRes.json()).code).toBe("LIVE_PAYMENTS_UNAVAILABLE");

    const payload = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_test_1", order_id: "order_test_1" } } },
    });
    const sig = crypto
      .createHmac("sha256", "whsec_test_123")
      .update(payload)
      .digest("hex");

    const whRes = await webhook(
      new NextRequest("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": sig },
        body: payload,
      })
    );
    expect(whRes.status).toBe(200);
    expect((await whRes.json()).ignored).toBe("test_mode_safeguard");
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
