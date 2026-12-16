import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifySameOrigin } from "@/lib/security/csrf";

const mockGetAuthSession = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthSession: () => mockGetAuthSession(),
}));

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
});
