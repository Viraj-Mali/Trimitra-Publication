import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RazorpayGatewayError } from "@/lib/razorpay";

const mockGetAuthSession = vi.fn();
const mockAdminClient = {
  from: vi.fn(),
  rpc: vi.fn(),
};
const mockCreateRazorpayRefund = vi.fn();
const mockCalculateShippingQuote = vi.fn();
const mockCheckDistributedRateLimit = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthSession: () => mockGetAuthSession(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => mockAdminClient,
}));

vi.mock("@/lib/data/storefront", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/storefront")>();
  return {
    ...actual,
    getSiteSettings: async () => actual.DEFAULT_SITE_SETTINGS,
  };
});

vi.mock("@/lib/shiprocket", () => ({
  calculateShippingQuote: (...args: unknown[]) =>
    mockCalculateShippingQuote(...args),
}));

vi.mock("@/lib/razorpay", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/razorpay")>();
  return {
    ...actual,
    createRazorpayRefund: (...args: unknown[]) => mockCreateRazorpayRefund(...args),
  };
});

vi.mock("@/lib/email", () => ({
  sendShippingUpdateEmail: vi.fn(),
}));

vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return {
    ...actual,
    checkDistributedRateLimit: (...args: unknown[]) =>
      mockCheckDistributedRateLimit(...args),
  };
});

describe("Batch 4 — F-08 Shipping Rate API Rate Limiting", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mockCalculateShippingQuote.mockResolvedValue({
      serviceable: true,
      shippingCharges: 50,
      courierName: "Standard",
      estimatedDays: 4,
      source: "fallback",
    });
    const actualRl = await vi.importActual<typeof import("@/lib/security/rate-limit")>(
      "@/lib/security/rate-limit"
    );
    mockCheckDistributedRateLimit.mockImplementation(
      (key: string, limit: number, windowMs: number) =>
        Promise.resolve(actualRl.checkRateLimit(key, limit, windowMs))
    );
  });

  it("allows normal requests, enforces 30/min per IP, isolates IPs, and falls back safely if distributed limiter throws", async () => {
    const { POST: getRates } = await import("@/app/api/shipping/rates/route");
    const makeReq = (ip: string, body: unknown) =>
      new NextRequest("http://localhost:3000/api/shipping/rates", {
        method: "POST",
        headers: {
          "x-forwarded-for": ip,
          "content-type": "application/json",
        },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });

    // Malformed / invalid PIN -> 400
    const badRes = await getRates(
      makeReq("10.0.0.1", { pin_code: "000111", total_weight_grams: 400, subtotal: 299 })
    );
    expect(badRes.status).toBe(400);

    // 29 more from 10.0.0.1 (total 30) -> all 200
    for (let i = 0; i < 29; i++) {
      const okRes = await getRates(
        makeReq("10.0.0.1", { pin_code: "411001", total_weight_grams: 400, subtotal: 299 })
      );
      expect(okRes.status).toBe(200);
    }

    // 31st from same IP -> 429 with Retry-After
    const blockedRes = await getRates(
      makeReq("10.0.0.1", { pin_code: "411001", total_weight_grams: 400, subtotal: 299 })
    );
    expect(blockedRes.status).toBe(429);
    expect(Number(blockedRes.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);

    // Different IP still allowed -> 200
    const otherIpRes = await getRates(
      makeReq("10.0.0.2", { pin_code: "411001", total_weight_grams: 400, subtotal: 299 })
    );
    expect(otherIpRes.status).toBe(200);

    // Rate-limit storage failure falls back to in-memory limiter (still blocks 10.0.0.1)
    mockCheckDistributedRateLimit.mockRejectedValueOnce(new Error("Redis down"));
    const fallbackBlocked = await getRates(
      makeReq("10.0.0.1", { pin_code: "411001", total_weight_grams: 400, subtotal: 299 })
    );
    expect(fallbackBlocked.status).toBe(429);
  });
});

