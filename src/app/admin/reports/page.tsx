import { Suspense } from "react";
import type { Metadata } from "next";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { formatINR } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Sales Reports",
};

async function ReportsContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("orders")
    .select("created_at, total_amount, payment_status")
    .eq("payment_status", "paid")
    .order("created_at", { ascending: false });

  const paidOrders = data ?? [];

  const dailyMap = new Map<string, { count: number; revenue: number }>();
  const monthlyMap = new Map<string, { count: number; revenue: number }>();

  for (const ord of paidOrders) {
    const d = new Date(ord.created_at);
    const dayKey = d.toISOString().slice(0, 10);
    const monthKey = d.toISOString().slice(0, 7);

    const day = dailyMap.get(dayKey) ?? { count: 0, revenue: 0 };
    day.count += 1;
    day.revenue += Number(ord.total_amount);
    dailyMap.set(dayKey, day);

    const mon = monthlyMap.get(monthKey) ?? { count: 0, revenue: 0 };
    mon.count += 1;
    mon.revenue += Number(ord.total_amount);
    monthlyMap.set(monthKey, mon);
  }

  const dailyRows = [...dailyMap.entries()].slice(0, 30);
  const monthlyRows = [...monthlyMap.entries()].slice(0, 12);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Daily &amp; Monthly Sales Reports
        </h1>
        <p className="mt-1 text-sm text-muted">
          Verified paid revenue breakdown by day and month.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-serif text-xl font-bold text-navy-900">
            Daily Sales (Last 30 Active Days)
          </h2>
          {dailyRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">No paid sales recorded yet.</p>
          ) : (
            <div className="table-wrapper">
              <table className="responsive-table text-sm">
                <thead>
                  <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                    <th scope="col" className="px-3 py-2">Date</th>
                    <th scope="col" className="px-3 py-2">Orders</th>
                    <th scope="col" className="px-3 py-2">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-beige-200">
                  {dailyRows.map(([date, st]) => (
                    <tr key={date}>
                      <td className="px-3 py-2.5 font-mono text-xs">{date}</td>
                      <td className="px-3 py-2.5">{st.count}</td>
                      <td className="px-3 py-2.5 font-bold">{formatINR(st.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-serif text-xl font-bold text-navy-900">
            Monthly Sales
          </h2>
          {monthlyRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">No paid sales recorded yet.</p>
          ) : (
            <div className="table-wrapper">
              <table className="responsive-table text-sm">
                <thead>
                  <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                    <th scope="col" className="px-3 py-2">Month</th>
                    <th scope="col" className="px-3 py-2">Orders</th>
                    <th scope="col" className="px-3 py-2">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-beige-200">
                  {monthlyRows.map(([month, st]) => (
                    <tr key={month}>
                      <td className="px-3 py-2.5 font-mono text-xs">{month}</td>
                      <td className="px-3 py-2.5">{st.count}</td>
                      <td className="px-3 py-2.5 font-bold">{formatINR(st.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading reports...</p>}>
      <ReportsContent />
    </Suspense>
  );
}
