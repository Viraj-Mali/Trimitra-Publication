import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { calculateDiscountPercent, slugify } from "@/lib/utils/format";
import { bookSchema } from "@/lib/validations/schemas";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const session = await getAuthSession();
  if (!session?.isAdmin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = bookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid book details" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const baseSlug =
    (d.slug?.trim() ? slugify(d.slug) : slugify(d.title)) || `book-${Date.now()}`;
  const discountPercent = calculateDiscountPercent(d.mrp, d.selling_price);

  const admin = createAdminSupabaseClient();

  const { data: existingSlug } = await admin
    .from("books")
    .select("id")
    .eq("slug", baseSlug)
    .maybeSingle();

  const computedSlug = existingSlug
    ? `${baseSlug}-${Date.now().toString().slice(-4)}`
    : baseSlug;

  const insertPayload: Record<string, unknown> = {
    title: sanitizePlainText(d.title, 200),
    slug: computedSlug,
    author_name: sanitizePlainText(d.author_name, 120),
    description: sanitizePlainText(d.description, 5000),
    category_id: d.category_id || null,
    language: sanitizePlainText(d.language, 60),
    page_count: d.page_count,
    mrp: d.mrp,
    selling_price: d.selling_price,
    discount_percent: discountPercent,
    isbn: d.isbn ? sanitizePlainText(d.isbn, 32) : null,
    sample_pdf_url: d.sample_pdf_url || null,
    publication_date: d.publication_date || null,
    edition: d.edition ? sanitizePlainText(d.edition, 80) : "1st Edition",
    weight_grams: d.weight_grams,
    is_featured: d.is_featured,
    is_active: d.is_active,
  };

  if (d.book_code?.trim()) {
    insertPayload.book_code = sanitizePlainText(d.book_code.toUpperCase(), 24);
  }

  const { data: book, error: bookErr } = await admin
    .from("books")
    .insert(insertPayload)
    .select("*")
    .single();

  if (bookErr || !book) {
    return NextResponse.json(
      { error: bookErr?.message || "Failed to create book" },
      { status: 400 }
    );
  }

  await admin.from("inventory").insert({
    book_id: book.id,
    available_stock: d.available_stock,
    low_stock_threshold: d.low_stock_threshold,
  });

  if (d.cover_images.length > 0) {
    await admin.from("book_images").insert(
      d.cover_images.map((img, idx) => ({
        book_id: book.id,
        image_url: img.image_url,
        alt_text: img.alt_text || book.title,
        is_primary: idx === 0 ? true : img.is_primary,
        sort_order: idx,
      }))
    );
  }

  return NextResponse.json({ book }, { status: 201 });
}