describe("Batch 4 — F-09 Customer Pre-Dispatch Order Cancellation", () => {
  const orderId = "11111111-1111-4111-8111-111111111111";

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = "rzp_test_123";
    process.env.RAZORPAY_KEY_SECRET = "secret_test_123";
    mockCheckDistributedRateLimit.mockResolvedValue({
      allowed: true,
      remaining: 9,
      retryAfterSeconds: 0,
    });
  });

  const makeCancelReq = (id = orderId) =>
    new NextRequest(`http://localhost:3000/api/orders/${id}/cancel`, {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        host: "localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({ reason: "Ordered wrong edition" }),
    });

  it("enforces auth, ownership, pre-dispatch eligibility, refund safety, and single stock restoration", async () => {
    const { POST: cancelOrder } = await import("@/app/api/orders/[id]/cancel/route");

    // 1. Unauthenticated -> 401
    mockGetAuthSession.mockResolvedValueOnce(null);
    expect((await cancelOrder(makeCancelReq(), { params: Promise.resolve({ id: orderId }) })).status).toBe(401);

    const refundsTable: Array<Record<string, unknown>> = [];
    const orderState = {
      id: orderId,
      user_id: "cust-1",
      status: "new_order",
      payment_status: "paid",
      total_amount: 349,
      stock_deducted: true,
      payments: [{ id: "pay-1", razorpay_payment_id: "pay_rzp_1", amount: 349, status: "paid" }],
      shipments: [] as Array<{ awb_number?: string }>,
    };

    mockAdminClient.from.mockImplementation((table: string) => {
      if (table === "orders") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { ...orderState }, error: null }),
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: () => ({
              eq: (_col: string, expectedStatus: string) => ({
                select: () => ({
                  maybeSingle: async () => {
                    if (orderState.status !== expectedStatus) {
                      return { data: null, error: null };
                    }
                    Object.assign(orderState, patch);
                    return { data: { id: orderState.id }, error: null };
                  },
                }),
              }),
            }),
          }),
        };
      }
      if (table === "refunds") {
        return {
          select: () => ({ eq: async () => ({ data: [...refundsTable], error: null }) }),
          insert: (row: Record<string, unknown>) => ({
            select: () => ({
              single: async () => {
                const rec = { ...row, id: `ref-${refundsTable.length + 1}`, razorpay_refund_id: null };
                refundsTable.push(rec);
                return { data: { id: rec.id }, error: null };
              },
            }),
          }),
          update: (patch: Record<string, unknown>) => {
            const chain = {
              eq: (c: string, id: string) => {
                if (c === "id") {
                  const target = refundsTable.find((r) => r.id === id);
                  if (target) Object.assign(target, patch);
                  return {
                    ...chain,
                    select: () => ({
                      single: async () => ({
                        data: target ? { id: target.id } : null,
                        error: null,
                      }),
                    }),
                    then: (resolve: (v: { error: null }) => void) =>
                      resolve({ error: null }),
                  };
                }
                return {
                  select: () => ({
                    single: async () => ({
                      data: refundsTable[0] ? { id: refundsTable[0].id } : null,
                      error: null,
                    }),
                  }),
                  then: (resolve: (v: { error: null }) => void) =>
                    resolve({ error: null }),
                };
              },
            };
            return chain;
          },
        };
      }
      if (table === "payments") {
        return {
          update: (patch: { status: string }) => ({
            eq: async () => {
              orderState.payments[0].status = patch.status;
              return { error: null };
            },
          }),
        };
      }
      return { insert: async () => ({ error: null }) };
    });

    mockAdminClient.rpc.mockImplementation(async (fn: string) => {
      if (fn === "restore_stock_for_order") {
        orderState.stock_deducted = false;
      }
      return { data: null, error: null };
    });

    // 2. Different customer -> 403
    mockGetAuthSession.mockResolvedValue({ userId: "cust-2", email: "c2@x.com", isAdmin: false, adminRole: null });
    expect((await cancelOrder(makeCancelReq(), { params: Promise.resolve({ id: orderId }) })).status).toBe(403);

    // 3. Dispatched order -> 400
    mockGetAuthSession.mockResolvedValue({ userId: "cust-1", email: "c1@x.com", isAdmin: false, adminRole: null });
    orderState.shipments = [{ awb_number: "AWB123" }];
    expect((await cancelOrder(makeCancelReq(), { params: Promise.resolve({ id: orderId }) })).status).toBe(400);
    orderState.shipments = [];

    // 4. Paid order refund failure -> 502, order stays new_order & stock not restored
    mockCreateRazorpayRefund.mockRejectedValueOnce(new RazorpayGatewayError("Gateway error", 502, false));
    const failRes = await cancelOrder(makeCancelReq(), { params: Promise.resolve({ id: orderId }) });
    expect(failRes.status).toBe(502);
    expect(orderState.status).toBe("new_order");
    expect(orderState.stock_deducted).toBe(true);

    // 5. Paid order refund success -> 200, order cancelled, stock restored once
    mockCreateRazorpayRefund.mockResolvedValueOnce({ id: "rfnd_cust_1" });
    const okRes = await cancelOrder(makeCancelReq(), { params: Promise.resolve({ id: orderId }) });
    expect(okRes.status).toBe(200);
    expect(orderState.status).toBe("cancelled");
    expect(orderState.payment_status).toBe("refunded");
    expect(orderState.stock_deducted).toBe(false);

    // 6. Duplicate cancellation -> 409
    const dupRes = await cancelOrder(makeCancelReq(), { params: Promise.resolve({ id: orderId }) });
    expect(dupRes.status).toBe(409);
  });
});

