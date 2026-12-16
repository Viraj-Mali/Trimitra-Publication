import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isShiprocketConfigured } from "@/lib/env";
import { formatDateIN, formatINR } from "@/lib/utils/format";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/StatusBadge";
import { OrderAdminControls } from "@/components/admin/OrderAdminControls";
import type { Order } from "@/types/database";

export const metadata: Metadata = {
  title: "Admin Order Details",
};

async function AdminOrderDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const admin = createAdminSupabaseClient();

  const { data } = await admin
    .from("orders")
    .select(
      "*, order_items(*), payments(*), shipments(*), order_status_history(*)"
    )
    .eq("id", id)
    .maybeSingle();

  if (!data) {
    notFound();
  }

  const order = data as Order;
  const addr = order.shipping_address_snapshot;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-beige-300 bg-white p-6 shadow-sm">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
            Order {order.order_number}
          </h1>
          <p className="mt-1 text-xs text-muted">
            Placed {formatDateIN(order.created_at)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.payment_status} />
          <span className="ml-2 text-xl font-bold text-navy-900">
            {formatINR(order.total_amount)}
          </span>
        </div>
      </div>

      <OrderAdminControls
        order={order}
        shiprocketConfigured={isShiprocketConfigured()}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm">
          <h2 className="font-serif text-lg font-bold text-navy-900">
            Customer &amp; Delivery Address
          </h2>
          <div className="mt-3 space-y-1 text-sm">
            <p className="font-bold text-navy-900">{addr.full_name}</p>
            <p>{addr.address_line1}</p>
            {addr.address_line2 && <p>{addr.address_line2}</p>}
            <p>
              {addr.city}, {addr.state} — {addr.pin_code}
            </p>
            <p className="text-muted">Mobile: {addr.phone}</p>
            <p className="text-muted">Email: {addr.email}</p>
            {order.customer_notes && (
              <p className="mt-2 rounded bg-beige-50 p-2 text-xs">
                <strong>Note:</strong> {order.customer_notes}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm">
          <h2 className="font-serif text-lg font-bold text-navy-900">
            Items Ordered
          </h2>
          <ul className="mt-3 divide-y divide-beige-200 text-sm">
            {(order.order_items ?? []).map((item) => (
              <li key={item.id} className="flex justify-between py-2">
                <span>
                  {item.title_snapshot} × {item.quantity}
                </span>
                <span className="font-semibold">{formatINR(item.line_total)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 border-t border-beige-200 pt-3 text-sm">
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
            <div className="flex justify-between font-bold text-navy-900">
              <dt>Grand Total</dt>
              <dd>{formatINR(order.total_amount)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

export default function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="space-y-5">
      <Link
        href="/admin/orders"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-800 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Manage Orders</span>
      </Link>
      <Suspense fallback={<p className="text-sm text-muted">Loading order...</p>}>
        <AdminOrderDetailContent params={params} />
      </Suspense>
    </div>
  );
}
