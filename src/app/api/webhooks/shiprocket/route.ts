import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ORDER_STATUS_LABELS } from "@/components/ui/StatusBadge";
import { sendShippingUpdateEmail } from "@/lib/email";
import { getServerEnv, isSupabaseAdminConfigured } from "@/lib/env";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { OrderStatus } from "@/types/database";

type RtoStage =
  | "return_initiated"
  | "return_in_transit"
  | "returned_to_origin"
  | "physically_received"
  | "inspected"
  | "approved_for_resale"
  | "inventory_restored"
  | "rejected_damaged";

const RTO_STAGE_RANK: Record<RtoStage, number> = {
  return_initiated: 1,
  return_in_transit: 2,
  returned_to_origin: 3,
  physically_received: 4,
  inspected: 5,
  approved_for_resale: 6,
  inventory_restored: 7,
  rejected_damaged: 7,
};

function mapShiprocketStatus(srStatus: string): OrderStatus | null {
  const s = srStatus.toLowerCase();
  if (s.includes("rto") || s.includes("return")) return "returned";
  if (s.includes("cancel")) return "cancelled";
  if (s.includes("delivered")) return "delivered";
  if (s.includes("in transit") || s.includes("out for delivery")) return "in_transit";
  if (s.includes("shipped") || s.includes("picked up")) return "shipped";
  return null;
}

function mapShiprocketRtoStage(srStatus: string): RtoStage {
  const s = srStatus.toLowerCase();
  if (s.includes("rto delivered") || s.includes("returned to origin")) {
    return "returned_to_origin";
  }
  if (s.includes("in transit")) {
    return "return_in_transit";
  }
  return "return_initiated";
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

const shiprocketWebhookSchema = z.object({
  awb: z.string().trim().max(120).optional(),
  order_id: z.union([z.string().trim().max(120), z.number()]).optional(),
  current_status: z.string().trim().max(120).optional(),
  current_timestamp: z.string().trim().max(120).optional(),
});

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

  let rawJson: unknown;
  try {
    rawJson = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = shiprocketWebhookSchema.safeParse(rawJson);
  if (!parsed.success || (!parsed.data.awb && !parsed.data.order_id)) {
    return NextResponse.json({ error: "Missing awb or order_id" }, { status: 400 });
  }

  const body = parsed.data;
  const admin = createAdminSupabaseClient();

  const statusText = sanitizePlainText(body.current_status || "Updated", 120);
  const eventKey = `${body.awb || String(body.order_id)}:${statusText}:${body.current_timestamp || ""}`;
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
      "id, order_id, awb_number, tracking_url, shipped_at, order:orders(order_number, status, payment_status, stock_deducted, stock_reserved, shipping_address_snapshot)"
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
  const currentOrd = (
    Array.isArray(shipment.order) ? shipment.order[0] : shipment.order
  ) as
    | {
        order_number?: string;
        status?: OrderStatus;
        payment_status?: string;
        stock_deducted?: boolean;
        stock_reserved?: boolean;
        shipping_address_snapshot?: { email?: string; full_name?: string };
      }
    | undefined;
  const currentStatus: OrderStatus = currentOrd?.status ?? "shipped";

  const isForwardTransition =
    Boolean(mappedOrderStatus) &&
    ORDER_STAGE_RANK[mappedOrderStatus!] > ORDER_STAGE_RANK[currentStatus];

  // Prevent out-of-order delayed events from overwriting newer shipment delivery_status
  if (isForwardTransition || mappedOrderStatus === currentStatus) {
    await admin
      .from("shipments")
      .update({
        delivery_status: statusText,
        ...(mappedOrderStatus === "delivered"
          ? { delivered_at: new Date().toISOString() }
          : {}),
      })
      .eq("id", shipment.id);
  }

  // Handle RTO / Return stages monotonically WITHOUT automatically restoring saleable inventory
  if (mappedOrderStatus === "returned") {
    const nextRtoStage = mapShiprocketRtoStage(statusText);
    const { data: existingInspection } = await admin
      .from("rto_inspections")
      .select("id, stage")
      .eq("order_id", shipment.order_id)
      .maybeSingle();

    if (!existingInspection) {
      await admin.from("rto_inspections").insert({
        order_id: shipment.order_id,
        shipment_id: shipment.id,
        stage: nextRtoStage,
        courier_status: statusText,
        refund_attention_required: currentOrd?.payment_status === "paid",
        stock_restored: false,
      });
    } else if (
      RTO_STAGE_RANK[nextRtoStage] >
      RTO_STAGE_RANK[existingInspection.stage as RtoStage]
    ) {
      await admin
        .from("rto_inspections")
        .update({
          stage: nextRtoStage,
          courier_status: statusText,
        })
        .eq("id", existingInspection.id);
    }
  }

  if (mappedOrderStatus && isForwardTransition) {
    let historyNote = `Shiprocket update: ${statusText}`;

    // Pre-dispatch courier cancellation restores stock once; post-dispatch cancellation requires warehouse review
    if (mappedOrderStatus === "cancelled") {
      const isPreDispatch =
        (currentStatus === "new_order" ||
          currentStatus === "confirmed" ||
          currentStatus === "processing") &&
        !shipment.shipped_at;

      if (isPreDispatch) {
        if (currentOrd?.stock_reserved) {
          await admin.rpc("release_order_reservation", {
            p_order_id: shipment.order_id,
            p_mark_failed: false,
          });
        }
        if (currentOrd?.stock_deducted) {
          await admin.rpc("restore_stock_for_order", {
            p_order_id: shipment.order_id,
          });
        }
        historyNote = `Shiprocket pre-dispatch cancellation (${statusText}); stock restored.`;
      } else {
        await admin.from("rto_inspections").upsert(
          {
            order_id: shipment.order_id,
            shipment_id: shipment.id,
            stage: "return_initiated",
            courier_status: statusText,
            refund_attention_required: currentOrd?.payment_status === "paid",
            stock_restored: false,
          },
          { onConflict: "order_id", ignoreDuplicates: true }
        );
        historyNote = `Shiprocket post-dispatch cancellation (${statusText}); awaiting warehouse receipt & inspection before stock restoration.`;
      }
    } else if (mappedOrderStatus === "returned") {
      historyNote = `Shiprocket RTO update (${statusText}); stock held pending physical receipt & warehouse inspection.`;
    }

    await admin
      .from("orders")
      .update({ status: mappedOrderStatus })
      .eq("id", shipment.order_id);

    await admin.from("order_status_history").insert({
      order_id: shipment.order_id,
      status: mappedOrderStatus,
      note: historyNote,
    });

    const addr = currentOrd?.shipping_address_snapshot;
    const orderNumber = currentOrd?.order_number;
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
