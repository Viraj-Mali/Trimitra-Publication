import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RazorpayGatewayError } from "@/lib/razorpay";

const mockGetAuthSession = vi.fn();
const mockAdminClient = {
  from: vi.fn(),
  rpc: vi.fn(),
};
const mockCreateRazorpayOrder = vi.fn();
const mockCreateRazorpayRefund = vi.fn();
const mockSendOrderConfirmationEmail = vi.fn();
const mockCheckAndSendLowStockAlerts = vi.fn();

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

vi.mock("@/lib/email", () => ({
  sendOrderConfirmationEmail: (...args: unknown[]) =>
    mockSendOrderConfirmationEmail(...args),
  checkAndSendLowStockAlerts: (...args: unknown[]) =>
    mockCheckAndSendLowStockAlerts(...args),
  sendShippingUpdateEmail: vi.fn(),
}));

vi.mock("@/lib/razorpay", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/razorpay")>();
  return {
    ...actual,
    createRazorpayOrder: (...args: unknown[]) => mockCreateRazorpayOrder(...args),
    createRazorpayRefund: (...args: unknown[]) => mockCreateRazorpayRefund(...args),
  };
});

describe("Batch 2 — F-05 Atomic Coupon Reservation Ledger", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = "rzp_test_123";
    process.env.RAZORPAY_KEY_SECRET = "secret_test_123";
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_123";
    process.env.CRON_SECRET = "cron_secret_123";
  });

  it("enforces usage_limit=1 across concurrent checkouts, releases once on cancel, and redeems once on payment", async () => {
    const coupon = {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      code: "SAVE50",
      discount_type: "fixed",
      discount_value: 50,
      min_order_amount: 100,
      max_discount_amount: null,
      usage_limit: 1,
      used_count: 0,
      valid_from: null,
      valid_until: null,
      is_active: true,
    };

    const reservations = new Map<string, "reserved" | "redeemed" | "released">();
    const orders = new Map<
      string,
      { id: string; user_id: string; payment_status: string; coupon_id: string | null }
    >();
    let orderSeq = 0;

    mockGetAuthSession.mockImplementation(async () => ({
      userId: "user-1",
      email: "user1@example.com",
      isAdmin: false,
      adminRole: null,
    }));

    mockCreateRazorpayOrder.mockResolvedValue({
      id: "order_rzp_coupon",
      amount: 50000,
      currency: "INR",
      receipt: "ORD0001",
      status: "created",
    });

    mockAdminClient.rpc.mockImplementation(
      async (fnName: string, params: Record<string, unknown>) => {
        if (fnName === "check_rate_limit") {
          return { data: { allowed: true, remaining: 9, retry_after_seconds: 0 }, error: null };
        }
        if (fnName === "reserve_stock_for_order") {
          const orderId = params.p_order_id as string;
          const ord = orders.get(orderId);
          if (ord?.coupon_id && !reservations.has(orderId)) {
            const activeReserved = Array.from(reservations.values()).filter(
              (s) => s === "reserved"
            ).length;
            if (coupon.used_count + activeReserved >= coupon.usage_limit) {
              return { data: null, error: { message: "Coupon usage limit exceeded" } };
            }
            reservations.set(orderId, "reserved");
          }
          return { data: { ok: true }, error: null };
        }
        if (fnName === "release_order_reservation") {
          const orderId = params.p_order_id as string;
          if (reservations.get(orderId) === "reserved") {
            reservations.set(orderId, "released");
          }
          const ord = orders.get(orderId);
          if (ord) ord.payment_status = "failed";
          return { data: null, error: null };
        }
        if (fnName === "finalize_paid_order") {
          const orderId = params.p_order_id as string;
          const ord = orders.get(orderId);
          if (ord?.payment_status === "paid") {
            return { data: { ok: true, already_processed: true }, error: null };
          }
          const curStatus = reservations.get(orderId);
          if (curStatus && curStatus !== "redeemed") {
            reservations.set(orderId, "redeemed");
            coupon.used_count += 1;
          }
          if (ord) ord.payment_status = "paid";
          return { data: { ok: true, already_processed: false }, error: null };
        }
        return { data: null, error: null };
      }
    );

    mockAdminClient.from.mockImplementation((table: string) => {
      if (table === "books") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "11111111-1111-4111-8111-111111111111",
                    title: "Padartha Vigyan",
                    selling_price: 500,
                    weight_grams: 400,
                    is_active: true,
                    inventory: { available_stock: 10, reserved_stock: 0 },
                  },
                }),
              }),
            }),
          }),
        };
      }
      if (table === "coupons") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { ...coupon } }),
            }),
          }),
        };
      }
      if (table === "orders") {
        return {
          insert: (row: { coupon_id: string | null; user_id: string }) => ({
            select: () => ({
              single: async () => {
                orderSeq += 1;
                const id = `22222222-2222-4222-8222-22222222222${orderSeq}`;
                orders.set(id, {
                  id,
                  user_id: row.user_id,
                  payment_status: "pending",
                  coupon_id: row.coupon_id,
                });
                return {
                  data: { id, order_number: `ORD000${orderSeq}`, total_amount: 500 },
                  error: null,
                };
              },
            }),
          }),
          select: () => ({
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => ({
                data: {
                  ...(orders.get(val) ?? {}),
                  order_number: "ORD0002",
                  total_amount: 500,
                  shipping_address_snapshot: {
                    email: "user1@example.com",
                    full_name: "Test User",
                  },
                },
              }),
            }),
          }),
          delete: () => ({
            eq: async (_col: string, val: string) => {
              orders.delete(val);
              return { error: null };
            },
          }),
        };
      }
      if (table === "payments") {
        return {
          insert: async () => ({ error: null }),
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "pay-row-1",
                    razorpay_order_id: "order_rzp_coupon",
                    amount: 500,
                    status: "pending",
                  },
                }),
              }),
            }),
          }),
        };
      }
      return { insert: async () => ({ error: null }) };
    });

    const { POST: createOrder } = await import("@/app/api/checkout/create-order/route");
    const { POST: cancelOrder } = await import("@/app/api/checkout/cancel-order/route");
    const { POST: verifyPayment } = await import("@/app/api/payments/verify/route");

    const makeCheckoutReq = () =>
      new NextRequest("http://localhost:3000/api/checkout/create-order", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          items: [{ type: "book", id: "11111111-1111-4111-8111-111111111111", quantity: 1 }],
          coupon_code: "SAVE50",
          address: {
            full_name: "Test Student",
            phone: "9876543210",
            email: "student@example.com",
            address_line1: "12 FC Road",
            city: "Pune",
            state: "Maharashtra",
            pin_code: "411004",
          },
        }),
      });

    // 1. Two concurrent checkouts with usage_limit=1 -> exactly one 200, one 409
    const [r1, r2] = await Promise.all([
      createOrder(makeCheckoutReq()),
      createOrder(makeCheckoutReq()),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    const winnerBody = r1.status === 200 ? await r1.json() : await r2.json();
    const firstOrderId = winnerBody.order_id as string;
    expect(coupon.used_count).toBe(0);

    // 2. Cancel first order twice -> reservation released once, capacity freed
    const makeCancelReq = (id: string) =>
      new NextRequest("http://localhost:3000/api/checkout/cancel-order", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({ order_id: id }),
      });
    const c1 = await cancelOrder(makeCancelReq(firstOrderId));
    const c2 = await cancelOrder(makeCancelReq(firstOrderId));
    expect(c1.status).toBe(200);
    expect(c2.status).toBe(200);
    expect(reservations.get(firstOrderId)).toBe("released");
    expect(coupon.used_count).toBe(0);

    // 3. New checkout succeeds now that slot was released
    const r3 = await createOrder(makeCheckoutReq());
    expect(r3.status).toBe(200);
    const secondOrderId = (await r3.json()).order_id as string;

    // 4. Payment verify twice -> used_count increments exactly once
    const sig = crypto
      .createHmac("sha256", "secret_test_123")
      .update("order_rzp_coupon|pay_coupon_1")
      .digest("hex");

    const makeVerifyReq = () =>
      new NextRequest("http://localhost:3000/api/payments/verify", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          order_id: secondOrderId,
          razorpay_order_id: "order_rzp_coupon",
          razorpay_payment_id: "pay_coupon_1",
          razorpay_signature: sig,
        }),
      });

    const v1 = await verifyPayment(makeVerifyReq());
    const v2 = await verifyPayment(makeVerifyReq());
    expect(v1.status).toBe(200);
    expect(v2.status).toBe(200);
    expect(coupon.used_count).toBe(1);
    expect(reservations.get(secondOrderId)).toBe("redeemed");
  });
});

