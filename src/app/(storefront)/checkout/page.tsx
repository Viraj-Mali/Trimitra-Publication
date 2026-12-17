import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, MessageCircle } from "lucide-react";
import { requireCustomerSession } from "@/lib/auth/session";
import { getSiteSettings } from "@/lib/data/storefront";
import { isCommercialCheckoutEnabled } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import type { Address } from "@/types/database";

export const metadata: Metadata = {
  title: "Checkout",
};

async function CheckoutContent() {
  const session = await requireCustomerSession("/checkout");
  const settings = await getSiteSettings();

  if (!isCommercialCheckoutEnabled()) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 p-6 shadow-sm space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <h2 className="font-serif text-xl font-bold text-navy-900">
              Online Checkout Temporarily Unavailable
            </h2>
            <p className="mt-1.5 text-sm text-navy-800">
              Our online Razorpay gateway is currently in <strong>Test Mode</strong> and disabled for commercial customer orders. No real-money charges are enabled yet.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          <a
            href={`https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent(
              "Hello Trimitra Publication, I would like to place an order for BAMS books."
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Order via WhatsApp</span>
          </a>
          <Link
            href="/contact"
            className="inline-flex min-h-11 items-center rounded-lg border border-beige-300 bg-white px-5 text-sm font-semibold text-navy-900 hover:bg-beige-100"
          >
            Contact Publisher
          </Link>
          <Link
            href="/cart"
            className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold text-navy-800 hover:underline"
          >
            Back to Cart
          </Link>
        </div>
      </div>
    );
  }

  const supabase = await createServerSupabaseClient();

  const [profileRes, addressesRes] = await Promise.all([
    supabase.from("users").select("full_name, phone").eq("id", session.userId).maybeSingle(),
    supabase
      .from("addresses")
      .select("*")
      .eq("user_id", session.userId)
      .order("is_default", { ascending: false }),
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
