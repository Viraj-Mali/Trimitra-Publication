import { Suspense } from "react";
import type { Metadata } from "next";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { formatDateIN } from "@/lib/utils/format";

export const metadata: Metadata = {
  title: "Customers",
};

async function CustomersContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }
  const admin = createAdminSupabaseClient();
  const [usersRes, ordersRes] = await Promise.all([
    admin.from("users").select("*").order("created_at", { ascending: false }),
    admin.from("orders").select("user_id, total_amount, payment_status"),
  ]);

  const users = usersRes.data ?? [];
  const orders = ordersRes.data ?? [];

  const stats = new Map<string, { count: number; spent: number }>();
  for (const o of orders) {
    const cur = stats.get(o.user_id) ?? { count: 0, spent: 0 };
    cur.count += 1;
    if (o.payment_status === "paid") cur.spent += Number(o.total_amount);
    stats.set(o.user_id, cur);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Customers ({users.length})
        </h1>
        <p className="mt-1 text-sm text-muted">
          Registered BAMS students and readers.
        </p>
      </div>

      <div className="rounded-2xl border border-beige-300 bg-white p-4 shadow-sm">
        {users.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No customers registered yet.</p>
        ) : (
          <div className="table-wrapper">
            <table className="responsive-table text-sm" data-stack-mobile="true">
              <thead>
                <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-3 py-2.5">Name</th>
                  <th scope="col" className="px-3 py-2.5">Email</th>
                  <th scope="col" className="px-3 py-2.5">Phone</th>
                  <th scope="col" className="px-3 py-2.5">Orders</th>
                  <th scope="col" className="px-3 py-2.5">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-200">
                {users.map((u) => {
                  const st = stats.get(u.id) ?? { count: 0, spent: 0 };
                  return (
                    <tr key={u.id}>
                      <td data-label="Name" className="px-3 py-3 font-semibold">
                        {u.full_name || "Customer"}
                      </td>
                      <td data-label="Email" className="px-3 py-3">{u.email}</td>
                      <td data-label="Phone" className="px-3 py-3">{u.phone || "—"}</td>
                      <td data-label="Orders" className="px-3 py-3 font-semibold">
                        {st.count}
                      </td>
                      <td data-label="Joined" className="px-3 py-3 text-muted">
                        {formatDateIN(u.created_at)}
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

export default function AdminCustomersPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading customers...</p>}>
      <CustomersContent />
    </Suspense>
  );
}
