import { describe, expect, it } from "vitest";
import {
  addressSchema,
  bookSchema,
  contactSchema,
  registerSchema,
} from "@/lib/validations/schemas";

describe("Zod Validation Schemas", () => {
  it("validates Indian addresses and PIN codes", () => {
    const good = addressSchema.safeParse({
      full_name: "Aarav Deshmukh",
      phone: "9876543210",
      email: "aarav@example.com",
      address_line1: "12 Sadashiv Peth",
      city: "Pune",
      state: "Maharashtra",
      pin_code: "411030",
    });
    expect(good.success).toBe(true);

    const badPin = addressSchema.safeParse({
      full_name: "Aarav Deshmukh",
      phone: "9876543210",
      email: "aarav@example.com",
      address_line1: "12 Sadashiv Peth",
      city: "Pune",
      state: "Maharashtra",
      pin_code: "01234",
    });
    expect(badPin.success).toBe(false);
  });

  it("rejects books where selling price exceeds MRP", () => {
    const invalidBook = bookSchema.safeParse({
      title: "Kriya Sharir Notes",
      author_name: "Vaidya Team",
      description: "Comprehensive notes for first year BAMS students.",
      language: "English",
      page_count: 240,
      mrp: 400,
      selling_price: 450,
      available_stock: 20,
      weight_grams: 450,
    });
    expect(invalidBook.success).toBe(false);
  });

  it("rejects contact form submissions when honeypot is filled", () => {
    const bot = contactSchema.safeParse({
      name: "Spam Bot",
      email: "bot@example.com",
      subject: "Buy links",
      message: "Click here for cheap SEO services right now.",
      website: "https://spam.example",
    });
    expect(bot.success).toBe(false);
  });

  it("enforces minimum 8-character passwords on registration", () => {
    const shortPw = registerSchema.safeParse({
      fullName: "Riya Joshi",
      email: "riya@example.com",
      password: "123",
    });
    expect(shortPw.success).toBe(false);
  });

  it("allows relative and https URLs on books while rejecting dangerous URL schemes", () => {
    const validRelativeBook = bookSchema.safeParse({
      title: "Padartha Vigyan Navigator",
      author_name: "Vaidya Team",
      description: "NCISM BAMS 1st year medical textbook for Ayurvedic students.",
      language: "Marathi Medium",
      page_count: 250,
      mrp: 399,
      selling_price: 299,
      available_stock: 25,
      weight_grams: 450,
      sample_pdf_url: "/samples/padartha-vigyan.pdf",
      cover_images: [
        {
          image_url: "/images/books/padartha-vigyan.jpg",
          is_primary: true,
        },
      ],
    });
    expect(validRelativeBook.success).toBe(true);

    for (const badUrl of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "//evil.example.com/payload.pdf",
    ]) {
      const badPdf = bookSchema.safeParse({
        title: "Test Book",
        author_name: "Vaidya Team",
        description: "NCISM BAMS 1st year medical textbook for Ayurvedic students.",
        language: "English",
        page_count: 200,
        mrp: 399,
        selling_price: 299,
        available_stock: 10,
        weight_grams: 400,
        sample_pdf_url: badUrl,
      });
      expect(badPdf.success).toBe(false);

      const badCover = bookSchema.safeParse({
        title: "Test Book",
        author_name: "Vaidya Team",
        description: "NCISM BAMS 1st year medical textbook for Ayurvedic students.",
        language: "English",
        page_count: 200,
        mrp: 399,
        selling_price: 299,
        available_stock: 10,
        weight_grams: 400,
        cover_images: [{ image_url: badUrl, is_primary: true }],
      });
      expect(badCover.success).toBe(false);
    }
  });
});
