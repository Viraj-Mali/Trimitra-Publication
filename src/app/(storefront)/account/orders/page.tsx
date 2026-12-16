import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Download, Package } from "lucide-react";
import { requireCustomerSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatDateIN, formatINR } from "@/lib/utils/format";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/StatusBadge";
import type { Order } from "@/types/database";

export const metadata: Metadata = {
  title: "My Orders",
};

async function MyOrdersContent() {
  const session = await requireCustomerSession("/account/orders");
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("orders")
    .select("*, order_items(*), shipments(*)")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false });

  const orders = (data ?? []) as Order[];

  if (orders.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-beige-300 bg-white p-10 text-center">
        <Package className="mx-auto h-10 w-10 text-navy-700" aria-hidden="true" />
        <h2 className="mt-3 font-serif text-xl font-bold text-navy-900">
          No Orders Placed Yet
        </h2>
        <p className="mt-1 text-sm text-muted">
          Once you order books, your invoices and courier tracking links will appear here.
        </p>
        <Link
          href="/books"
          className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white"
        >
          Browse Books
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orders.map((order) => (
        <article
          key={order.id}
          className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-beige-200 pb-4">
            <div>
              <p className="font-serif text-lg font-bold text-navy-900">
                Order {order.order_number}
              </p>
              <p className="text-xs text-muted">
                Placed on {formatDateIN(order.created_at)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={order.status} />
              <PaymentStatusBadge status={order.payment_status} />
              <span className="ml-2 text-lg font-bold text-navy-900">
                {formatINR(order.total_amount)}
              </span>
            </div>
          </div>

          <ul className="mt-3 space-y-1 text-sm text-navy-800">
            {(order.order_items ?? []).map((item) => (
              <li key={item.id}>
                {item.quantity}× {item.title_snapshot} —{" "}
                <span className="font-semibold">{formatINR(item.line_total)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap items-center gap-3 pt-2">
            <Link
              href={`/account/orders/${order.id}`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-navy-900 px-4 text-xs font-semibold text-white hover:bg-navy-800"
            >
              <span>View Details &amp; Track</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            {order.payment_status === "paid" && (
              <a
                href={`/api/orders/${order.id}/invoice`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-beige-300 bg-beige-50 px-4 text-xs font-semibold text-navy-900 hover:bg-beige-200"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download Invoice PDF</span>
              </a>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

export default function MyOrdersPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-beige-300 pb-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-navy-900">
            My Orders
          </h1>
          <p className="mt-1 text-sm text-muted">
            View order status, download invoices, and track courier deliveries.
          </p>
        </div>
        <Link
          href="/account"
          className="text-sm font-semibold text-navy-800 hover:underline"
        >
          Back to My Account
        </Link>
      </div>
      <Suspense fallback={<p className="text-sm text-muted">Loading orders...</p>}>
        <MyOrdersContent />
      </Suspense>
    </div>
  );
}
