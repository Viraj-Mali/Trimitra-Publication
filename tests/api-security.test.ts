import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifySameOrigin } from "@/lib/security/csrf";

const mockGetAuthSession = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthSession: () => mockGetAuthSession(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: (...args: unknown[]) => mockAdminFrom(...args),
  }),
}));

vi.mock("@/lib/data/storefront", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data/storefront")>();
  return {
    ...actual,
    getSiteSettings: async () => actual.DEFAULT_SITE_SETTINGS,
  };
});

describe("Strict CSRF & Origin Protection", () => {
  it("allows matching Origin or Referer and rejects missing or cross-site Origin", () => {
    const validOrigin = new NextRequest("https://trimitra.in/api/contact", {
      method: "POST",
      headers: { origin: "https://trimitra.in", host: "trimitra.in" },
    });
    expect(verifySameOrigin(validOrigin)).toBe(true);

    const validReferer = new NextRequest("https://trimitra.in/api/contact", {
      method: "POST",
      headers: { referer: "https://trimitra.in/contact", host: "trimitra.in" },
    });
    expect(verifySameOrigin(validReferer)).toBe(true);

    const missingBoth = new NextRequest("https://trimitra.in/api/contact", {
      method: "POST",
      headers: { host: "trimitra.in" },
    });
    expect(verifySameOrigin(missingBoth)).toBe(false);

    const evilOrigin = new NextRequest("https://trimitra.in/api/contact", {
      method: "POST",
      headers: { origin: "https://evil.test", host: "trimitra.in" },
    });
    expect(verifySameOrigin(evilOrigin)).toBe(false);
  });
});

