import { Suspense } from "react";
import type { Metadata } from "next";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { CouponManager } from "@/components/admin/CouponManager";
import type { Coupon } from "@/types/database";

export const metadata: Metadata = {
  title: "Coupons",
};

async function AdminCouponsContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("coupons")
    .select("*")
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Discount Coupons
        </h1>
        <p className="mt-1 text-sm text-muted">
          Create percentage or flat discount codes for BAMS students and seasonal promotions.
        </p>
      </div>
      <CouponManager coupons={(data ?? []) as Coupon[]} />
    </div>
  );
}

export default function AdminCouponsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading coupons...</p>}>
      <AdminCouponsContent />
    </Suspense>
  );
}