describe("Batch 2 — F-06 Delayed Razorpay Capture & Reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    process.env.RAZORPAY_KEY_SECRET = "secret_test_123";
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test_123";
  });

  it("handles insufficient-stock delayed capture conflict safely in verify and webhook, and recovers webhook_events on transient DB error", async () => {
    const webhookKeys = new Set<string>();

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
                  id: "11111111-1111-4111-8111-111111111111",
                  user_id: "user-1",
                  order_number: "ORD0099",
                  total_amount: 349,
                  shipping_address_snapshot: {
                    email: "user1@example.com",
                    full_name: "Student",
                  },
                },
              }),
            }),
          }),
        };
      }
      if (table === "payments") {
        const paymentData = {
          id: "pay-1",
          order_id: "11111111-1111-4111-8111-111111111111",
          razorpay_order_id: "order_rzp_late",
          amount: 349,
          currency: "INR",
          status: "pending",
        };
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: paymentData }),
              eq: () => ({
                maybeSingle: async () => ({ data: paymentData }),
              }),
            }),
          }),
        };
      }
      if (table === "webhook_events") {
        return {
          insert: async (row: { event_key: string }) => {
            if (webhookKeys.has(row.event_key)) {
              return { error: { code: "23505" } };
            }
            webhookKeys.add(row.event_key);
            return { error: null };
          },
          delete: () => ({
            eq: () => ({
              eq: async (_col: string, val: string) => {
                webhookKeys.delete(val);
                return { error: null };
              },
            }),
          }),
        };
      }
      return { insert: async () => ({ error: null }) };
    });

    // 1. Verify route returns 409 conflict without sending confirmation email
    mockAdminClient.rpc.mockResolvedValueOnce({
      data: {
        ok: false,
        conflict: true,
        reason: "insufficient_stock_after_expiry",
        order_number: "ORD0099",
      },
      error: null,
    });

    const { POST: verifyPayment } = await import("@/app/api/payments/verify/route");
    const sig = crypto
      .createHmac("sha256", "secret_test_123")
      .update("order_rzp_late|pay_late_1")
      .digest("hex");

    const verifyRes = await verifyPayment(
      new NextRequest("http://localhost:3000/api/payments/verify", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          order_id: "11111111-1111-4111-8111-111111111111",
          razorpay_order_id: "order_rzp_late",
          razorpay_payment_id: "pay_late_1",
          razorpay_signature: sig,
        }),
      })
    );
    expect(verifyRes.status).toBe(409);
    expect((await verifyRes.json()).conflict).toBe(true);
    expect(mockSendOrderConfirmationEmail).not.toHaveBeenCalled();

    // 2. Webhook transient DB error deletes webhook_events key so retry succeeds
    const webhookBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_late_1",
            order_id: "order_rzp_late",
            amount: 34900,
            currency: "INR",
            method: "upi",
          },
        },
      },
    });
    const whSig = crypto
      .createHmac("sha256", "whsec_test_123")
      .update(webhookBody)
      .digest("hex");

    const { POST: webhook } = await import("@/app/api/payments/webhook/route");

    mockAdminClient.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "deadlock detected" },
    });
    const whErrRes = await webhook(
      new NextRequest("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": whSig },
        body: webhookBody,
      })
    );
    expect(whErrRes.status).toBe(500);
    expect(webhookKeys.has("payment.captured:pay_late_1")).toBe(false);

    // 3. Webhook retry records conflict reconciliation & returns 200 without confirmation email
    mockAdminClient.rpc.mockResolvedValueOnce({
      data: {
        ok: false,
        conflict: true,
        reason: "insufficient_stock_after_expiry",
      },
      error: null,
    });
    const whConflictRes = await webhook(
      new NextRequest("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": whSig },
        body: webhookBody,
      })
    );
    expect(whConflictRes.status).toBe(200);
    expect((await whConflictRes.json()).reconciliation_recorded).toBe(true);
    expect(mockSendOrderConfirmationEmail).not.toHaveBeenCalled();

    // 4. Duplicate webhook returns duplicate: true
    const whDupRes = await webhook(
      new NextRequest("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": whSig },
        body: webhookBody,
      })
    );
    expect(whDupRes.status).toBe(200);
    expect((await whDupRes.json()).duplicate).toBe(true);
  });
});

