import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { ORDER_STATUS_LABELS } from "@/components/ui/StatusBadge";
import { sendShippingUpdateEmail } from "@/lib/email";
import { getServerEnv, isSupabaseAdminConfigured } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { OrderStatus } from "@/types/database";

function mapShiprocketStatus(srStatus: string): OrderStatus | null {
  const s = srStatus.toLowerCase();
  if (s.includes("delivered")) return "delivered";
  if (s.includes("in transit") || s.includes("out for delivery")) return "in_transit";
  if (s.includes("shipped") || s.includes("picked up")) return "shipped";
  if (s.includes("rto") || s.includes("return")) return "returned";
  if (s.includes("cancel")) return "cancelled";
  return null;
}

function verifySecretEqual(expected: string, provided: string | null): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const ORDER_STAGE_RANK: Record<OrderStatus, number> = {
  new_order: 1,
  confirmed: 2,
  processing: 3,
  shipped: 4,
  in_transit: 5,
  delivered: 6,
  returned: 7,
  cancelled: 7,
};

export async function POST(request: NextRequest) {
  const { shiprocketWebhookSecret } = getServerEnv();
  if (!shiprocketWebhookSecret) {
    return NextResponse.json(
      { error: "Shiprocket webhook secret is not configured" },
      { status: 503 }
    );
  }

  const token = request.headers.get("x-api-key");
  if (!verifySecretEqual(shiprocketWebhookSecret, token)) {
    return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  let body: {
    awb?: string;
    order_id?: string;
    current_status?: string;
    current_timestamp?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.awb && !body.order_id) {
    return NextResponse.json({ error: "Missing awb or order_id" }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();

  const statusText = body.current_status || "Updated";
  const eventKey = `${body.awb || body.order_id}:${statusText}:${body.current_timestamp || ""}`;
  const { error: dupErr } = await admin.from("webhook_events").insert({
    provider: "shiprocket",
    event_key: eventKey,
  });
  if (dupErr && dupErr.code === "23505") {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  let shipmentQuery = admin
    .from("shipments")
    .select(
      "id, order_id, awb_number, tracking_url, order:orders(order_number, status, shipping_address_snapshot)"
    );
  if (body.awb) {
    shipmentQuery = shipmentQuery.eq("awb_number", body.awb);
  } else if (body.order_id) {
    shipmentQuery = shipmentQuery.eq("shiprocket_order_id", String(body.order_id));
  }

  const { data: shipment } = await shipmentQuery.maybeSingle();
  if (!shipment) {
    return NextResponse.json({ ok: true, ignored: "shipment_not_found" });
  }

  const mappedOrderStatus = mapShiprocketStatus(statusText);
  const currentOrd = Array.isArray(shipment.order)
    ? shipment.order[0]
    : shipment.order;
  const currentStatus = (currentOrd?.status as OrderStatus | undefined) ?? "shipped";

  await admin
    .from("shipments")
    .update({
      delivery_status: statusText,
      ...(mappedOrderStatus === "delivered"
        ? { delivered_at: new Date().toISOString() }
        : {}),
    })
    .eq("id", shipment.id);

  // Prevent out-of-order delayed webhooks from regressing order status backwards
  if (
    mappedOrderStatus &&
    ORDER_STAGE_RANK[mappedOrderStatus] > ORDER_STAGE_RANK[currentStatus]
  ) {
    await admin
      .from("orders")
      .update({ status: mappedOrderStatus })
      .eq("id", shipment.order_id);

    await admin.from("order_status_history").insert({
      order_id: shipment.order_id,
      status: mappedOrderStatus,
      note: `Shiprocket update: ${statusText}`,
    });

    const addr = (currentOrd as { shipping_address_snapshot?: { email?: string; full_name?: string } } | undefined)
      ?.shipping_address_snapshot;
    const orderNumber = (currentOrd as { order_number?: string } | undefined)?.order_number;
    if (addr?.email && orderNumber) {
      await sendShippingUpdateEmail({
        to: addr.email,
        customerName: addr.full_name || "Customer",
        orderNumber,
        statusLabel: ORDER_STATUS_LABELS[mappedOrderStatus],
        orderId: shipment.order_id,
        statusCode: mappedOrderStatus,
        awbNumber: shipment.awb_number,
        trackingUrl: shipment.tracking_url,
      });
    }
  }

  return NextResponse.json({ ok: true });
}
