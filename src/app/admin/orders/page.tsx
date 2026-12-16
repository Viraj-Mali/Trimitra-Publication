import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { formatDateIN, formatINR } from "@/lib/utils/format";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/ui/StatusBadge";
import type { Order } from "@/types/database";

export const metadata: Metadata = {
  title: "Manage Orders",
};

async function AdminOrdersContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }

  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("orders")
    .select("*, shipments(awb_number, courier_name)")
    .order("created_at", { ascending: false });

  const orders = (data ?? []) as Order[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Manage Orders ({orders.length})
        </h1>
        <p className="mt-1 text-sm text-muted">
          Verify customer details, accept/reject orders, generate invoices, and book couriers.
        </p>
      </div>

      <div className="rounded-2xl border border-beige-300 bg-white p-4 shadow-sm">
        {orders.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No orders placed yet.</p>
        ) : (
          <div className="table-wrapper">
            <table className="responsive-table text-sm" data-stack-mobile="true">
              <thead>
                <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-3 py-2.5">Order #</th>
                  <th scope="col" className="px-3 py-2.5">Customer</th>
                  <th scope="col" className="px-3 py-2.5">City / PIN</th>
                  <th scope="col" className="px-3 py-2.5">Date</th>
                  <th scope="col" className="px-3 py-2.5">Amount</th>
                  <th scope="col" className="px-3 py-2.5">Payment</th>
                  <th scope="col" className="px-3 py-2.5">Status</th>
                  <th scope="col" className="px-3 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-200">
                {orders.map((ord) => (
                  <tr key={ord.id}>
                    <td data-label="Order #" className="px-3 py-3 font-bold">
                      {ord.order_number}
                    </td>
                    <td data-label="Customer" className="px-3 py-3">
                      <p className="font-semibold">
                        {ord.shipping_address_snapshot?.full_name}
                      </p>
                      <p className="text-xs text-muted">
                        {ord.shipping_address_snapshot?.phone}
                      </p>
                    </td>
                    <td data-label="City / PIN" className="px-3 py-3 text-xs">
                      {ord.shipping_address_snapshot?.city} (
                      {ord.shipping_address_snapshot?.pin_code})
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
                        className="inline-flex min-h-9 items-center rounded-lg bg-navy-900 px-3 text-xs font-semibold text-white hover:bg-navy-800"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading orders...</p>}>
      <AdminOrdersContent />
    </Suspense>
  );
}
