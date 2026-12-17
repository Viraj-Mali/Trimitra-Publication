import { Suspense } from "react";
import Link from "next/link";
import { CartProvider } from "@/hooks/useCart";
import { publicEnv } from "@/lib/env";
import { getSiteSettings } from "@/lib/data/storefront";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { HeaderSessionActions } from "@/components/layout/HeaderSessionActions";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { CartDrawer } from "@/components/storefront/CartDrawer";
import { WhatsAppButton } from "@/components/storefront/WhatsAppButton";

async function StorefrontFooterSlot() {
  const settings = await getSiteSettings();
  return (
    <>
      <StorefrontFooter settings={settings} />
      <CartDrawer freeShippingThreshold={settings.free_shipping_threshold} />
      <WhatsAppButton whatsappNumber={settings.whatsapp_number} />
    </>
  );
}

export default function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CartProvider>
      <a
        href="#main-content"
        className="visually-hidden fixed left-3 top-3 z-50 rounded-md bg-navy-900 px-4 py-2 text-sm font-semibold text-white shadow-lg"
      >
        Skip to main content
      </a>
      <Suspense fallback={<div className="h-24 border-b border-beige-300 bg-white" />}>
        <StorefrontHeader
          brandName={publicEnv.appName}
          userSlot={
            <Suspense
              fallback={
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white"
                >
                  Login
                </Link>
              }
            >
              <HeaderSessionActions />
            </Suspense>
          }
        />
      </Suspense>
      <main id="main-content" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <Suspense fallback={<div className="h-48 bg-navy-950" />}>
        <StorefrontFooterSlot />
      </Suspense>
    </CartProvider>
  );
}
