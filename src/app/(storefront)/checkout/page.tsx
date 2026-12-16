import { Suspense } from "react";
import type { Metadata } from "next";
import { requireCustomerSession } from "@/lib/auth/session";
import { getSiteSettings } from "@/lib/data/storefront";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import type { Address } from "@/types/database";

export const metadata: Metadata = {
  title: "Checkout",
};

async function CheckoutContent() {
  const session = await requireCustomerSession("/checkout");
  const supabase = await createServerSupabaseClient();

  const [profileRes, addressesRes, settings] = await Promise.all([
    supabase.from("users").select("full_name, phone").eq("id", session.userId).maybeSingle(),
    supabase
      .from("addresses")
      .select("*")
      .eq("user_id", session.userId)
      .order("is_default", { ascending: false }),
    getSiteSettings(),
  ]);

  return (
    <CheckoutClient
      userEmail={session.email}
      userName={profileRes.data?.full_name || ""}
      userPhone={profileRes.data?.phone || ""}
      savedAddresses={(addressesRes.data as Address[]) ?? []}
      settings={settings}
    />
  );
}

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 border-b border-beige-300 pb-4">
        <h1 className="font-serif text-3xl font-bold text-navy-900">
          Secure Checkout
        </h1>
        <p className="mt-1 text-sm text-muted">
          Enter your delivery address and pay securely online via Razorpay.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted">Loading checkout...</p>}>
        <CheckoutContent />
      </Suspense>
    </div>
  );
}
