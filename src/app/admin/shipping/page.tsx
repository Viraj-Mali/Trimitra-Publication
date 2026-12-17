import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { formatDateIN } from "@/lib/utils/format";
import { isSafeHttpUrl } from "@/lib/security/sanitize";

export const metadata: Metadata = {
  title: "Shipping & Deliveries",
};

async function ShippingContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("shipments")
    .select("*, order:orders(id, order_number, status)")
    .order("updated_at", { ascending: false });

  const shipments = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Shipping &amp; Courier Tracking ({shipments.length})
        </h1>
        <p className="mt-1 text-sm text-muted">
          Track Shiprocket bookings, AWB numbers, shipping labels, and delivery status.
        </p>
      </div>

      <div className="rounded-2xl border border-beige-300 bg-white p-4 shadow-sm">
        {shipments.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">
            No shipments booked yet. Open an order in Manage Orders to book courier pickup.
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="responsive-table text-sm" data-stack-mobile="true">
              <thead>
                <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-3 py-2.5">Order</th>
                  <th scope="col" className="px-3 py-2.5">Provider</th>
                  <th scope="col" className="px-3 py-2.5">Courier</th>
                  <th scope="col" className="px-3 py-2.5">AWB Number</th>
                  <th scope="col" className="px-3 py-2.5">Status</th>
                  <th scope="col" className="px-3 py-2.5">Updated</th>
                  <th scope="col" className="px-3 py-2.5">Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-200">
                {shipments.map((s) => {
                  const ord = Array.isArray(s.order) ? s.order[0] : s.order;
                  return (
                    <tr key={s.id}>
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
                      <td data-label="Provider" className="px-3 py-3">{s.provider}</td>
                      <td data-label="Courier" className="px-3 py-3">
                        {s.courier_name || "—"}
                      </td>
                      <td data-label="AWB" className="px-3 py-3 font-mono text-xs">
                        {s.awb_number || "—"}
                      </td>
                      <td data-label="Status" className="px-3 py-3">
                        {s.delivery_status || "Booked"}
                      </td>
                      <td data-label="Updated" className="px-3 py-3 text-muted">
                        {formatDateIN(s.updated_at)}
                      </td>
                      <td data-label="Links" className="px-3 py-3">
                        <div className="flex gap-3 text-xs font-semibold">
                          {isSafeHttpUrl(s.tracking_url) && s.tracking_url && (
                            <a
                              href={s.tracking_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 underline"
                            >
                              Track <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                          {isSafeHttpUrl(s.shipping_label_url) && s.shipping_label_url && (
                            <a
                              href={s.shipping_label_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 underline"
                            >
                              Label <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                        </div>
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

export default function AdminShippingPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading shipments...</p>}>
      <ShippingContent />
    </Suspense>
  );
}
