import {
  getServerEnv,
  isEmailConfigured,
  isSupabaseAdminConfigured,
  publicEnv,
} from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/utils/logger";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
  idempotencyKey?: string;
  template?: string;
}): Promise<boolean> {
  const admin = isSupabaseAdminConfigured() ? createAdminSupabaseClient() : null;
  let logId: string | null = null;

  if (admin && params.idempotencyKey) {
    const { data: existing } = await admin
      .from("email_logs")
      .select("id, status")
      .eq("idempotency_key", params.idempotencyKey)
      .maybeSingle();

    if (existing?.status === "sent") {
      return true;
    }

    if (!existing) {
      const { data: inserted, error: insErr } = await admin
        .from("email_logs")
        .insert({
          idempotency_key: params.idempotencyKey,
          recipient: params.to,
          template: params.template || "transactional",
          subject: params.subject,
          status: "pending",
          attempts: 0,
        })
        .select("id")
        .maybeSingle();

      if (insErr && insErr.code === "23505") {
        // Another concurrent worker is handling or already sent this email
        return true;
      }
      logId = inserted?.id ?? null;
    } else {
      logId = existing.id;
    }
  }

  if (!isEmailConfigured()) {
    logEvent("info", "email.skipped_unconfigured", {
      to: params.to,
      subject: params.subject,
    });
    if (admin && logId) {
      await admin
        .from("email_logs")
        .update({ status: "skipped", last_error: "RESEND_API_KEY not configured" })
        .eq("id", logId);
    }
    return false;
  }

  const { resendApiKey, emailFrom } = getServerEnv();
  const maxAttempts = 3;
  let lastError = "";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [params.to],
          subject: params.subject,
          html: params.html,
        }),
        signal: AbortSignal.timeout(8_000),
      });

      if (res.ok) {
        if (admin && logId) {
          await admin
            .from("email_logs")
            .update({
              status: "sent",
              attempts: attempt,
              sent_at: new Date().toISOString(),
              last_error: null,
            })
            .eq("id", logId);
        }
        return true;
      }

      lastError = `HTTP ${res.status}: ${await res.text()}`;
      // Only retry transient 429 / 5xx errors
      if (res.status !== 429 && res.status < 500) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "unknown";
    }

    if (attempt < maxAttempts) {
      await sleep(300 * attempt * attempt);
    }
  }

  logEvent("warn", "email.send_failed", {
    to: params.to,
    subject: params.subject,
    lastError,
  });

  if (admin && logId) {
    await admin
      .from("email_logs")
      .update({
        status: "failed",
        attempts: maxAttempts,
        last_error: lastError.slice(0, 500),
      })
      .eq("id", logId);
  }
  return false;
}

export async function sendOrderConfirmationEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  totalAmount: number;
  appUrl: string;
  orderId: string;
}) {
  const safeName = escapeHtml(params.customerName);
  const safeOrderNo = escapeHtml(params.orderNumber);
  return sendTransactionalEmail({
    to: params.to,
    subject: `Order & Payment Confirmed: ${params.orderNumber} — Trimitra Publication`,
    idempotencyKey: `order_confirm:${params.orderId}`,
    template: "order_confirmation",
    html: `
      <div style="font-family: sans-serif; color: #0f2342; max-width: 600px;">
        <h2>Thank you for your order, ${safeName}!</h2>
        <p>Your online payment has been verified and your order <strong>${safeOrderNo}</strong> is confirmed.</p>
        <p><strong>Total Paid:</strong> INR ${params.totalAmount.toFixed(2)}</p>
        <p>You can view your order status and download your official PDF invoice anytime:</p>
        <p><a href="${params.appUrl}/account/orders/${params.orderId}">View Order, Invoice &amp; Track Shipment</a></p>
        <hr />
        <p style="font-size: 12px; color: #52627a;">Trimitra Publication — BAMS &amp; Ayurvedic Medical Books</p>
      </div>
    `,
  });
}

