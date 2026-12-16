import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { calculateDiscountPercent, slugify } from "@/lib/utils/format";
import { bookSchema } from "@/lib/validations/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid book ID" }, { status: 400 });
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
  const admin = createAdminSupabaseClient();
  const discountPercent = calculateDiscountPercent(d.mrp, d.selling_price);

  const updatePayload: Record<string, unknown> = {
    title: sanitizePlainText(d.title, 200),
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

  if (d.slug?.trim()) {
    updatePayload.slug = slugify(d.slug);
  }
  if (d.book_code?.trim()) {
    updatePayload.book_code = sanitizePlainText(d.book_code.toUpperCase(), 24);
  }

  const { data: book, error } = await admin
    .from("books")
    .update(updatePayload)
    .eq("id", id)
    .select("*")
    .single();

  if (error || !book) {
    return NextResponse.json(
      { error: error?.message || "Book update failed" },
      { status: 400 }
    );
  }

  await admin.from("inventory").upsert(
    {
      book_id: id,
      available_stock: d.available_stock,
      low_stock_threshold: d.low_stock_threshold,
    },
    { onConflict: "book_id" }
  );

  if (d.cover_images) {
    await admin.from("book_images").delete().eq("book_id", id);
    if (d.cover_images.length > 0) {
      await admin.from("book_images").insert(
        d.cover_images.map((img, idx) => ({
          book_id: id,
          image_url: img.image_url,
          alt_text: img.alt_text || book.title,
          is_primary: idx === 0 ? true : img.is_primary,
          sort_order: idx,
        }))
      );
    }
  }

  return NextResponse.json({ book });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "Invalid book ID" }, { status: 400 });
  }
  const admin = createAdminSupabaseClient();

  const { error } = await admin.from("books").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