describe("Batch 2 — F-07 Idempotent & Failure-Safe Refund Hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = "rzp_test_123";
    process.env.RAZORPAY_KEY_SECRET = "secret_test_123";
  });

  it("blocks duplicate refunds, validates remaining balance, handles Razorpay failure/timeout, and tracks partial refunds", async () => {
    const refundsTable: Array<{
      id: string;
      order_id: string;
      payment_id: string;
      idempotency_key: string;
      amount: number;
      status: string;
      razorpay_refund_id: string | null;
      error_message?: string | null;
    }> = [];

    const orderRecord = {
      id: "11111111-1111-4111-8111-111111111111",
      total_amount: 500,
      status: "delivered",
      payment_status: "paid",
      stock_reserved: false,
      stock_deducted: true,
      shipping_address_snapshot: {},
      payments: [
        {
          id: "pay-1",
          razorpay_payment_id: "pay_rzp_123",
          amount: 500,
          status: "paid",
        },
      ],
      shipments: [],
    };

    mockGetAuthSession.mockResolvedValue({
      userId: "admin-1",
      email: "admin@example.com",
      isAdmin: true,
      adminRole: "super_admin",
    });

    mockAdminClient.from.mockImplementation((table: string) => {
      if (table === "orders") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { ...orderRecord }, error: null }),
            }),
          }),
          update: (patch: { status?: string; payment_status?: string }) => ({
            eq: () => {
              Object.assign(orderRecord, patch);
              return {
                select: () => ({
                  single: async () => ({ data: { ...orderRecord }, error: null }),
                }),
              };
            },
          }),
        };
      }
      if (table === "payments") {
        return {
          update: (patch: { status: string }) => ({
            eq: async () => {
              orderRecord.payments[0].status = patch.status;
              return { error: null };
            },
          }),
        };
      }
      if (table === "refunds") {
        return {
          select: () => ({
            eq: async () => ({ data: [...refundsTable], error: null }),
          }),
          insert: (row: {
            order_id: string;
            payment_id: string;
            idempotency_key: string;
            amount: number;
            status: string;
          }) => ({
            select: () => ({
              single: async () => {
                const created = {
                  ...row,
                  id: `ref-${refundsTable.length + 1}`,
                  razorpay_refund_id: null,
                };
                refundsTable.push(created);
                return { data: { id: created.id }, error: null };
              },
            }),
          }),
          update: (patch: Record<string, unknown>) => {
            const chain = {
              eq: (col: string, val: string) => {
                if (col === "id") {
                  const target = refundsTable.find((r) => r.id === val);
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
                    single: async () => {
                      const target = refundsTable[0];
                      return { data: target ? { id: target.id } : null, error: null };
                    },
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
      return { insert: async () => ({ error: null }) };
    });

    mockAdminClient.rpc.mockResolvedValue({ data: null, error: null });

    const { PATCH: updateOrder } = await import("@/app/api/admin/orders/[id]/route");
    const makeOrderPatch = (body: Record<string, unknown>) =>
      updateOrder(
        new NextRequest(
          "http://localhost:3000/api/admin/orders/11111111-1111-4111-8111-111111111111",
          {
            method: "PATCH",
            headers: {
              origin: "http://localhost:3000",
              host: "localhost:3000",
              "content-type": "application/json",
            },
            body: JSON.stringify(body),
          }
        ),
        { params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }) }
      );

    // 1. Over-refund (> ₹500 captured) -> 400 without calling Razorpay
    const overRes = await makeOrderPatch({
      status: "cancelled",
      issue_refund: true,
      refund_amount: 600,
    });
    expect(overRes.status).toBe(400);
    expect(mockCreateRazorpayRefund).not.toHaveBeenCalled();

    // 2. Gateway failure -> 502, order remains paid/delivered, refund marked failed
    mockCreateRazorpayRefund.mockRejectedValueOnce(
      new RazorpayGatewayError("Gateway unavailable", 502, false)
    );
    const failRes = await makeOrderPatch({
      status: "cancelled",
      issue_refund: true,
      refund_amount: 200,
    });
    expect(failRes.status).toBe(502);
    expect(orderRecord.payment_status).toBe("paid");
    expect(orderRecord.status).toBe("delivered");
    expect(refundsTable[0].status).toBe("failed");

    // 3. Partial refund ₹200 succeeds -> payment stays "paid" for remaining ₹300
    mockCreateRazorpayRefund.mockResolvedValueOnce({ id: "rfnd_part_1" });
    const partRes = await makeOrderPatch({
      status: "returned",
      issue_refund: true,
      refund_amount: 200,
    });
    expect(partRes.status).toBe(200);
    expect(orderRecord.payment_status).toBe("paid");
    expect(orderRecord.payments[0].status).toBe("paid");

    // 4. Duplicate same-amount/idempotency retry -> 409 Conflict
    const dupRes = await makeOrderPatch({
      status: "returned",
      issue_refund: true,
      refund_amount: 200,
    });
    expect(dupRes.status).toBe(409);

    // 5. Gateway timeout on remaining ₹300 -> 504 + status "unknown", blocking blind retries
    mockCreateRazorpayRefund.mockRejectedValueOnce(
      new RazorpayGatewayError("ETIMEDOUT", 504, true)
    );
    const timeoutRes = await makeOrderPatch({
      status: "cancelled",
      issue_refund: true,
      refund_amount: 300,
    });
    expect(timeoutRes.status).toBe(504);
    expect(refundsTable.some((r) => r.status === "unknown")).toBe(true);

    const retryUnknownRes = await makeOrderPatch({
      status: "cancelled",
      issue_refund: true,
      refund_amount: 300,
    });
    expect(retryUnknownRes.status).toBe(409);
  });

  it("verifies migration 006 SQL transaction, locking, RLS, and SECURITY DEFINER safeguards", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "supabase/migrations/006_payment_and_transaction_hardening.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("create table if not exists public.coupon_reservations");
    expect(sql).toContain("create table if not exists public.payment_reconciliations");
    expect(sql).toContain("create table if not exists public.refunds");
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("security definer");
    expect(sql).toContain("set search_path = public");
    expect(sql).toContain("for update");
    expect(sql).toContain("revoke all on function public.finalize_paid_order");
    expect(sql).toContain("grant execute on function public.reserve_stock_for_order");
  });
});