export async function sendShippingUpdateEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  statusLabel: string;
  orderId?: string;
  statusCode?: string;
  awbNumber?: string | null;
  trackingUrl?: string | null;
}) {
  const safeName = escapeHtml(params.customerName);
  const safeOrderNo = escapeHtml(params.orderNumber);
  const safeStatus = escapeHtml(params.statusLabel);
  const safeAwb = params.awbNumber ? escapeHtml(params.awbNumber) : null;
  const isDelivered = params.statusCode === "delivered";

  return sendTransactionalEmail({
    to: params.to,
    subject: isDelivered
      ? `Delivered: Your Order ${params.orderNumber} has arrived — Trimitra Publication`
      : `Order ${params.orderNumber} Update: ${params.statusLabel}`,
    idempotencyKey:
      params.orderId && params.statusCode
        ? `shipping_update:${params.orderId}:${params.statusCode}`
        : undefined,
    template: isDelivered ? "order_delivered" : "shipping_update",
    html: `
      <div style="font-family: sans-serif; color: #0f2342; max-width: 600px;">
        <h2>${isDelivered ? "Order Delivered" : "Order Update"} — ${safeOrderNo}</h2>
        <p>Hello ${safeName}, ${
          isDelivered
            ? "your printed books have been delivered! We hope they serve your BAMS studies and practice well."
            : `your order status is now: <strong>${safeStatus}</strong>.`
        }</p>
        ${safeAwb ? `<p><strong>AWB / Tracking Number:</strong> ${safeAwb}</p>` : ""}
        ${params.trackingUrl ? `<p><a href="${encodeURI(params.trackingUrl)}">Track Your Shipment Live</a></p>` : ""}
        <hr />
        <p style="font-size: 12px; color: #52627a;">Trimitra Publication</p>
      </div>
    `,
  });
}

export async function checkAndSendLowStockAlerts(orderId: string) {
  if (!isSupabaseAdminConfigured()) return;
  try {
    const admin = createAdminSupabaseClient();
    const { data: items } = await admin
      .from("order_items")
      .select("book_id, combo_id")
      .eq("order_id", orderId);

    const bookIds = new Set<string>();
    for (const item of items ?? []) {
      if (item.book_id) bookIds.add(item.book_id);
      if (item.combo_id) {
        const { data: comboItems } = await admin
          .from("combo_items")
          .select("book_id")
          .eq("combo_id", item.combo_id);
        for (const ci of comboItems ?? []) {
          bookIds.add(ci.book_id);
        }
      }
    }

    if (bookIds.size === 0) return;

    const { data: invRows } = await admin
      .from("inventory")
      .select("book_id, available_stock, low_stock_threshold, book:books(book_code, title)")
      .in("book_id", [...bookIds]);

    const lowItems = (invRows ?? []).filter(
      (r) => r.available_stock <= r.low_stock_threshold
    );
    if (lowItems.length === 0) return;

    let alertEmail = process.env.ADMIN_ALERT_EMAIL || "";
    if (!alertEmail) {
      const { data: adminRow } = await admin
        .from("admins")
        .select("email")
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();
      alertEmail = adminRow?.email || publicEnv.supportEmail;
    }

    for (const row of lowItems) {
      const b = Array.isArray(row.book) ? row.book[0] : row.book;
      const title = b?.title || row.book_id;
      await sendTransactionalEmail({
        to: alertEmail,
        subject: `Low Stock Alert: ${title} (${row.available_stock} remaining)`,
        idempotencyKey: `low_stock:${row.book_id}:${row.available_stock}`,
        template: "low_stock_alert",
        html: `
          <div style="font-family: sans-serif; color: #0f2342; max-width: 600px;">
            <h2>Low Stock Alert</h2>
            <p><strong>Book:</strong> ${escapeHtml(title)} (${escapeHtml(b?.book_code || "")})</p>
            <p><strong>Remaining Stock:</strong> ${row.available_stock} copies (Threshold: ${row.low_stock_threshold})</p>
            <p><a href="${publicEnv.appUrl}/admin/inventory">Open Admin Inventory</a></p>
          </div>
        `,
      });
    }
  } catch (err) {
    logEvent("warn", "email.low_stock_check_failed", {
      orderId,
      error: err instanceof Error ? err.message : "unknown",
    });
  }
}
