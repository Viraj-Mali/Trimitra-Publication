import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseAdminConfigured } from "@/lib/env";
import {
  checkDistributedRateLimit,
  checkRateLimit,
  getClientIp,
} from "@/lib/security/rate-limit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const syncRequestSchema = z.object({
  items: z
    .array(
      z.object({
        type: z.enum(["book", "combo"]),
        id: z.string().uuid(),
      })
    )
    .max(50),
});

export interface SyncedCartItem {
  type: "book" | "combo";
  id: string;
  available: boolean;
  title?: string;
  slug?: string;
  price?: number;
  mrp?: number;
  weight_grams?: number;
  max_stock: number;
  image_url?: string | null;
}

export async function POST(request: NextRequest) {
  const rlKey = `cart-sync:${getClientIp(request)}`;
  let rl;
  try {
    rl = await checkDistributedRateLimit(rlKey, 60, 60_000);
  } catch {
    rl = checkRateLimit(rlKey, 60, 60_000);
  }
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many cart sync requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = syncRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cart items" }, { status: 400 });
  }

  if (parsed.data.items.length === 0) {
    return NextResponse.json({ items: [] });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Catalog unavailable" }, { status: 503 });
  }

  const admin = createAdminSupabaseClient();
  const bookIds = Array.from(
    new Set(parsed.data.items.filter((i) => i.type === "book").map((i) => i.id))
  );
  const comboIds = Array.from(
    new Set(parsed.data.items.filter((i) => i.type === "combo").map((i) => i.id))
  );

  const [booksRes, combosRes] = await Promise.all([
    bookIds.length > 0
      ? admin
          .from("books")
          .select(
            "id, title, slug, selling_price, mrp, weight_grams, is_active, inventory(available_stock, reserved_stock), book_images(image_url, is_primary)"
          )
          .in("id", bookIds)
      : Promise.resolve({ data: [], error: null }),
    comboIds.length > 0
      ? admin
          .from("combos")
          .select(
            "id, title, slug, combo_price, is_active, image_url, combo_items(quantity, book:books(weight_grams, mrp, is_active, inventory(available_stock, reserved_stock)))"
          )
          .in("id", comboIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (booksRes.error || combosRes.error) {
    return NextResponse.json(
      { error: "Failed to synchronize catalog pricing" },
      { status: 500 }
    );
  }

  const bookMap = new Map(
    (booksRes.data ?? []).map((b: Record<string, unknown>) => [b.id as string, b])
  );
  const comboMap = new Map(
    (combosRes.data ?? []).map((c: Record<string, unknown>) => [c.id as string, c])
  );

  const synced: SyncedCartItem[] = parsed.data.items.map((reqItem) => {
    if (reqItem.type === "book") {
      const book = bookMap.get(reqItem.id) as
        | {
            id: string;
            title: string;
            slug: string;
            selling_price: number;
            mrp: number;
            weight_grams: number;
            is_active: boolean;
            inventory?:
              | { available_stock: number; reserved_stock: number }
              | Array<{ available_stock: number; reserved_stock: number }>;
            book_images?: Array<{ image_url: string; is_primary: boolean }>;
          }
        | undefined;

      if (!book || !book.is_active) {
        return { type: "book", id: reqItem.id, available: false, max_stock: 0 };
      }

      const inv = Array.isArray(book.inventory) ? book.inventory[0] : book.inventory;
      const maxStock = Math.max(
        0,
        Number(inv?.available_stock ?? 0) - Number(inv?.reserved_stock ?? 0)
      );
      const primaryImg =
        book.book_images?.find((img) => img.is_primary)?.image_url ??
        book.book_images?.[0]?.image_url ??
        null;

      return {
        type: "book",
        id: book.id,
        available: maxStock > 0,
        title: book.title,
        slug: book.slug,
        price: Number(book.selling_price),
        mrp: Number(book.mrp),
        weight_grams: Number(book.weight_grams || 400),
        max_stock: maxStock,
        image_url: primaryImg,
      };
    }

    const combo = comboMap.get(reqItem.id) as
      | {
          id: string;
          title: string;
          slug: string;
          combo_price: number;
          is_active: boolean;
          image_url: string | null;
          combo_items?: Array<{
            quantity: number;
            book?:
              | {
                  weight_grams: number;
                  mrp: number;
                  is_active: boolean;
                  inventory?:
                    | { available_stock: number; reserved_stock: number }
                    | Array<{ available_stock: number; reserved_stock: number }>;
                }
              | Array<{
                  weight_grams: number;
                  mrp: number;
                  is_active: boolean;
                  inventory?:
                    | { available_stock: number; reserved_stock: number }
                    | Array<{ available_stock: number; reserved_stock: number }>;
                }>;
          }>;
        }
      | undefined;

    if (!combo || !combo.is_active) {
      return { type: "combo", id: reqItem.id, available: false, max_stock: 0 };
    }

    const comboItems = combo.combo_items ?? [];
    let minSets = comboItems.length > 0 ? Infinity : 0;
    let totalWeight = 0;
    let totalMrp = 0;

    for (const ci of comboItems) {
      const b = Array.isArray(ci.book) ? ci.book[0] : ci.book;
      if (!b || !b.is_active) {
        minSets = 0;
        break;
      }
      const inv = Array.isArray(b.inventory) ? b.inventory[0] : b.inventory;
      const avail = Math.max(
        0,
        Number(inv?.available_stock ?? 0) - Number(inv?.reserved_stock ?? 0)
      );
      const qtyPerSet = Math.max(1, Number(ci.quantity || 1));
      minSets = Math.min(minSets, Math.floor(avail / qtyPerSet));
      totalWeight += Number(b.weight_grams || 400) * qtyPerSet;
      totalMrp += Number(b.mrp || 0) * qtyPerSet;
    }

    const maxStock = Number.isFinite(minSets) ? Math.max(0, minSets) : 0;

    return {
      type: "combo",
      id: combo.id,
      available: maxStock > 0,
      title: `${combo.title} (Combo)`,
      slug: combo.slug,
      price: Number(combo.combo_price),
      mrp: Math.max(Number(combo.combo_price), totalMrp),
      weight_grams: Math.max(100, totalWeight),
      max_stock: maxStock,
      image_url: combo.image_url,
    };
  });

  return NextResponse.json({ items: synced });
}