describe("API Access Control & RBAC Enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
  });

  it("blocks unauthenticated customer & checkout API calls", async () => {
    mockGetAuthSession.mockResolvedValue(null);

    const { PATCH: patchProfile } = await import("@/app/api/account/profile/route");
    const { POST: createOrder } = await import("@/app/api/checkout/create-order/route");
    const { GET: getInvoice } = await import("@/app/api/orders/[id]/invoice/route");

    const res1 = await patchProfile(
      new NextRequest("http://localhost:3000/api/account/profile", {
        method: "PATCH",
        headers: { origin: "http://localhost:3000", host: "localhost:3000" },
        body: JSON.stringify({ full_name: "Test" }),
      })
    );
    expect(res1.status).toBe(401);

    const res2 = await createOrder(
      new NextRequest("http://localhost:3000/api/checkout/create-order", {
        method: "POST",
        headers: { origin: "http://localhost:3000", host: "localhost:3000" },
        body: JSON.stringify({}),
      })
    );
    expect(res2.status).toBe(401);

    const res3 = await getInvoice(
      new NextRequest("http://localhost:3000/api/orders/11111111-1111-1111-1111-111111111111/invoice"),
      { params: Promise.resolve({ id: "11111111-1111-1111-1111-111111111111" }) }
    );
    expect(res3.status).toBe(401);
  });

  it("blocks non-admin customers from all Admin API routes (403)", async () => {
    mockGetAuthSession.mockResolvedValue({
      userId: "cust-1",
      email: "customer@example.com",
      isAdmin: false,
      adminRole: null,
    });

    const { POST: createBook } = await import("@/app/api/admin/books/route");
    const { PATCH: updateOrder } = await import("@/app/api/admin/orders/[id]/route");
    const { PATCH: updateReturn } = await import("@/app/api/admin/returns/route");
    const { PATCH: updateInquiry } = await import("@/app/api/admin/inquiries/route");
    const { PUT: updateSettings } = await import("@/app/api/admin/settings/route");

    const headers = {
      origin: "http://localhost:3000",
      host: "localhost:3000",
      "content-type": "application/json",
    };

    const r1 = await createBook(
      new NextRequest("http://localhost:3000/api/admin/books", {
        method: "POST",
        headers,
        body: JSON.stringify({}),
      })
    );
    expect(r1.status).toBe(403);

    const r2 = await updateOrder(
      new NextRequest("http://localhost:3000/api/admin/orders/11111111-1111-1111-1111-111111111111", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ status: "confirmed" }),
      }),
      { params: Promise.resolve({ id: "11111111-1111-1111-1111-111111111111" }) }
    );
    expect(r2.status).toBe(403);

    const r3 = await updateReturn(
      new NextRequest("http://localhost:3000/api/admin/returns", {
        method: "PATCH",
        headers,
        body: JSON.stringify({}),
      })
    );
    expect(r3.status).toBe(403);

    const r4 = await updateInquiry(
      new NextRequest("http://localhost:3000/api/admin/inquiries", {
        method: "PATCH",
        headers,
        body: JSON.stringify({}),
      })
    );
    expect(r4.status).toBe(403);

    const r5 = await updateSettings(
      new NextRequest("http://localhost:3000/api/admin/settings", {
        method: "PUT",
        headers,
        body: JSON.stringify({}),
      })
    );
    expect(r5.status).toBe(403);
  });

  it("rejects spoofed files failing magic-byte verification on admin upload", async () => {
    mockGetAuthSession.mockResolvedValue({
      userId: "admin-1",
      email: "admin@example.com",
      isAdmin: true,
      adminRole: "super_admin",
    });

    const { POST: upload } = await import("@/app/api/admin/upload/route");
    const fakePdf = new File(["<html><script>alert(1)</script></html>"], "evil.pdf", {
      type: "application/pdf",
    });
    const fd = new FormData();
    fd.append("file", fakePdf);
    fd.append("kind", "sample-pdf");

    const res = await upload(
      new NextRequest("http://localhost:3000/api/admin/upload", {
        method: "POST",
        headers: { origin: "http://localhost:3000", host: "localhost:3000" },
        body: fd,
      })
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("do not match");
  });

  it("fails closed on Shiprocket webhook when secret is missing or invalid", async () => {
    const { POST: shiprocketWebhook } = await import(
      "@/app/api/webhooks/shiprocket/route"
    );

    delete process.env.SHIPROCKET_WEBHOOK_SECRET;
    const resUnset = await shiprocketWebhook(
      new NextRequest("http://localhost:3000/api/webhooks/shiprocket", {
        method: "POST",
        body: JSON.stringify({ awb: "AWB123", current_status: "Delivered" }),
      })
    );
    expect(resUnset.status).toBe(503);

    process.env.SHIPROCKET_WEBHOOK_SECRET = "sr_secret_abc";
    const resWrong = await shiprocketWebhook(
      new NextRequest("http://localhost:3000/api/webhooks/shiprocket", {
        method: "POST",
        headers: { "x-api-key": "wrong" },
        body: JSON.stringify({ awb: "AWB123", current_status: "Delivered" }),
      })
    );
    expect(resWrong.status).toBe(401);
  });

  it("rejects unsafe tracking_url schemes on manual shipment creation", async () => {
    mockGetAuthSession.mockResolvedValue({
      userId: "admin-1",
      email: "admin@example.com",
      isAdmin: true,
      adminRole: "super_admin",
    });

    const { POST: createShipment } = await import("@/app/api/admin/shipments/route");

    for (const badTrackingUrl of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "//evil.example.com/track",
      "/relative/path",
    ]) {
      const res = await createShipment(
        new NextRequest("http://localhost:3000/api/admin/shipments", {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            host: "localhost:3000",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            order_id: "11111111-1111-4111-8111-111111111111",
            mode: "manual",
            courier_name: "Blue Dart",
            awb_number: "BD123456",
            tracking_url: badTrackingUrl,
          }),
        })
      );
      expect(res.status).toBe(400);
    }
    expect(mockAdminFrom).not.toHaveBeenCalled();
  });

  it("restricts customer invoice downloads to their own paid orders", async () => {
    const orderId = "11111111-1111-4111-8111-111111111111";
    const baseOrder = {
      id: orderId,
      order_number: "TP-1001",
      user_id: "cust-1",
      status: "new_order",
      payment_status: "pending",
      subtotal: 299,
      discount_amount: 0,
      shipping_charges: 50,
      tax_amount: 0,
      total_amount: 349,
      coupon_id: null,
      shipping_address_snapshot: {
        full_name: "Aarav Deshmukh",
        phone: "9876543210",
        email: "aarav@example.com",
        address_line1: "12 Sadashiv Peth",
        city: "Pune",
        state: "Maharashtra",
        pin_code: "411030",
      },
      customer_notes: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      order_items: [
        {
          id: "22222222-2222-2222-2222-222222222222",
          order_id: orderId,
          book_id: "33333333-3333-3333-3333-333333333333",
          combo_id: null,
          title_snapshot: "Padartha Vigyan Navigator",
          unit_price: 299,
          quantity: 1,
          weight_grams_snapshot: 450,
          line_total: 299,
        },
      ],
    };

    const { GET: getInvoice } = await import("@/app/api/orders/[id]/invoice/route");

    // 1. Customer owns unpaid ("pending", "failed", "refunded") order -> 403
    mockGetAuthSession.mockResolvedValue({
      userId: "cust-1",
      email: "cust1@example.com",
      isAdmin: false,
      adminRole: null,
    });

    for (const paymentStatus of ["pending", "failed", "refunded"] as const) {
      mockAdminFrom.mockReturnValue({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { ...baseOrder, payment_status: paymentStatus },
              error: null,
            }),
          }),
        }),
      });
      const resUnpaid = await getInvoice(
        new NextRequest(`http://localhost:3000/api/orders/${orderId}/invoice`),
        { params: Promise.resolve({ id: orderId }) }
      );
      expect(resUnpaid.status).toBe(403);
    }

    // 2. Different customer on paid order -> 403 (BOLA check)
    mockGetAuthSession.mockResolvedValue({
      userId: "cust-2",
      email: "cust2@example.com",
      isAdmin: false,
      adminRole: null,
    });
    mockAdminFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { ...baseOrder, payment_status: "paid", status: "confirmed" },
            error: null,
          }),
        }),
      }),
    });
    const resOtherUser = await getInvoice(
      new NextRequest(`http://localhost:3000/api/orders/${orderId}/invoice`),
      { params: Promise.resolve({ id: orderId }) }
    );
    expect(resOtherUser.status).toBe(403);

    // 3. Owning customer on paid order -> 200 PDF
    mockGetAuthSession.mockResolvedValue({
      userId: "cust-1",
      email: "cust1@example.com",
      isAdmin: false,
      adminRole: null,
    });
    const resPaid = await getInvoice(
      new NextRequest(`http://localhost:3000/api/orders/${orderId}/invoice`),
      { params: Promise.resolve({ id: orderId }) }
    );
    expect(resPaid.status).toBe(200);
    expect(resPaid.headers.get("content-type")).toBe("application/pdf");

    // 4. Admin retains access even when payment_status is non-paid
    mockGetAuthSession.mockResolvedValue({
      userId: "admin-1",
      email: "admin@example.com",
      isAdmin: true,
      adminRole: "super_admin",
    });
    mockAdminFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { ...baseOrder, payment_status: "pending" },
            error: null,
          }),
        }),
      }),
    });
    const resAdmin = await getInvoice(
      new NextRequest(`http://localhost:3000/api/orders/${orderId}/invoice`),
      { params: Promise.resolve({ id: orderId }) }
    );
    expect(resAdmin.status).toBe(200);
    expect(resAdmin.headers.get("content-type")).toBe("application/pdf");
  });
});
