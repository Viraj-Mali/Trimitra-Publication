"use client";

import React, { useState } from "react";
import { ExternalLink, Search, Truck } from "lucide-react";
import {
  ORDER_STATUS_LABELS,
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/ui/StatusBadge";
import { formatDateIN, formatINR } from "@/lib/utils/format";
import { isSafeHttpUrl } from "@/lib/security/sanitize";
import type { OrderStatus, PaymentStatus } from "@/types/database";

interface TrackResult {
  order_number: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  total_amount: number;
  created_at: string;
  destination: string;
  shipment: {
    courier_name: string | null;
    awb_number: string | null;
    tracking_url: string | null;
    delivery_status: string | null;
  } | null;
  history: Array<{
    id: string;
    status: OrderStatus;
    note: string | null;
    created_at: string;
  }>;
}

export default function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackResult | null>(null);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);

    try {
      const url = `/api/orders/track?order_number=${encodeURIComponent(
        orderNumber.trim()
      )}&contact=${encodeURIComponent(contact.trim())}`;
      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Order not found.");
        return;
      }
      setResult(json.order);
    } catch {
      setError("Network error while looking up tracking status.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8 space-y-8">
      <div className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-2.5">
          <Truck className="h-6 w-6 text-navy-800" aria-hidden="true" />
          <h1 className="font-serif text-3xl font-bold text-navy-900">
            Track Your Order
          </h1>
        </div>
        <p className="mt-1.5 text-sm text-muted">
          Enter your Order Number (e.g. ORD0001) and the email or 10-digit mobile number used during checkout.
        </p>

        <form onSubmit={handleTrack} className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="track-order-no" className="mb-1 block text-sm font-semibold">
              Order Number *
            </label>
            <input
              id="track-order-no"
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="ORD0001"
              className="min-h-12 w-full rounded-lg border border-beige-300 px-3.5 text-base uppercase"
            />
          </div>
          <div>
            <label htmlFor="track-contact" className="mb-1 block text-sm font-semibold">
              Email or Mobile Number *
            </label>
            <input
              id="track-contact"
              type="text"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="email@example.com or 9876543210"
              className="min-h-12 w-full rounded-lg border border-beige-300 px-3.5 text-base"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-navy-900 px-6 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? "Checking..." : "Track Order"}</span>
            </button>
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            {error}
          </div>
        )}
      </div>

      {result && (
        <section className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-beige-200 pb-4">
            <div>
              <h2 className="font-serif text-xl font-bold text-navy-900">
                Order {result.order_number}
              </h2>
              <p className="text-xs text-muted">
                Placed {formatDateIN(result.created_at)} • Destination:{" "}
                {result.destination}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <OrderStatusBadge status={result.status} />
              <PaymentStatusBadge status={result.payment_status} />
              <span className="font-bold text-navy-900">
                {formatINR(result.total_amount)}
              </span>
            </div>
          </div>

          {result.shipment?.awb_number && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm space-y-1.5">
              <p>
                <strong>Courier:</strong>{" "}
                {result.shipment.courier_name || "Assigned Courier"}
              </p>
              <p>
                <strong>AWB Number:</strong> {result.shipment.awb_number}
              </p>
              {result.shipment.delivery_status && (
                <p>
                  <strong>Delivery Status:</strong> {result.shipment.delivery_status}
                </p>
              )}
              {isSafeHttpUrl(result.shipment.tracking_url) && result.shipment.tracking_url && (
                <a
                  href={result.shipment.tracking_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-navy-900 underline"
                >
                  <span>View Courier Tracking Page</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          {result.history.length > 0 && (
            <ol className="space-y-2 border-l-2 border-beige-300 pl-4 text-sm">
              {result.history.map((item) => (
                <li key={item.id}>
                  <p className="font-semibold text-navy-900">
                    {ORDER_STATUS_LABELS[item.status]}
                  </p>
                  {item.note && <p className="text-xs text-muted">{item.note}</p>}
                  <time className="text-[11px] text-muted">
                    {formatDateIN(item.created_at)}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
