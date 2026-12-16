import { Suspense } from "react";
import type { Metadata } from "next";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { formatDateIN, formatINR } from "@/lib/utils/format";
import { PaymentStatusBadge } from "@/components/ui/StatusBadge";
import type { PaymentStatus } from "@/types/database";

export const metadata: Metadata = {
  title: "Payments",
};

async function PaymentsContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("payments")
    .select("*, order:orders(order_number)")
    .order("created_at", { ascending: false });

  const payments = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Payments ({payments.length})
        </h1>
        <p className="mt-1 text-sm text-muted">
          Razorpay online transaction records, methods, and verification statuses.
        </p>
      </div>

      <div className="rounded-2xl border border-beige-300 bg-white p-4 shadow-sm">
        {payments.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No payment records yet.</p>
        ) : (
          <div className="table-wrapper">
            <table className="responsive-table text-sm" data-stack-mobile="true">
              <thead>
                <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-3 py-2.5">Order</th>
                  <th scope="col" className="px-3 py-2.5">Razorpay Payment ID</th>
                  <th scope="col" className="px-3 py-2.5">Method</th>
                  <th scope="col" className="px-3 py-2.5">Amount</th>
                  <th scope="col" className="px-3 py-2.5">Status</th>
                  <th scope="col" className="px-3 py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-200">
                {payments.map((p) => {
                  const ord = Array.isArray(p.order) ? p.order[0] : p.order;
                  return (
                    <tr key={p.id}>
                      <td data-label="Order" className="px-3 py-3 font-bold">
                        {ord?.order_number || "—"}
                      </td>
                      <td data-label="Payment ID" className="px-3 py-3 font-mono text-xs">
                        {p.razorpay_payment_id || p.razorpay_order_id || "—"}
                      </td>
                      <td data-label="Method" className="px-3 py-3 uppercase text-xs">
                        {p.method || "online"}
                      </td>
                      <td data-label="Amount" className="px-3 py-3 font-semibold">
                        {formatINR(p.amount)}
                      </td>
                      <td data-label="Status" className="px-3 py-3">
                        <PaymentStatusBadge status={p.status as PaymentStatus} />
                      </td>
                      <td data-label="Date" className="px-3 py-3 text-muted">
                        {formatDateIN(p.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdminPaymentsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading payments...</p>}>
      <PaymentsContent />
    </Suspense>
  );
}
