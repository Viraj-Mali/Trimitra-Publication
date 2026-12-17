import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth/session";
import { computeOrderTotals, evaluateCouponDiscount } from "@/lib/commerce/pricing";
import { getSiteSettings } from "@/lib/data/storefront";
import {
  getServerEnv,
  isCommercialCheckoutEnabled,
  isRazorpayConfigured,
  isSupabaseAdminConfigured,
} from "@/lib/env";
import { createRazorpayOrder, RazorpayGatewayError } from "@/lib/razorpay";
import { verifySameOrigin } from "@/lib/security/csrf";
import { checkDistributedRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { calculateShippingQuote } from "@/lib/shiprocket";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/utils/logger";
import { createOrderSchema } from "@/lib/validations/schemas";
import type { Coupon } from "@/types/database";

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const session = await getAuthSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please log in to place your order." },
      { status: 401 }
    );
  }

  if (!isCommercialCheckoutEnabled()) {
    return NextResponse.json(
      {
        error:
          "Online checkout is temporarily unavailable while the store is in Test Mode. Please order via WhatsApp or the Contact page.",
        code: "LIVE_PAYMENTS_UNAVAILABLE",
      },
      { status: 503 }
    );
  }

  const rl = await checkDistributedRateLimit(
    `checkout:${session.userId}:${getClientIp(request)}`,
    10,
    60_000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many checkout attempts. Please wait a minute." },
      { status: 429 }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Server database credentials are not configured." },
      { status: 503 }
    );
  }

  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      {
        error:
          "Razorpay payment gateway is not configured yet. Please add NEXT_PUBLIC_RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in environment settings.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid checkout details" },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  const settings = await getSiteSettings();

  // Release any expired stock reservations first so abandoned checkouts do not block stock
  await admin.rpc("release_expired_reservations");

  // 1. Re-fetch authoritative prices, weights, and unreserved stock from DB
  const resolvedItems: Array<{
    book_id: string | null;
    combo_id: string | null;
    title_snapshot: string;
    unit_price: number;
    quantity: number;
    weight_grams_snapshot: number;
    line_total: number;
  }> = [];

  const requiredBookStock = new Map<string, number>();

  for (const reqItem of parsed.data.items) {
    if (reqItem.type === "book") {
      const { data: book } = await admin
        .from("books")
        .select(
          "id, title, selling_price, weight_grams, is_active, inventory(available_stock, reserved_stock)"
        )
        .eq("id", reqItem.id)
        .eq("is_active", true)
        .maybeSingle();

      if (!book) {
        return NextResponse.json(
          { error: "One of the selected books is no longer available." },
          { status: 400 }
        );
      }

      const inv = Array.isArray(book.inventory) ? book.inventory[0] : book.inventory;
      const available = Math.max(
        0,
        Number(inv?.available_stock ?? 0) - Number(inv?.reserved_stock ?? 0)
      );
      const prevNeed = requiredBookStock.get(book.id) ?? 0;
      if (prevNeed + reqItem.quantity > available) {
        return NextResponse.json(
          { error: `Insufficient stock for "${book.title}". Available: ${available}` },
          { status: 409 }
        );
      }
      requiredBookStock.set(book.id, prevNeed + reqItem.quantity);

      const unitPrice = Number(book.selling_price);
      resolvedItems.push({
        book_id: book.id,
        combo_id: null,
        title_snapshot: book.title,
        unit_price: unitPrice,
        quantity: reqItem.quantity,
        weight_grams_snapshot: Number(book.weight_grams || 400),
        line_total: Math.round(unitPrice * reqItem.quantity * 100) / 100,
      });
    } else {
      const { data: combo } = await admin
        .from("combos")
        .select(
          "id, title, combo_price, is_active, combo_items(book_id, quantity, book:books(id, title, weight_grams, inventory(available_stock, reserved_stock)))"
        )
        .eq("id", reqItem.id)
        .eq("is_active", true)
        .maybeSingle();

      if (!combo) {
        return NextResponse.json(
          { error: "Selected combo offer is no longer available." },
          { status: 400 }
        );
      }

      let comboWeight = 0;
      const comboItems = (combo.combo_items ?? []) as unknown as Array<{
        book_id: string;
        quantity: number;
        book: {
          id: string;
          title: string;
          weight_grams: number;
          inventory:
            | { available_stock: number; reserved_stock: number }
            | Array<{ available_stock: number; reserved_stock: number }>;
        } | null;
      }>;

      for (const ci of comboItems) {
        if (!ci.book) continue;
        const inv = Array.isArray(ci.book.inventory)
          ? ci.book.inventory[0]
          : ci.book.inventory;
        const available = Math.max(
          0,
          Number(inv?.available_stock ?? 0) - Number(inv?.reserved_stock ?? 0)
        );
        const need = ci.quantity * reqItem.quantity;
        const prevNeed = requiredBookStock.get(ci.book_id) ?? 0;
        if (prevNeed + need > available) {
          return NextResponse.json(
            {
              error: `Insufficient stock for "${ci.book.title}" inside combo "${combo.title}".`,
            },
            { status: 409 }
          );
        }
        requiredBookStock.set(ci.book_id, prevNeed + need);
        comboWeight += Number(ci.book.weight_grams || 400) * ci.quantity;
      }

      const unitPrice = Number(combo.combo_price);
      resolvedItems.push({
        book_id: null,
        combo_id: combo.id,
        title_snapshot: `${combo.title} (Combo)`,
        unit_price: unitPrice,
        quantity: reqItem.quantity,
        weight_grams_snapshot: Math.max(100, comboWeight),
        line_total: Math.round(unitPrice * reqItem.quantity * 100) / 100,
      });
    }
  }

  const subtotal = resolvedItems.reduce((sum, item) => sum + item.line_total, 0);
  const totalWeightGrams = resolvedItems.reduce(
    (sum, item) => sum + item.weight_grams_snapshot * item.quantity,
    0
  );

  // 2. Evaluate coupon if supplied
  let discountAmount = 0;
  let couponId: string | null = null;
  if (parsed.data.coupon_code?.trim()) {
    const { data: coupon } = await admin
      .from("coupons")
      .select("*")
      .eq("code", parsed.data.coupon_code.trim().toUpperCase())
      .maybeSingle();

    if (!coupon) {
      return NextResponse.json({ error: "Invalid coupon code." }, { status: 400 });
    }
    const evalResult = evaluateCouponDiscount(coupon as Coupon, subtotal);
    if (!evalResult.valid) {
      return NextResponse.json(
        { error: evalResult.reason || "Coupon cannot be applied." },
        { status: 400 }
      );
    }
    discountAmount = evalResult.discountAmount;
    couponId = coupon.id;
  }

  // 3. Calculate shipping & tax
  const quote = await calculateShippingQuote({
    deliveryPincode: parsed.data.address.pin_code,
    totalWeightGrams,
    subtotal: Math.max(0, subtotal - discountAmount),
    settings,
  });

  if (!quote.serviceable) {
    return NextResponse.json(
      { error: "Sorry, courier delivery is not serviceable for this PIN code." },
      { status: 400 }
    );
  }

  const totals = computeOrderTotals({
    subtotal,
    discountAmount,
    shippingCharges: quote.shippingCharges,
    gstRatePercent: settings.gst_rate_percent,
  });

  // 4. Optionally save address to user's account
  const cleanAddress = {
    full_name: sanitizePlainText(parsed.data.address.full_name, 100),
    phone: parsed.data.address.phone,
    email: parsed.data.address.email.toLowerCase(),
    address_line1: sanitizePlainText(parsed.data.address.address_line1, 250),
    address_line2: parsed.data.address.address_line2
      ? sanitizePlainText(parsed.data.address.address_line2, 200)
      : null,
    city: sanitizePlainText(parsed.data.address.city, 100),
    state: sanitizePlainText(parsed.data.address.state, 100),
    pin_code: parsed.data.address.pin_code,
  };

  if (parsed.data.save_address) {
    await admin.from("addresses").insert({
      user_id: session.userId,
      ...cleanAddress,
      is_default: false,
    });
  }

  // 5. Insert pending order & order items
  const { data: order, error: orderErr } = await admin
    .from("orders")
    .insert({
      user_id: session.userId,
      status: "new_order",
      payment_status: "pending",
      subtotal: totals.subtotal,
      discount_amount: totals.discountAmount,
      shipping_charges: totals.shippingCharges,
      tax_amount: totals.taxAmount,
      total_amount: totals.totalAmount,
      coupon_id: couponId,
      shipping_address_snapshot: cleanAddress,
      customer_notes: parsed.data.customer_notes
        ? sanitizePlainText(parsed.data.customer_notes, 500)
        : null,
    })
    .select("id, order_number, total_amount")
    .single();

  if (orderErr || !order) {
    logEvent("error", "checkout.order_insert_failed", { error: orderErr?.message });
    return NextResponse.json({ error: "Failed to create order." }, { status: 500 });
  }

  const { error: itemsErr } = await admin.from("order_items").insert(
    resolvedItems.map((item) => ({
      order_id: order.id,
      ...item,
    }))
  );

  if (itemsErr) {
    await admin.from("orders").delete().eq("id", order.id);
    return NextResponse.json({ error: "Failed to record order items." }, { status: 500 });
  }

  // 6. Atomically reserve inventory BEFORE invoking Razorpay so concurrent buyers cannot oversell
  const { error: reserveErr } = await admin.rpc("reserve_stock_for_order", {
    p_order_id: order.id,
    p_ttl_minutes: 15,
  });

  if (reserveErr) {
    await admin.from("orders").delete().eq("id", order.id);
    const isCouponConflict = /coupon/i.test(reserveErr.message || "");
    return NextResponse.json(
      {
        error: isCouponConflict
          ? "This coupon has reached its usage limit or is no longer valid."
          : "Another customer just reserved the last available copy. Please review your cart.",
      },
      { status: 409 }
    );
  }

  // 7. Create Razorpay Order
  try {
    const rzpOrder = await createRazorpayOrder({
      amountInRupees: Number(order.total_amount),
      receipt: order.order_number,
      notes: {
        order_id: order.id,
        order_number: order.order_number,
        user_id: session.userId,
      },
    });

    await admin.from("payments").insert({
      order_id: order.id,
      gateway: "razorpay",
      razorpay_order_id: rzpOrder.id,
      amount: Number(order.total_amount),
      currency: "INR",
      status: "pending",
    });

    const { razorpayKeyId } = getServerEnv();

    return NextResponse.json({
      order_id: order.id,
      order_number: order.order_number,
      razorpay_order_id: rzpOrder.id,
      razorpay_key_id: razorpayKeyId,
      amount_paise: rzpOrder.amount,
      currency: rzpOrder.currency,
      totals,
    });
  } catch (err) {
    logEvent("error", "checkout.razorpay_create_failed", {
      orderId: order.id,
      error: err instanceof Error ? err.message : "unknown",
    });
    await admin.rpc("release_order_reservation", {
      p_order_id: order.id,
      p_mark_failed: true,
    });

    const status = err instanceof RazorpayGatewayError ? err.statusCode : 500;
    return NextResponse.json(
      { error: "Payment gateway initialization failed. Please try again." },
      { status }
    );
  }
}
