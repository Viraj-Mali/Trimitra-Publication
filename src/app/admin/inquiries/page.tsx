import { Suspense } from "react";
import type { Metadata } from "next";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { formatDateIN } from "@/lib/utils/format";
import { InquiryStatusControl } from "@/components/admin/InquiryStatusControl";

export const metadata: Metadata = {
  title: "Customer Inquiries",
};

async function AdminInquiriesContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("contact_inquiries")
    .select("*")
    .order("created_at", { ascending: false });

  const inquiries = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Contact Inquiries ({inquiries.length})
        </h1>
        <p className="mt-1 text-sm text-muted">
          Messages submitted via the Contact Us page.
        </p>
      </div>

      <div className="rounded-2xl border border-beige-300 bg-white p-4 shadow-sm">
        {inquiries.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">
            No customer inquiries received yet.
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="responsive-table text-sm" data-stack-mobile="true">
              <thead>
                <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-3 py-2.5">Sender</th>
                  <th scope="col" className="px-3 py-2.5">Subject &amp; Message</th>
                  <th scope="col" className="px-3 py-2.5">Date</th>
                  <th scope="col" className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-200">
                {inquiries.map((inq) => (
                  <tr key={inq.id}>
                    <td data-label="Sender" className="px-3 py-3">
                      <p className="font-semibold">{inq.name}</p>
                      <p className="text-xs text-muted">{inq.email}</p>
                      {inq.phone && <p className="text-xs text-muted">{inq.phone}</p>}
                    </td>
                    <td data-label="Message" className="px-3 py-3 max-w-md">
                      <p className="font-bold text-navy-900">{inq.subject}</p>
                      <p className="mt-1 text-xs text-navy-800 whitespace-pre-line">
                        {inq.message}
                      </p>
                    </td>
                    <td data-label="Date" className="px-3 py-3 text-muted">
                      {formatDateIN(inq.created_at)}
                    </td>
                    <td data-label="Status" className="px-3 py-3">
                      <InquiryStatusControl id={inq.id} status={inq.status} />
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

export default function AdminInquiriesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading inquiries...</p>}>
      <AdminInquiriesContent />
    </Suspense>
  );
}
