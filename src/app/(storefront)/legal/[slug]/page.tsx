import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSiteSettings } from "@/lib/data/storefront";
import type { SiteSettings } from "@/types/database";

type LegalSlug =
  | "privacy-policy"
  | "terms-and-conditions"
  | "shipping-policy"
  | "cancellation-policy"
  | "return-refund-policy";

function getLegalDocument(slug: string, settings: SiteSettings) {
  const docs: Record<
    LegalSlug,
    { title: string; sections: Array<{ heading: string; body: string }> }
  > = {
    "privacy-policy": {
      title: "Privacy Policy",
      sections: [
        {
          heading: "1. Information We Collect",
          body: `${settings.brand_name} collects your name, email address, mobile number, and delivery address solely to process book orders, generate invoices, and coordinate courier delivery.`,
        },
        {
          heading: "2. Payment Security",
          body: "Online payments are processed securely through Razorpay. We do not store your credit/debit card numbers, UPI PINs, or net banking credentials on our servers.",
        },
        {
          heading: "3. Data Sharing & Protection",
          body: "Your shipping information is shared only with authorized courier partners (such as Shiprocket) for parcel dispatch and delivery tracking. For privacy requests, email " + settings.support_email + ".",
        },
      ],
    },
    "terms-and-conditions": {
      title: "Terms and Conditions",
      sections: [
        {
          heading: "1. Use of Website & Orders",
          body: `By placing an order on ${settings.brand_name}, you confirm that your delivery address and contact information are accurate and that you are authorized to use the selected online payment method.`,
        },
        {
          heading: "2. Intellectual Property & Copyright",
          body: "All printed books, sample PDFs, diagrams, cover designs, and editorial material published by Trimitra Publication are protected by Indian copyright law. Unauthorized reproduction or distribution is prohibited.",
        },
        {
          heading: "3. Medical & Educational Disclaimer",
          body: "Our publications are intended for BAMS academic study, reference, and general educational reading. Content should not replace qualified clinical diagnosis or individualized medical advice.",
        },
      ],
    },
    "shipping-policy": {
      title: "Shipping Policy",
      sections: [
        {
          heading: "1. Dispatch & Processing Time",
          body: "Verified orders are packed and handed over to courier partners (via Shiprocket or registered courier services) within 1–2 business days.",
        },
        {
          heading: "2. Delivery Timeline & Charges",
          body: `Delivery typically takes 3–7 business days across serviceable Indian PIN codes. Shipping charges are calculated at checkout based on parcel weight and destination (standard fallback fee ₹${settings.flat_shipping_fee}, free above ₹${settings.free_shipping_threshold}).`,
        },
        {
          heading: "3. Tracking Information",
          body: "Once shipped, your AWB tracking number and live courier tracking link are emailed and displayed inside My Orders and the Track Order page.",
        },
      ],
    },
    "cancellation-policy": {
      title: "Cancellation Policy",
      sections: [
        {
          heading: "1. Before Dispatch",
          body: `You may request order cancellation before the parcel is packed/shipped by contacting ${settings.support_email} or WhatsApp with your Order Number.`,
        },
        {
          heading: "2. After Dispatch",
          body: "Once a shipment has been handed over to the courier and an AWB is generated, cancellation is not possible; please refer to our Return and Refund Policy upon delivery.",
        },
        {
          heading: "3. Admin Cancellation",
          body: "If an order cannot be fulfilled due to stock unavailability or unserviceable PIN code, a full refund is initiated to the original payment source.",
        },
      ],
    },
    "return-refund-policy": {
      title: "Return and Refund Policy",
      sections: [
        {
          heading: "1. Eligible Returns",
          body: "Physical printed books are eligible for return within 7 days of delivery if you receive a damaged copy, misprinted pages, or the wrong book.",
        },
        {
          heading: "2. How to Request a Return",
          body: "Sign in to My Orders, open your delivered order, and submit a Return Request explaining the issue. Our team reviews requests within 24–48 business hours.",
        },
        {
          heading: "3. Refund Processing",
          body: "Approved refunds are credited back to your original online payment method via Razorpay within 5–7 business days.",
        },
      ],
    },
  };

  return docs[slug as LegalSlug] ?? null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const doc = getLegalDocument(slug, {
    brand_name: "Trimitra Publication",
    tagline: "",
    author_name: "",
    author_bio: "",
    author_qualifications: "",
    support_email: "support@trimitrapublication.in",
    whatsapp_number: "",
    support_phone: "",
    address: "",
    gst_rate_percent: 0,
    flat_shipping_fee: 50,
    free_shipping_threshold: 999,
    low_stock_threshold: 5,
  });
  return { title: doc ? doc.title : "Policy" };
}

async function LegalContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, settings] = await Promise.all([params, getSiteSettings()]);
  const doc = getLegalDocument(slug, settings);
  if (!doc) {
    notFound();
  }

  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-beige-300 bg-white p-8 shadow-sm sm:p-10 space-y-6">
        <div className="border-b border-beige-200 pb-4">
          <p className="text-xs font-bold uppercase tracking-wider text-gold-600">
            {settings.brand_name} • Legal &amp; Compliance
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-navy-900">
            {doc.title}
          </h1>
        </div>

        <div className="space-y-6">
          {doc.sections.map((sec) => (
            <section key={sec.heading} className="space-y-2">
              <h2 className="font-serif text-xl font-bold text-navy-900">
                {sec.heading}
              </h2>
              <p className="text-base leading-relaxed text-navy-800">
                {sec.body}
              </p>
            </section>
          ))}
        </div>
      </div>
    </article>
  );
}

export default function LegalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted">Loading policy...</p>}>
      <LegalContent params={params} />
    </Suspense>
  );
}
