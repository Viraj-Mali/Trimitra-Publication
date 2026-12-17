import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthSession } from "@/lib/auth/session";
import { sendShippingUpdateEmail } from "@/lib/email";
import { isShiprocketConfigured, isSupabaseAdminConfigured } from "@/lib/env";
import { verifySameOrigin } from "@/lib/security/csrf";
import { isSafeHttpUrl, sanitizePlainText } from "@/lib/security/sanitize";
import { bookShiprocketCourier } from "@/lib/shiprocket";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Order } from "@/types/database";

const shipmentActionSchema = z.object({
  order_id: z.string().uuid(),
  mode: z.enum(["shiprocket", "manual"]).default("shiprocket"),
  courier_name: z.string().trim().max(100).optional(),
  awb_number: z.string().trim().max(100).optional(),
  tracking_url: z
    .string()
    .trim()
    .refine((val) => val === "" || isSafeHttpUrl(val), {
      message: "Tracking URL must be a valid http(s) URL",
    })
    .optional()
    .or(z.literal("")),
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

  const parsed = shipmentActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid shipment request" },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  const { data: order, error } = await admin
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", parsed.data.order_id)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  let shipmentPayload: {
    order_id: string;
    provider: string;
    shiprocket_order_id?: string | null;
    shiprocket_shipment_id?: string | null;
    courier_name?: string | null;
    awb_number?: string | null;
    tracking_url?: string | null;
    shipping_label_url?: string | null;
    delivery_status: string;
    shipped_at: string;
  };

  if (parsed.data.mode === "shiprocket") {
    if (!isShiprocketConfigured()) {
      return NextResponse.json(
        {
          error:
            "Shiprocket credentials are not configured. Add SHIPROCKET_API_EMAIL and SHIPROCKET_API_PASSWORD, or record a manual AWB dispatch below.",
        },
        { status: 503 }
      );
    }
    try {
      const sr = await bookShiprocketCourier(order as Order);
      shipmentPayload = {
        order_id: order.id,
        provider: "shiprocket",
        shiprocket_order_id: sr.shiprocketOrderId,
        shiprocket_shipment_id: sr.shiprocketShipmentId,
        courier_name: sr.courierName,
        awb_number: sr.awbNumber,
        tracking_url: isSafeHttpUrl(sr.trackingUrl) ? sr.trackingUrl : null,
        shipping_label_url: isSafeHttpUrl(sr.shippingLabelUrl) ? sr.shippingLabelUrl : null,
        delivery_status: "Booked / Ready to Ship",
        shipped_at: new Date().toISOString(),
      };
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Shiprocket courier booking failed.",
        },
        { status: 502 }
      );
    }
  } else {
    if (!parsed.data.awb_number || !parsed.data.courier_name) {
      return NextResponse.json(
        { error: "Courier name and AWB / tracking number are required." },
        { status: 400 }
      );
    }
    shipmentPayload = {
      order_id: order.id,
      provider: "manual_courier",
      courier_name: sanitizePlainText(parsed.data.courier_name, 100),
      awb_number: sanitizePlainText(parsed.data.awb_number, 100),
      tracking_url: parsed.data.tracking_url || null,
      delivery_status: "Dispatched",
      shipped_at: new Date().toISOString(),
    };
  }

  const { data: shipment, error: shipErr } = await admin
    .from("shipments")
    .upsert(shipmentPayload, { onConflict: "order_id" })
    .select("*")
    .single();

  if (shipErr) {
    return NextResponse.json({ error: shipErr.message }, { status: 500 });
  }

  await admin
    .from("orders")
    .update({ status: "shipped" })
    .eq("id", order.id);

  await admin.from("order_status_history").insert({
    order_id: order.id,
    status: "shipped",
    note: shipment.awb_number
      ? `Handed to ${shipment.courier_name || "courier"} (AWB: ${shipment.awb_number})`
      : "Courier booked",
    changed_by: session.userId,
  });

  const addr = order.shipping_address_snapshot as {
    email?: string;
    full_name?: string;
  };
  if (addr?.email) {
    await sendShippingUpdateEmail({
      to: addr.email,
      customerName: addr.full_name || "Customer",
      orderNumber: order.order_number,
      statusLabel: "Shipped",
      orderId: order.id,
      statusCode: "shipped",
      awbNumber: shipment.awb_number,
      trackingUrl: shipment.tracking_url,
    });
  }

  return NextResponse.json({ shipment });
}
