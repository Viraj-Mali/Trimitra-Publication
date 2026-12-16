import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Inventory",
};

async function InventoryContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("inventory")
    .select("*, book:books(id, book_code, title, language, selling_price)")
    .order("available_stock", { ascending: true });

  const items = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Inventory &amp; Stock Alerts
        </h1>
        <p className="mt-1 text-sm text-muted">
          Monitor book stock levels and low-stock thresholds across your catalog.
        </p>
      </div>

      <div className="rounded-2xl border border-beige-300 bg-white p-4 shadow-sm">
        {items.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No inventory records yet.</p>
        ) : (
          <div className="table-wrapper">
            <table className="responsive-table text-sm" data-stack-mobile="true">
              <thead>
                <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-3 py-2.5">Code</th>
                  <th scope="col" className="px-3 py-2.5">Book Title</th>
                  <th scope="col" className="px-3 py-2.5">Available Stock</th>
                  <th scope="col" className="px-3 py-2.5">Alert Threshold</th>
                  <th scope="col" className="px-3 py-2.5">Health</th>
                  <th scope="col" className="px-3 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-200">
                {items.map((row) => {
                  const book = Array.isArray(row.book) ? row.book[0] : row.book;
                  const isOut = row.available_stock <= 0;
                  const isLow = row.available_stock <= row.low_stock_threshold;
                  return (
                    <tr key={row.book_id}>
                      <td data-label="Code" className="px-3 py-3 font-mono text-xs">
                        {book?.book_code || "—"}
                      </td>
                      <td data-label="Book Title" className="px-3 py-3 font-semibold">
                        {book?.title || "Book"}
                      </td>
                      <td data-label="Available" className="px-3 py-3 font-bold">
                        {row.available_stock}
                      </td>
                      <td data-label="Threshold" className="px-3 py-3 text-muted">
                        {row.low_stock_threshold}
                      </td>
                      <td data-label="Health" className="px-3 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            isOut
                              ? "bg-rose-100 text-rose-900"
                              : isLow
                              ? "bg-amber-100 text-amber-900"
                              : "bg-emerald-100 text-emerald-900"
                          }`}
                        >
                          {isOut ? "Out of Stock" : isLow ? "Low Stock" : "Healthy"}
                        </span>
                      </td>
                      <td data-label="Action" className="px-3 py-3">
                        {book && (
                          <Link
                            href={`/admin/books/${book.id}/edit`}
                            className="font-semibold text-navy-900 underline"
                          >
                            Update Stock
                          </Link>
                        )}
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

export default function AdminInventoryPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading inventory...</p>}>
      <InventoryContent />
    </Suspense>
  );
}
