import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

describe("Batch 3 — F-02 Seeded Book Editing & URL Validation", () => {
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

  it("allows editing seeded books with /images/books/*.jpg paths, Supabase Storage URLs, multiple covers, and sample_pdf_url while rejecting unsafe URLs", async () => {
    const bookId = "11111111-1111-4111-8111-111111111111";
    let storedBook: Record<string, unknown> = {
      id: bookId,
      title: "Padartha Vigyan Navigator",
      mrp: 399,
      selling_price: 299,
    };
    let storedImages: Array<{ image_url: string; is_primary: boolean }> = [];

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "books") {
        return {
          update: (payload: Record<string, unknown>) => ({
            eq: () => ({
              select: () => ({
                single: async () => {
                  storedBook = { ...storedBook, ...payload };
                  return { data: storedBook, error: null };
                },
              }),
            }),
          }),
        };
      }
      if (table === "inventory") {
        return {
          upsert: async () => ({ error: null }),
        };
      }
      if (table === "book_images") {
        return {
          delete: () => ({
            eq: async () => {
              storedImages = [];
              return { error: null };
            },
          }),
          insert: async (rows: Array<{ image_url: string; is_primary: boolean }>) => {
            storedImages = rows;
            return { error: null };
          },
        };
      }
      return {};
    });

    const { PATCH: updateBook } = await import("@/app/api/admin/books/[id]/route");
    const makePatchReq = (body: Record<string, unknown>) =>
      updateBook(
        new NextRequest(`http://localhost:3000/api/admin/books/${bookId}`, {
          method: "PATCH",
          headers: {
            origin: "http://localhost:3000",
            host: "localhost:3000",
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ id: bookId }) }
      );

    // 1. Seeded book with relative /images/books/*.jpg + updated details
    const resSeeded = await makePatchReq({
      title: "Padartha Vigyan Navigator (Updated)",
      author_name: "Dr. Trimitra Team",
      description: "Updated NCISM BAMS 1st year medical textbook description.",
      language: "Marathi Medium",
      page_count: 260,
      mrp: 399,
      selling_price: 299,
      available_stock: 40,
      weight_grams: 450,
      sample_pdf_url: "/samples/padartha-vigyan.pdf",
      cover_images: [
        { image_url: "/images/books/padartha-vigyan.jpg", is_primary: true },
      ],
    });
    expect(resSeeded.status).toBe(200);
    expect(storedBook.title).toBe("Padartha Vigyan Navigator (Updated)");
    expect(storedImages[0].image_url).toBe("/images/books/padartha-vigyan.jpg");

    // 2. Book with multiple covers (Supabase Storage HTTPS + relative path) + HTTPS sample_pdf_url
    const resMulti = await makePatchReq({
      title: "Sanskrit Navigator",
      author_name: "Dr. Trimitra Team",
      description: "Comprehensive Sanskrit textbook for BAMS 1st year students.",
      language: "Marathi Medium",
      page_count: 240,
      mrp: 399,
      selling_price: 299,
      available_stock: 30,
      weight_grams: 420,
      sample_pdf_url:
        "https://bcthoibrfalumodjqyck.supabase.co/storage/v1/object/public/sample-pdfs/sanskrit.pdf",
      cover_images: [
        {
          image_url:
            "https://bcthoibrfalumodjqyck.supabase.co/storage/v1/object/public/book-covers/sanskrit-1.jpg",
          is_primary: true,
        },
        {
          image_url: "/images/books/sanskrit.jpg",
          is_primary: false,
        },
      ],
    });
    expect(resMulti.status).toBe(200);
    expect(storedImages).toHaveLength(2);

    // 3. Unsafe javascript: URL still blocked (400)
    const resBad = await makePatchReq({
      title: "Unsafe Test",
      author_name: "Dr. Trimitra Team",
      description: "Attempt with dangerous javascript scheme.",
      language: "English",
      page_count: 200,
      mrp: 399,
      selling_price: 299,
      available_stock: 10,
      weight_grams: 400,
      sample_pdf_url: "javascript:alert(1)",
      cover_images: [{ image_url: "/images/books/padartha-vigyan.jpg", is_primary: true }],
    });
    expect(resBad.status).toBe(400);
  });
});
