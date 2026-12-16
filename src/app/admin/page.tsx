import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { formatDateIN, formatINR } from "@/lib/utils/format";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/StatusBadge";
import type { Order } from "@/types/database";

export const metadata: Metadata = {
  title: "Admin Dashboard",
};

async function AdminDashboardContent() {
  if (!isSupabaseAdminConfigured()) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-950">
        <p className="font-bold">Supabase Service Role Key Not Configured</p>
        <p className="mt-1 text-sm">
          Add SUPABASE_SERVICE_ROLE_KEY in .env.local to enable Admin Dashboard metrics.
        </p>
      </div>
    );
  }

  const admin = createAdminSupabaseClient();

  const [booksCountRes, customersCountRes, ordersRes, lowStockRes] =
    await Promise.all([
      admin.from("books").select("id", { count: "exact", head: true }),
      admin.from("users").select("id", { count: "exact", head: true }),
      admin
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false }),
      admin
        .from("inventory")
        .select("available_stock, low_stock_threshold, book:books(id, title, book_code)")
        .order("available_stock", { ascending: true }),
    ]);

  const orders = (ordersRes.data ?? []) as Order[];
  const pendingOrders = orders.filter((o) => o.status === "new_order").length;
  const confirmedOrders = orders.filter((o) => o.status === "confirmed" || o.status === "processing").length;
  const shippedOrders = orders.filter((o) => o.status === "shipped" || o.status === "in_transit").length;
  const deliveredOrders = orders.filter((o) => o.status === "delivered").length;
  const cancelledOrders = orders.filter((o) => o.status === "cancelled" || o.status === "returned").length;

  const paidOrders = orders.filter((o) => o.payment_status === "paid");
  const totalRevenue = paidOrders.reduce((sum, o) => sum + Number(o.total_amount), 0);

  const lowStockBooks = (lowStockRes.data ?? []).filter(
    (row) => row.available_stock <= row.low_stock_threshold
  );

  const kpis = [
    { label: "Total Books", value: String(booksCountRes.count ?? 0) },
    { label: "Total Orders", value: String(orders.length) },
    { label: "Pending Orders", value: String(pendingOrders) },
    { label: "Confirmed Orders", value: String(confirmedOrders) },
    { label: "Shipped Orders", value: String(shippedOrders) },
    { label: "Delivered Orders", value: String(deliveredOrders) },
    { label: "Cancelled Orders", value: String(cancelledOrders) },
    { label: "Total Customers", value: String(customersCountRes.count ?? 0) },
    { label: "Total Sales (Paid)", value: String(paidOrders.length) },
    { label: "Total Revenue", value: formatINR(totalRevenue) },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
            Admin Overview
          </h1>
          <p className="mt-1 text-sm text-muted">
            Monitor books, orders, revenue, low-stock alerts, and deliveries.
          </p>
        </div>
        <Link
          href="/admin/books/new"
          className="inline-flex min-h-11 items-center rounded-lg bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800"
        >
          + Add New Book
        </Link>
      </div>

      {/* All 10 KPIs from PDF Page 2 */}
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-beige-300 bg-white p-4 shadow-sm"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {kpi.label}
            </p>
            <p className="mt-2 font-serif text-2xl font-bold text-navy-900">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Low Stock Alerts */}
      {lowStockBooks.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
          <div className="flex items-center gap-2 text-amber-950">
            <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
            <h2 className="font-serif text-lg font-bold">
              Low Stock Alerts ({lowStockBooks.length})
            </h2>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {lowStockBooks.map((item, idx) => {
              const b = Array.isArray(item.book) ? item.book[0] : item.book;
              return (
                <li
                  key={b?.id ?? idx}
                  className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm"
                >
                  <span className="truncate font-medium text-navy-900">
                    {b?.book_code ? `${b.book_code}: ` : ""}
                    {b?.title || "Book"}
                  </span>
                  <span className="ml-2 shrink-0 rounded bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-900">
                    {item.available_stock} left
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Recent Orders */}
      <section className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-xl font-bold text-navy-900">
            Recent Orders
          </h2>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 text-sm font-semibold text-navy-900 hover:underline"
          >
            <span>Manage All Orders</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {orders.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">
            No customer orders yet.
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="responsive-table text-sm" data-stack-mobile="true">
              <thead>
                <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-3 py-2.5">Order</th>
                  <th scope="col" className="px-3 py-2.5">Customer</th>
                  <th scope="col" className="px-3 py-2.5">Date</th>
                  <th scope="col" className="px-3 py-2.5">Amount</th>
                  <th scope="col" className="px-3 py-2.5">Payment</th>
                  <th scope="col" className="px-3 py-2.5">Status</th>
                  <th scope="col" className="px-3 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-200">
                {orders.slice(0, 8).map((ord) => (
                  <tr key={ord.id}>
                    <td data-label="Order" className="px-3 py-3 font-bold">
                      {ord.order_number}
                    </td>
                    <td data-label="Customer" className="px-3 py-3">
                      {ord.shipping_address_snapshot?.full_name || "Customer"}
                    </td>
                    <td data-label="Date" className="px-3 py-3 text-muted">
                      {formatDateIN(ord.created_at)}
                    </td>
                    <td data-label="Amount" className="px-3 py-3 font-semibold">
                      {formatINR(ord.total_amount)}
                    </td>
                    <td data-label="Payment" className="px-3 py-3">
                      <PaymentStatusBadge status={ord.payment_status} />
                    </td>
                    <td data-label="Status" className="px-3 py-3">
                      <OrderStatusBadge status={ord.status} />
                    </td>
                    <td data-label="Action" className="px-3 py-3">
                      <Link
                        href={`/admin/orders/${ord.id}`}
                        className="font-semibold text-navy-900 underline"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading overview...</p>}>
      <AdminDashboardContent />
    </Suspense>
  );
}
