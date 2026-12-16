import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/security/csrf";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const wishlistBodySchema = z.object({
  book_id: z.string().uuid(),
});

export async function GET() {
  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("wishlists")
    .select("created_at, book:books(*, book_images(*), inventory(*))")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Failed to load wishlist" }, { status: 500 });
  }

  return NextResponse.json({ items: data ?? [] });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Please log in to save books" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = wishlistBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid book ID" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("wishlists").upsert(
    {
      user_id: session.userId,
      book_id: parsed.data.book_id,
    },
    { onConflict: "user_id,book_id" }
  );

  if (error) {
    return NextResponse.json({ error: "Could not save to wishlist" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const bookId = new URL(request.url).searchParams.get("book_id");
  if (!bookId) {
    return NextResponse.json({ error: "book_id required" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("wishlists")
    .delete()
    .eq("user_id", session.userId)
    .eq("book_id", bookId);

  if (error) {
    return NextResponse.json({ error: "Could not remove from wishlist" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
