import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: (...args: unknown[]) => mockFrom(...args),
    rpc: (...args: unknown[]) => mockRpc(...args),
  }),
}));

describe("Email Retries, Deduplication & Delivery Templates", () => {
  const origResend = process.env.RESEND_API_KEY;
  const origSupaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const origSupaAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const origSupaSrv = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RESEND_API_KEY = "re_test_123";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
  });

  afterEach(() => {
    process.env.RESEND_API_KEY = origResend;
    process.env.NEXT_PUBLIC_SUPABASE_URL = origSupaUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = origSupaAnon;
    process.env.SUPABASE_SERVICE_ROLE_KEY = origSupaSrv;
    vi.unstubAllGlobals();
  });

  it("retries transient 503 responses and succeeds on subsequent attempt", async () => {
    let attempts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        attempts += 1;
        if (attempts < 2) {
          return new Response("Service Unavailable", { status: 503 });
        }
        return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
      })
    );

    mockFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null }) }),
      }),
      insert: () => ({
        select: () => ({
          maybeSingle: async () => ({ data: { id: "log-1" }, error: null }),
        }),
      }),
      update: () => ({ eq: async () => ({ error: null }) }),
    }));

    const { sendTransactionalEmail } = await import("@/lib/email");
    const ok = await sendTransactionalEmail({
      to: "student@example.com",
      subject: "Order Confirmed",
      html: "<p>Test</p>",
      idempotencyKey: "order_confirm:111",
    });

    expect(ok).toBe(true);
    expect(attempts).toBe(2);
  });

  it("prevents duplicate emails when idempotency key is already marked sent", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    mockFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { id: "log-existing", status: "sent" },
          }),
        }),
      }),
    }));

    const { sendOrderConfirmationEmail } = await import("@/lib/email");
    const ok = await sendOrderConfirmationEmail({
      to: "student@example.com",
      customerName: "Aarav",
      orderNumber: "ORD0001",
      totalAmount: 500,
      appUrl: "https://trimitrapublication.in",
      orderId: "ord-dup-1",
    });

    expect(ok).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends tailored delivery notification email when statusCode is delivered", async () => {
    let sentSubject = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}"));
        sentSubject = body.subject;
        return new Response(JSON.stringify({ id: "email_deliv" }), { status: 200 });
      })
    );

    mockFrom.mockImplementation(() => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null }) }),
      }),
      insert: () => ({
        select: () => ({
          maybeSingle: async () => ({ data: { id: "log-2" }, error: null }),
        }),
      }),
      update: () => ({ eq: async () => ({ error: null }) }),
    }));

    const { sendShippingUpdateEmail } = await import("@/lib/email");
    const ok = await sendShippingUpdateEmail({
      to: "student@example.com",
      customerName: "Priya",
      orderNumber: "ORD0009",
      statusLabel: "Delivered",
      orderId: "ord-deliv-1",
      statusCode: "delivered",
    });

    expect(ok).toBe(true);
    expect(sentSubject).toContain("Delivered");
    expect(sentSubject).toContain("ORD0009");
  });
});

describe("Cron Reservation Cleanup Endpoint", () => {
  const origCron = process.env.CRON_SECRET;

  afterEach(() => {
    process.env.CRON_SECRET = origCron;
  });

  it("enforces Bearer CRON_SECRET and invokes release_expired_reservations RPC", async () => {
    const { GET } = await import("@/app/api/cron/release-reservations/route");

    delete process.env.CRON_SECRET;
    const unconf = await GET(
      new NextRequest("http://localhost:3000/api/cron/release-reservations")
    );
    expect(unconf.status).toBe(503);

    process.env.CRON_SECRET = "cron_secret_xyz";
    const unauth = await GET(
      new NextRequest("http://localhost:3000/api/cron/release-reservations", {
        headers: { authorization: "Bearer wrong" },
      })
    );
    expect(unauth.status).toBe(401);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    mockRpc.mockResolvedValue({ data: 3, error: null });

    const okRes = await GET(
      new NextRequest("http://localhost:3000/api/cron/release-reservations", {
        headers: { authorization: "Bearer cron_secret_xyz" },
      })
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true, released: 3 });
  });
});
