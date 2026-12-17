import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Download, ExternalLink, Truck } from "lucide-react";
import { requireCustomerSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatDateIN, formatINR } from "@/lib/utils/format";
import { isSafeHttpUrl } from "@/lib/security/sanitize";
import {
  ORDER_STATUS_LABELS,
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/ui/StatusBadge";
import { ReturnRequestForm } from "@/components/orders/ReturnRequestForm";
import { CancelOrderButton } from "@/components/orders/CancelOrderButton";
import type { Order } from "@/types/database";

export const metadata: Metadata = {
  title: "Order Details",
};

async function OrderDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const [{ id }, query, session] = await Promise.all([
    params,
    searchParams,
    requireCustomerSession("/account/orders"),
  ]);

  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("orders")
    .select(
      "*, order_items(*), payments(*), shipments(*), order_status_history(*)"
    )
    .eq("id", id)
    .eq("user_id", session.userId)
    .maybeSingle();

  if (!data) {
    notFound();
  }

  const order = data as Order;
  const shipment = Array.isArray(order.shipments)
    ? order.shipments[0] ?? null
    : order.shipments;

  const { data: returnRow } = await supabase
    .from("return_requests")
    .select("status")
    .eq("order_id", order.id)
    .maybeSingle();

  const addr = order.shipping_address_snapshot;
  const history = [...(order.order_status_history ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  return (
    <div className="space-y-6">
      {query.paid === "1" && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950"
        >
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
          <div>
            <p className="font-bold">Payment Verified &amp; Order Confirmed!</p>
            <p className="text-sm">
              Thank you for ordering from Trimitra Publication. Order{" "}
              <strong>{order.order_number}</strong> is now queued for processing.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-beige-300 bg-white p-6 shadow-sm">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
            Order {order.order_number}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Placed on {formatDateIN(order.created_at)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.payment_status} />
          {order.payment_status === "paid" && (
            <a
              href={`/api/orders/${order.id}/invoice`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-navy-900 px-4 text-xs font-semibold text-white hover:bg-navy-800"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Invoice PDF</span>
            </a>
          )}
        </div>
      </div>

      {/* Shipment / Tracking Card */}
      <section className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Truck className="h-5 w-5 text-navy-800" aria-hidden="true" />
          <h2 className="font-serif text-xl font-bold text-navy-900">
            Delivery &amp; Tracking
          </h2>
        </div>

        {shipment?.awb_number ? (
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-navy-900 space-y-2">
            <p>
              <strong>Courier:</strong> {shipment.courier_name || "Assigned Courier"}
            </p>
            <p>
              <strong>AWB / Tracking Number:</strong>{" "}
              <code className="rounded bg-white px-2 py-0.5 font-mono font-bold">
                {shipment.awb_number}
              </code>
            </p>
            {shipment.delivery_status && (
              <p>
                <strong>Courier Status:</strong> {shipment.delivery_status}
              </p>
            )}
            {isSafeHttpUrl(shipment.tracking_url) && shipment.tracking_url && (
              <a
                href={shipment.tracking_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-navy-900 underline"
              >
                <span>Open Live Courier Tracking</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted">
            Courier AWB tracking details will appear here once your books are packed and dispatched.
          </p>
        )}

        {history.length > 0 && (
          <ol className="space-y-2 border-l-2 border-beige-300 pl-4 text-sm">
            {history.map((h) => (
              <li key={h.id}>
                <p className="font-semibold text-navy-900">
                  {ORDER_STATUS_LABELS[h.status]}
                </p>
                {h.note && <p className="text-xs text-muted">{h.note}</p>}
                <time className="text-[11px] text-muted">
                  {formatDateIN(h.created_at)}
                </time>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Items */}
        <section className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm">
          <h2 className="font-serif text-lg font-bold text-navy-900">
            Ordered Items
          </h2>
          <ul className="mt-4 divide-y divide-beige-200 text-sm">
            {(order.order_items ?? []).map((item) => (
              <li key={item.id} className="flex justify-between py-2.5">
                <span>
                  {item.title_snapshot} × {item.quantity}
                </span>
                <span className="font-semibold">{formatINR(item.line_total)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1.5 border-t border-beige-200 pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd>{formatINR(order.subtotal)}</dd>
            </div>
            {Number(order.discount_amount) > 0 && (
              <div className="flex justify-between text-emerald-800">
                <dt>Discount</dt>
                <dd>− {formatINR(order.discount_amount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted">Shipping</dt>
              <dd>{formatINR(order.shipping_charges)}</dd>
            </div>
            {Number(order.tax_amount) > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">Tax / GST</dt>
                <dd>{formatINR(order.tax_amount)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t border-beige-300 pt-2 text-base font-bold text-navy-900">
              <dt>Total</dt>
              <dd>{formatINR(order.total_amount)}</dd>
            </div>
          </dl>
        </section>

        {/* Shipping Address */}
        <section className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm space-y-2 text-sm">
          <h2 className="font-serif text-lg font-bold text-navy-900">
            Delivery Address
          </h2>
          <p className="font-semibold text-navy-900">{addr.full_name}</p>
          <p className="text-navy-800">
            {addr.address_line1}
            {addr.address_line2 ? `, ${addr.address_line2}` : ""}
          </p>
          <p className="text-navy-800">
            {addr.city}, {addr.state} — {addr.pin_code}
          </p>
          <p className="text-muted">Phone: {addr.phone}</p>
          <p className="text-muted">Email: {addr.email}</p>
        </section>
      </div>

      {order.status === "new_order" &&
        !shipment?.awb_number &&
        !shipment?.shiprocket_shipment_id &&
        !shipment?.shipped_at && (
          <CancelOrderButton
            orderId={order.id}
            orderNumber={order.order_number}
            isPaid={order.payment_status === "paid"}
          />
        )}

      {order.status === "delivered" && (
        <ReturnRequestForm
          orderId={order.id}
          existingStatus={returnRow?.status ?? null}
        />
      )}
    </div>
  );
}

export default function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-5">
        <Link
          href="/account/orders"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-800 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to My Orders</span>
        </Link>
      </div>
      <Suspense fallback={<p className="text-sm text-muted">Loading order details...</p>}>
        <OrderDetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