describe("Batch 4 — F-10 Shiprocket Webhook & RTO Inspection Workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    process.env.SHIPROCKET_WEBHOOK_SECRET = "sr_secret_123";
  });

  it("handles RTO without auto-restoring stock, blocks out-of-order regressions, and restores stock only once after admin resale approval", async () => {
    const webhookKeys = new Set<string>();
    const orderState = {
      id: "11111111-1111-4111-8111-111111111111",
      order_number: "ORD0100",
      status: "delivered",
      payment_status: "paid",
      stock_deducted: true,
      stock_restored_calls: 0,
    };
    let inspectionRow: {
      id: string;
      order_id: string;
      stage: string;
      stock_restored: boolean;
      inspector_notes?: string | null;
    } | null = null as {
      id: string;
      order_id: string;
      stage: string;
      stock_restored: boolean;
      inspector_notes?: string | null;
    } | null;

    mockAdminClient.from.mockImplementation((table: string) => {
      if (table === "webhook_events") {
        return {
          insert: async (row: { event_key: string }) => {
            if (webhookKeys.has(row.event_key)) return { error: { code: "23505" } };
            webhookKeys.add(row.event_key);
            return { error: null };
          },
        };
      }
      if (table === "shipments") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "ship-1",
                  order_id: orderState.id,
                  awb_number: "AWB999",
                  tracking_url: "https://track.example/AWB999",
                  shipped_at: "2026-12-16T00:00:00Z",
                  order: {
                    order_number: orderState.order_number,
                    status: orderState.status,
                    payment_status: orderState.payment_status,
                    stock_deducted: orderState.stock_deducted,
                    stock_reserved: false,
                    shipping_address_snapshot: {},
                  },
                },
              }),
            }),
          }),
          update: () => ({ eq: async () => ({ error: null }) }),
        };
      }
      if (table === "orders") {
        return {
          update: (patch: { status: string }) => ({
            eq: async () => {
              orderState.status = patch.status;
              return { error: null };
            },
          }),
        };
      }
      if (table === "rto_inspections") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: inspectionRow ? { ...inspectionRow } : null }),
            }),
          }),
          insert: async (row: { order_id: string; stage: string; stock_restored: boolean }) => {
            inspectionRow = { id: "rto-1", ...row };
            return { error: null };
          },
          update: (patch: Record<string, unknown>) => ({
            eq: () => {
              const run = () => {
                if (inspectionRow) Object.assign(inspectionRow, patch);
                return { error: null };
              };
              return {
                eq: (_c2: string, expectedRestored: boolean) => ({
                  select: () => ({
                    maybeSingle: async () => {
                      if (!inspectionRow || inspectionRow.stock_restored !== expectedRestored) {
                        return { data: null, error: null };
                      }
                      Object.assign(inspectionRow, patch);
                      return { data: { id: inspectionRow.id }, error: null };
                    },
                  }),
                }),
                then: (resolve: (v: { error: null }) => void) => resolve(run()),
              };
            },
          }),
        };
      }
      return { insert: async () => ({ error: null }) };
    });

    mockAdminClient.rpc.mockImplementation(async (fn: string) => {
      if (fn === "restore_stock_for_order") {
        orderState.stock_restored_calls += 1;
      }
      return { data: null, error: null };
    });

    const { POST: srWebhook } = await import("@/app/api/webhooks/shiprocket/route");
    const makeWhReq = (payload: Record<string, unknown>) =>
      new NextRequest("http://localhost:3000/api/webhooks/shiprocket", {
        method: "POST",
        headers: {
          "x-api-key": "sr_secret_123",
          "content-type": "application/json",
        },
        body: JSON.stringify(payload),
      });

    // 1. Out-of-order delayed "Shipped" while already "delivered" -> status stays "delivered"
    await srWebhook(
      makeWhReq({ awb: "AWB999", current_status: "Shipped", current_timestamp: "t1" })
    );
    expect(orderState.status).toBe("delivered");

    // 2. RTO In Transit -> creates inspection record, NEVER restores stock or auto-refunds
    await srWebhook(
      makeWhReq({ awb: "AWB999", current_status: "RTO In Transit", current_timestamp: "t2" })
    );
    expect(orderState.status).toBe("returned");
    expect(inspectionRow?.stage).toBe("return_in_transit");
    expect(orderState.stock_restored_calls).toBe(0);

    // 3. Duplicate RTO webhook -> duplicate: true
    const dupWh = await srWebhook(
      makeWhReq({ awb: "AWB999", current_status: "RTO In Transit", current_timestamp: "t2" })
    );
    expect((await dupWh.json()).duplicate).toBe(true);

    // 4. Admin warehouse inspection -> physically_received -> approved_for_resale restores stock ONCE
    mockGetAuthSession.mockResolvedValue({
      userId: "admin-1",
      email: "admin@example.com",
      isAdmin: true,
      adminRole: "super_admin",
    });
    const { PATCH: reviewRto } = await import("@/app/api/admin/rto-reviews/route");
    const makeReviewReq = (stage: string) =>
      new NextRequest("http://localhost:3000/api/admin/rto-reviews", {
        method: "PATCH",
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({ order_id: orderState.id, stage }),
      });

    expect((await reviewRto(makeReviewReq("physically_received"))).status).toBe(200);
    expect(orderState.stock_restored_calls).toBe(0);

    const approveRes = await reviewRto(makeReviewReq("approved_for_resale"));
    expect(approveRes.status).toBe(200);
    expect(orderState.stock_restored_calls).toBe(1);

    // 5. Duplicate approval -> 409, no second stock restore
    const dupApproveRes = await reviewRto(makeReviewReq("approved_for_resale"));
    expect(dupApproveRes.status).toBe(409);
    expect(orderState.stock_restored_calls).toBe(1);
  });
});
