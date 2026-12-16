import { NextRequest, NextResponse } from "next/server";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { checkDistributedRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  const rl = await checkDistributedRateLimit(`track:${getClientIp(request)}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many tracking requests. Please wait a minute." },
      { status: 429 }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Tracking service not configured yet." },
      { status: 503 }
    );
  }

  const url = new URL(request.url);
  const orderNumber = url.searchParams.get("order_number")?.trim().toUpperCase();
  const contact = url.searchParams.get("contact")?.trim().toLowerCase();

  if (!orderNumber || !contact) {
    return NextResponse.json(
      { error: "Order number and email or mobile number are required." },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  const { data: order, error } = await admin
    .from("orders")
    .select(
      `
      id,
      order_number,
      status,
      payment_status,
      total_amount,
      created_at,
      shipping_address_snapshot,
      shipments(*),
      order_status_history(*)
    `
    )
    .eq("order_number", orderNumber)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const addr = order.shipping_address_snapshot as {
    email?: string;
    phone?: string;
    city?: string;
    state?: string;
  };

  const normalizePhone10 = (value: string | undefined) => {
    const digits = (value ?? "").replace(/\D/g, "");
    return digits.length >= 10 ? digits.slice(-10) : digits;
  };

  const contactPhone = normalizePhone10(contact);
  const savedPhone = normalizePhone10(addr?.phone);

  const emailMatches = addr?.email?.toLowerCase() === contact;
  const phoneMatches = Boolean(contactPhone && savedPhone && contactPhone === savedPhone);

  if (!emailMatches && !phoneMatches) {
    return NextResponse.json(
      { error: "Order number and contact details do not match." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    order: {
      order_number: order.order_number,
      status: order.status,
      payment_status: order.payment_status,
      total_amount: order.total_amount,
      created_at: order.created_at,
      destination: `${addr?.city || ""}, ${addr?.state || ""}`,
      shipment: Array.isArray(order.shipments)
        ? order.shipments[0] ?? null
        : order.shipments,
      history: order.order_status_history ?? [],
    },
  });
}
