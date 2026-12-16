import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/utils/format";

const comboSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  combo_price: z.coerce.number().positive(),
  is_active: z.boolean().default(true),
  items: z
    .array(
      z.object({
        book_id: z.string().uuid(),
        quantity: z.coerce.number().int().min(1).max(20).default(1),
      })
    )
    .min(2, "Select at least 2 books for a combo offer"),
});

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

  const parsed = comboSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid combo data" },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  const slug = `${slugify(parsed.data.title)}-${Date.now().toString().slice(-4)}`;

  const { data: combo, error } = await admin
    .from("combos")
    .insert({
      title: sanitizePlainText(parsed.data.title, 160),
      slug,
      description: parsed.data.description
        ? sanitizePlainText(parsed.data.description, 1000)
        : null,
      combo_price: parsed.data.combo_price,
      is_active: parsed.data.is_active,
    })
    .select("*")
    .single();

  if (error || !combo) {
    return NextResponse.json(
      { error: error?.message || "Failed to create combo" },
      { status: 400 }
    );
  }

  await admin.from("combo_items").insert(
    parsed.data.items.map((item) => ({
      combo_id: combo.id,
      book_id: item.book_id,
      quantity: item.quantity,
    }))
  );

  return NextResponse.json({ combo }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const session = await getAuthSession();
  if (!session?.isAdmin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Combo ID required" }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { error } = await admin.from("combos").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
