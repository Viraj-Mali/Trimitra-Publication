import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuthSession = vi.fn();
const mockAdminClient = {
  from: vi.fn(),
  rpc: vi.fn(),
};
const mockCheckDistributedRateLimit = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthSession: () => mockGetAuthSession(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => mockAdminClient,
}));

vi.mock("@/lib/security/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/security/rate-limit")>();
  return {
    ...actual,
    checkDistributedRateLimit: (...args: unknown[]) =>
      mockCheckDistributedRateLimit(...args),
  };
});

describe("Batch 5 — F-11 Live Cart Price & Stock Synchronization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    mockCheckDistributedRateLimit.mockResolvedValue({
      allowed: true,
      remaining: 59,
      retryAfterSeconds: 0,
    });
  });

  it("synchronizes updated book/combo prices, decreased stock, inactive/removed items, and rejects malformed payloads", async () => {
    const bookActiveId = "11111111-1111-4111-8111-111111111111";
    const bookRemovedId = "22222222-2222-4222-8222-222222222222";
    const comboId = "33333333-3333-4333-8333-333333333333";

    mockAdminClient.from.mockImplementation((table: string) => {
      if (table === "books") {
        return {
          select: () => ({
            in: async () => ({
              data: [
                {
                  id: bookActiveId,
                  title: "Padartha Vigyan",
                  slug: "padartha-vigyan",
                  selling_price: 325,
                  mrp: 399,
                  weight_grams: 450,
                  is_active: true,
                  inventory: { available_stock: 5, reserved_stock: 3 },
                  book_images: [{ image_url: "/images/books/padartha-vigyan.jpg", is_primary: true }],
                },
                {
                  id: bookRemovedId,
                  title: "Discontinued Book",
                  slug: "discontinued",
                  selling_price: 299,
                  mrp: 399,
                  weight_grams: 400,
                  is_active: false,
                  inventory: { available_stock: 10, reserved_stock: 0 },
                  book_images: [],
                },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === "combos") {
        return {
          select: () => ({
            in: async () => ({
              data: [
                {
                  id: comboId,
                  title: "7-Book BAMS Set",
                  slug: "7-book-set",
                  combo_price: 1999,
                  is_active: true,
                  image_url: "/images/books/bams-first-year-combo.jpg",
                  combo_items: [
                    {
                      quantity: 1,
                      book: {
                        weight_grams: 400,
                        mrp: 399,
                        is_active: true,
                        inventory: { available_stock: 4, reserved_stock: 1 },
                      },
                    },
                  ],
                },
              ],
              error: null,
            }),
          }),
        };
      }
      return {};
    });

    const { POST: syncCart } = await import("@/app/api/cart/sync/route");

    // Malformed JSON -> 400
    const badJson = await syncCart(
      new NextRequest("http://localhost:3000/api/cart/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{bad",
      })
    );
    expect(badJson.status).toBe(400);

    // Valid multi-item sync
    const res = await syncCart(
      new NextRequest("http://localhost:3000/api/cart/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items: [
            { type: "book", id: bookActiveId },
            { type: "book", id: bookRemovedId },
            { type: "combo", id: comboId },
          ],
        }),
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      items: Array<{ id: string; available: boolean; price?: number; max_stock: number }>;
    };

    expect(json.items).toHaveLength(3);
    expect(json.items[0]).toMatchObject({
      id: bookActiveId,
      available: true,
      price: 325,
      max_stock: 2,
    });
    expect(json.items[1]).toMatchObject({
      id: bookRemovedId,
      available: false,
      max_stock: 0,
    });
    expect(json.items[2]).toMatchObject({
      id: comboId,
      available: true,
      price: 1999,
      max_stock: 3,
    });
  });
});

describe("Batch 5 — F-13 JSON Handling & Atomic Book Creation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    mockGetAuthSession.mockResolvedValue({
      userId: "admin-1",
      email: "admin@example.com",
      isAdmin: true,
      adminRole: "super_admin",
    });
  });

  it("returns 400 Invalid JSON on malformed payloads in admin/settings and admin/coupons", async () => {
    const { PUT: putSettings } = await import("@/app/api/admin/settings/route");
    const { PATCH: patchCoupon } = await import("@/app/api/admin/coupons/route");

    const r1 = await putSettings(
      new NextRequest("http://localhost:3000/api/admin/settings", {
        method: "PUT",
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "content-type": "application/json",
        },
        body: "{broken-json",
      })
    );
    expect(r1.status).toBe(400);

    const r2 = await patchCoupon(
      new NextRequest("http://localhost:3000/api/admin/coupons", {
        method: "PATCH",
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "content-type": "application/json",
        },
        body: "{broken-json",
      })
    );
    expect(r2.status).toBe(400);
  });

  it("creates books atomically via create_book_with_inventory RPC and rolls back cleanly on failure", async () => {
    mockAdminClient.from.mockImplementation((table: string) => {
      if (table === "books") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        };
      }
      return {};
    });

    const { POST: createBook } = await import("@/app/api/admin/books/route");
    const validPayload = {
      title: "Ashtanga Hridaya Navigator",
      author_name: "Dr. Trimitra Team",
      description: "Comprehensive BAMS 1st year textbook on Ashtanga Hridaya.",
      language: "Marathi Medium",
      page_count: 300,
      mrp: 399,
      selling_price: 299,
      available_stock: 25,
      weight_grams: 450,
      cover_images: [{ image_url: "/images/books/samhita-adhyayan.jpg", is_primary: true }],
    };

    const makeReq = (body: unknown) =>
      new NextRequest("http://localhost:3000/api/admin/books", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "content-type": "application/json",
        },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });

    // 1. Atomic RPC success -> 201
    mockAdminClient.rpc.mockResolvedValueOnce({
      data: { id: "44444444-4444-4444-8444-444444444444", title: validPayload.title },
      error: null,
    });
    const okRes = await createBook(makeReq(validPayload));
    expect(okRes.status).toBe(201);
    expect(mockAdminClient.rpc).toHaveBeenCalledWith(
      "create_book_with_inventory",
      expect.objectContaining({ p_available_stock: 25 })
    );

    // 2. Inventory/RPC failure -> 400 without exposing raw SQL error
    mockAdminClient.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "insert into inventory violated check constraint" },
    });
    const failRes = await createBook(makeReq(validPayload));
    expect(failRes.status).toBe(400);
    const failJson = (await failRes.json()) as { error: string };
    expect(failJson.error).not.toContain("constraint");

    // 3. Static verification of migration 008 RPC security
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/migrations/008_atomic_book_creation.sql"),
      "utf8"
    );
    expect(sql).toContain("create or replace function public.create_book_with_inventory");
    expect(sql).toContain("security definer");
    expect(sql).toContain("set search_path = public");
    expect(sql).toContain("revoke all on function public.create_book_with_inventory");
    expect(sql).toContain("grant execute on function public.create_book_with_inventory");
  });
});
