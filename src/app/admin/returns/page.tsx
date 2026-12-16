import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { formatDateIN, formatINR } from "@/lib/utils/format";
import { ReturnAdminActions } from "@/components/admin/ReturnAdminActions";

export const metadata: Metadata = {
  title: "Returns & Refunds",
};

async function AdminReturnsContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("return_requests")
    .select(
      "*, order:orders(id, order_number, total_amount), user:users(full_name, email)"
    )
    .order("created_at", { ascending: false });

  const requests = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Returns &amp; Refunds ({requests.length})
        </h1>
        <p className="mt-1 text-sm text-muted">
          Review customer return requests, approve or reject, and issue Razorpay refunds.
        </p>
      </div>

      <div className="rounded-2xl border border-beige-300 bg-white p-4 shadow-sm">
        {requests.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">
            No customer return requests yet.
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="responsive-table text-sm" data-stack-mobile="true">
              <thead>
                <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-3 py-2.5">Order</th>
                  <th scope="col" className="px-3 py-2.5">Customer</th>
                  <th scope="col" className="px-3 py-2.5">Reason</th>
                  <th scope="col" className="px-3 py-2.5">Refund</th>
                  <th scope="col" className="px-3 py-2.5">Status</th>
                  <th scope="col" className="px-3 py-2.5">Date</th>
                  <th scope="col" className="px-3 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-200">
                {requests.map((ret) => {
                  const ord = Array.isArray(ret.order) ? ret.order[0] : ret.order;
                  const usr = Array.isArray(ret.user) ? ret.user[0] : ret.user;
                  return (
                    <tr key={ret.id}>
                      <td data-label="Order" className="px-3 py-3 font-bold">
                        {ord ? (
                          <Link
                            href={`/admin/orders/${ord.id}`}
                            className="text-navy-900 underline"
                          >
                            {ord.order_number}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td data-label="Customer" className="px-3 py-3">
                        <p className="font-semibold">{usr?.full_name || "Customer"}</p>
                        <p className="text-xs text-muted">{usr?.email}</p>
                      </td>
                      <td data-label="Reason" className="px-3 py-3 max-w-xs">
                        {ret.reason}
                      </td>
                      <td data-label="Refund" className="px-3 py-3 font-semibold">
                        {formatINR(ret.refund_amount)}
                      </td>
                      <td data-label="Status" className="px-3 py-3 uppercase text-xs font-bold">
                        {ret.status}
                      </td>
                      <td data-label="Date" className="px-3 py-3 text-muted">
                        {formatDateIN(ret.created_at)}
                      </td>
                      <td data-label="Actions" className="px-3 py-3 min-w-52">
                        <ReturnAdminActions
                          returnId={ret.id}
                          currentStatus={ret.status}
                        />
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

export default function AdminReturnsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading return requests...</p>}>
      <AdminReturnsContent />
    </Suspense>
  );
}
