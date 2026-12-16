import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuthSession = vi.fn();
const mockAdminClient = {
  from: vi.fn(),
  rpc: vi.fn(),
};
const mockCreateRazorpayOrder = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthSession: () => mockGetAuthSession(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => mockAdminClient,
}));

vi.mock("@/lib/data/storefront", () => ({
  getSiteSettings: async () => ({
    brand_name: "Trimitra Publication",
    tagline: "Test",
    author_name: "Author",
    author_bio: "",
    author_qualifications: "",
    support_email: "support@trimitrapublication.in",
    whatsapp_number: "919999999999",
    support_phone: "+91 99999 99999",
    address: "Pune",
    gst_rate_percent: 0,
    flat_shipping_fee: 50,
    free_shipping_threshold: 999,
    low_stock_threshold: 5,
  }),
}));

vi.mock("@/lib/razorpay", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/razorpay")>();
  return {
    ...actual,
    createRazorpayOrder: (...args: unknown[]) => mockCreateRazorpayOrder(...args),
  };
});

describe("Concurrent Inventory Reservation & Payment Lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = "rzp_test_123";
    process.env.RAZORPAY_KEY_SECRET = "secret_test_123";
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_123";
  });

  it("prevents two concurrent buyers from purchasing the last 1 available copy", async () => {
    const availableStock = 1;
    let reservedStock = 0;
    let orderCounter = 0;

    mockGetAuthSession.mockImplementation(async () => ({
      userId: `user-${orderCounter + 1}`,
      email: `user${orderCounter + 1}@example.com`,
      isAdmin: false,
      adminRole: null,
    }));

    mockCreateRazorpayOrder.mockResolvedValue({
      id: "order_rzp_lastcopy",
      amount: 55000,
      currency: "INR",
      receipt: "ORD0001",
      status: "created",
    });

    mockAdminClient.rpc.mockImplementation(async (fnName: string) => {
      if (fnName === "check_rate_limit") {
        return { data: { allowed: true, remaining: 9, retry_after_seconds: 0 }, error: null };
      }
      if (fnName === "release_expired_reservations") {
        return { data: 0, error: null };
      }
      if (fnName === "reserve_stock_for_order") {
        // Simulates PostgreSQL row-level lock FOR UPDATE on inventory
        if (availableStock - reservedStock < 1) {
          return { data: null, error: { message: "Insufficient available stock" } };
        }
        reservedStock += 1;
        return { data: { ok: true }, error: null };
      }
      return { data: null, error: null };
    });

    mockAdminClient.from.mockImplementation((table: string) => {
      if (table === "books") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "11111111-1111-4111-8111-111111111111",
                    title: "Last Copy Samhita",
                    selling_price: 500,
                    weight_grams: 400,
                    is_active: true,
                    inventory: { available_stock: availableStock, reserved_stock: reservedStock },
                  },
                }),
              }),
            }),
          }),
        };
      }
      if (table === "orders") {
        return {
          insert: () => ({
            select: () => ({
              single: async () => {
                orderCounter += 1;
                return {
                  data: {
                    id: `11111111-1111-1111-1111-11111111111${orderCounter}`,
                    order_number: `ORD000${orderCounter}`,
                    total_amount: 550,
                  },
                  error: null,
                };
              },
            }),
          }),
          delete: () => ({ eq: async () => ({ error: null }) }),
        };
      }
      return {
        insert: async () => ({ error: null }),
      };
    });

    const { POST: createOrder } = await import(
      "@/app/api/checkout/create-order/route"
    );

    const payload = {
      items: [{ type: "book", id: "11111111-1111-4111-8111-111111111111", quantity: 1 }],
      address: {
        full_name: "Test Student",
        phone: "9876543210",
        email: "student@example.com",
        address_line1: "12 FC Road",
        city: "Pune",
        state: "Maharashtra",
        pin_code: "411004",
      },
    };

    const makeReq = () =>
      new NextRequest("http://localhost:3000/api/checkout/create-order", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify(payload),
      });

    const [resA, resB] = await Promise.all([
      createOrder(makeReq()),
      createOrder(makeReq()),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([200, 409]);
    expect(reservedStock).toBe(1);
    expect(availableStock).toBe(1);
  });

  it("rejects tampered razorpay_order_id mismatch during payment verification", async () => {
    mockGetAuthSession.mockResolvedValue({
      userId: "user-1",
      email: "user1@example.com",
      isAdmin: false,
      adminRole: null,
    });

    mockAdminClient.from.mockImplementation((table: string) => {
      if (table === "orders") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "11111111-1111-1111-1111-111111111111",
                  user_id: "user-1",
                  order_number: "ORD0001",
                  total_amount: 1000,
                  shipping_address_snapshot: { email: "user1@example.com", full_name: "U1" },
                },
              }),
            }),
          }),
        };
      }
      if (table === "payments") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null }), // No matching payment for order_id
              }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST: verifyPayment } = await import("@/app/api/payments/verify/route");
    const sig = crypto
      .createHmac("sha256", "secret_test_123")
      .update("order_other|pay_123")
      .digest("hex");

    const res = await verifyPayment(
      new NextRequest("http://localhost:3000/api/payments/verify", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          order_id: "11111111-1111-1111-1111-111111111111",
          razorpay_order_id: "order_other",
          razorpay_payment_id: "pay_123",
          razorpay_signature: sig,
        }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("handles duplicate, amount-mismatched, and payment.failed Razorpay webhooks safely", async () => {
    const { POST: rzpWebhook } = await import("@/app/api/payments/webhook/route");

    const sign = (body: string) =>
      crypto
        .createHmac("sha256", "whsec_test_123")
        .update(body)
        .digest("hex");

    // 1. Duplicate webhook event
    mockAdminClient.from.mockImplementation((table: string) => {
      if (table === "webhook_events") {
        return {
          insert: async () => ({ error: { code: "23505" } }),
        };
      }
      return {};
    });

    const dupBody = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_dup", order_id: "order_1", amount: 50000 } } },
    });
    const dupRes = await rzpWebhook(
      new NextRequest("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": sign(dupBody) },
        body: dupBody,
      })
    );
    expect(dupRes.status).toBe(200);
    expect(await dupRes.json()).toEqual({ ok: true, duplicate: true });

    // 2. Amount mismatch rejected
    mockAdminClient.from.mockImplementation((table: string) => {
      if (table === "webhook_events") {
        return { insert: async () => ({ error: null }) };
      }
      if (table === "payments") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { order_id: "ord-1", amount: 1000, currency: "INR" },
              }),
            }),
          }),
        };
      }
      return {};
    });

    const mismatchBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: { id: "pay_badamt", order_id: "order_1", amount: 100, currency: "INR" },
        },
      },
    });
    const mismatchRes = await rzpWebhook(
      new NextRequest("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": sign(mismatchBody) },
        body: mismatchBody,
      })
    );
    expect(mismatchRes.status).toBe(400);

    // 3. payment.failed releases reservation
    mockAdminClient.rpc.mockResolvedValue({ data: null, error: null });
    const failedBody = JSON.stringify({
      event: "payment.failed",
      payload: { payment: { entity: { id: "pay_fail1", order_id: "order_1" } } },
    });
    const failedRes = await rzpWebhook(
      new NextRequest("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": sign(failedBody) },
        body: failedBody,
      })
    );
    expect(failedRes.status).toBe(200);
    expect(mockAdminClient.rpc).toHaveBeenCalledWith("release_order_reservation", {
      p_order_id: "ord-1",
      p_mark_failed: true,
    });
  });
});
