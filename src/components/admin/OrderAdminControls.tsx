"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, ExternalLink, Loader2, Truck, X } from "lucide-react";
import { ORDER_STATUS_LABELS } from "@/components/ui/StatusBadge";
import { isSafeHttpUrl } from "@/lib/security/sanitize";
import type { Order, OrderStatus } from "@/types/database";

const ALL_STATUSES: OrderStatus[] = [
  "new_order",
  "confirmed",
  "processing",
  "shipped",
  "in_transit",
  "delivered",
  "cancelled",
  "returned",
];

export function OrderAdminControls({
  order,
  shiprocketConfigured,
}: {
  order: Order;
  shiprocketConfigured: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [note, setNote] = useState("");
  const [issueRefund, setIssueRefund] = useState(false);

  const [courierName, setCourierName] = useState("");
  const [awbNumber, setAwbNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const shipment = Array.isArray(order.shipments)
    ? order.shipments[0] ?? null
    : order.shipments;

  const updateOrderStatus = async (
    nextStatus: OrderStatus,
    customNote?: string,
    refund = false
  ) => {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          note: customNote || note || undefined,
          issue_refund: refund,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error || "Failed to update order");
        return;
      }
      setStatus(nextStatus);
      setMsg(`Order updated to "${ORDER_STATUS_LABELS[nextStatus]}".`);
      router.refresh();
    } catch {
      setErr("Network error while updating order.");
    } finally {
      setBusy(false);
    }
  };

  const bookCourier = async (mode: "shiprocket" | "manual") => {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch("/api/admin/shipments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: order.id,
          mode,
          courier_name: courierName || undefined,
          awb_number: awbNumber || undefined,
          tracking_url: trackingUrl || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error || "Could not create shipment.");
        return;
      }
      setMsg("Shipment booked and customer notified!");
      router.refresh();
    } catch {
      setErr("Network error while booking shipment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {err && (
        <div role="alert" className="rounded-xl bg-rose-50 p-3.5 text-sm text-rose-900">
          {err}
        </div>
      )}
      {msg && (
        <div role="status" className="rounded-xl bg-emerald-50 p-3.5 text-sm text-emerald-900">
          {msg}
        </div>
      )}

      {/* Quick Accept / Reject & Invoice */}
      <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm space-y-4">
        <h2 className="font-serif text-lg font-bold text-navy-900">
          Order Actions &amp; Status
        </h2>

        <div className="flex flex-wrap gap-2">
          {order.status === "new_order" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => updateOrderStatus("confirmed", "Order accepted by admin")}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>Accept Order</span>
            </button>
          )}
          {order.status !== "cancelled" && order.status !== "delivered" && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                updateOrderStatus(
                  "cancelled",
                  "Order rejected / cancelled by admin",
                  issueRefund
                )
              }
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Reject / Cancel Order</span>
            </button>
          )}
          <a
            href={`/api/orders/${order.id}/invoice`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-beige-300 bg-beige-50 px-4 text-sm font-semibold text-navy-900 hover:bg-beige-200"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Generate Invoice PDF</span>
          </a>
        </div>

        {order.payment_status === "paid" && order.status !== "cancelled" && (
          <label className="flex items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={issueRefund}
              onChange={(e) => setIssueRefund(e.target.checked)}
            />
            <span>Trigger Razorpay refund automatically if cancelling</span>
          </label>
        )}

        <div className="grid gap-3 border-t border-beige-200 pt-4 sm:grid-cols-3">
          <div>
            <label htmlFor="ord-status-sel" className="mb-1 block text-xs font-semibold">
              Update Order Status
            </label>
            <select
              id="ord-status-sel"
              value={status}
              onChange={(e) => setStatus(e.target.value as OrderStatus)}
              className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
            >
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ORDER_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ord-note" className="mb-1 block text-xs font-semibold">
              Status Note (optional)
            </label>
            <input
              id="ord-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Packed and ready for pickup"
              className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => updateOrderStatus(status)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>Save Status</span>
            </button>
          </div>
        </div>
      </div>

      {/* Courier & Shiprocket Delivery */}
      <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Truck className="h-5 w-5 text-navy-800" aria-hidden="true" />
          <h2 className="font-serif text-lg font-bold text-navy-900">
            Delivery &amp; Courier Booking
          </h2>
        </div>

        {shipment ? (
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm space-y-1.5">
            <p>
              <strong>Provider:</strong> {shipment.provider}
            </p>
            <p>
              <strong>Courier:</strong> {shipment.courier_name || "Pending AWB"}
            </p>
            <p>
              <strong>AWB / Tracking No:</strong> {shipment.awb_number || "Not assigned"}
            </p>
            <p>
              <strong>Status:</strong> {shipment.delivery_status || "Booked"}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {isSafeHttpUrl(shipment.tracking_url) && shipment.tracking_url && (
                <a
                  href={shipment.tracking_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-navy-900 underline"
                >
                  Tracking Link <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
              {isSafeHttpUrl(shipment.shipping_label_url) && shipment.shipping_label_url && (
                <a
                  href={shipment.shipping_label_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-navy-900 underline"
                >
                  Download Shipping Label{" "}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <button
                type="button"
                disabled={busy || !shiprocketConfigured}
                onClick={() => bookCourier("shiprocket")}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-50"
              >
                <Truck className="h-4 w-4" aria-hidden="true" />
                <span>Book Courier via Shiprocket &amp; Generate Label</span>
              </button>
              {!shiprocketConfigured && (
                <p className="mt-1.5 text-xs text-muted">
                  Shiprocket API credentials are not configured in `.env.local`. You can still record a manual courier AWB below.
                </p>
              )}
            </div>

            <div className="grid gap-3 border-t border-beige-200 pt-4 sm:grid-cols-4">
              <div>
                <label htmlFor="man-courier" className="mb-1 block text-xs font-semibold">
                  Courier Name
                </label>
                <input
                  id="man-courier"
                  type="text"
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  placeholder="India Post / DTDC / Delhivery"
                  className="min-h-10 w-full rounded-lg border border-beige-300 px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="man-awb" className="mb-1 block text-xs font-semibold">
                  AWB / Tracking No
                </label>
                <input
                  id="man-awb"
                  type="text"
                  value={awbNumber}
                  onChange={(e) => setAwbNumber(e.target.value)}
                  placeholder="AWB123456789"
                  className="min-h-10 w-full rounded-lg border border-beige-300 px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="man-url" className="mb-1 block text-xs font-semibold">
                  Tracking URL (optional)
                </label>
                <input
                  id="man-url"
                  type="url"
                  value={trackingUrl}
                  onChange={(e) => setTrackingUrl(e.target.value)}
                  placeholder="https://..."
                  className="min-h-10 w-full rounded-lg border border-beige-300 px-3 text-sm"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => bookCourier("manual")}
                  className="min-h-10 w-full rounded-lg border border-navy-900 bg-white px-3 text-xs font-semibold text-navy-900 hover:bg-beige-100"
                >
                  Save Manual Dispatch
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
