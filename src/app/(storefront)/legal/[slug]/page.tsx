import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSiteSettings } from "@/lib/data/storefront";
import type { SiteSettings } from "@/types/database";

type LegalSlug =
  | "privacy-policy"
  | "terms-and-conditions"
  | "shipping-policy"
  | "payment-policy"
  | "cancellation-policy"
  | "return-refund-policy";

interface LegalSection {
  heading: string;
  body: string;
  bullets?: string[];
}

function getLegalDocument(slug: string, settings: SiteSettings) {
  const docs: Record<
    LegalSlug,
    { title: string; sections: LegalSection[] }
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
          heading: "Shipping and Delivery Policy",
          body: `All physical printed books ordered from ${settings.brand_name} are dispatched directly from our publishing warehouse across India.`,
          bullets: [
            "We deliver books across India, including eligible rural and remote locations.",
            "All orders will be processed after successful payment confirmation.",
            "Orders are generally dispatched within 2–4 business days.",
            "Delivery time may vary depending on the customer's location and courier service.",
            "We use trusted courier partners such as Shiprocket, India Post, DTDC and other available delivery services.",
            "Customers will receive a tracking ID after their order has been dispatched.",
            "Delivery charges will be displayed during checkout before payment.",
            "Home pickup and delivery services are subject to courier availability at the respective PIN codes.",
            "We are not responsible for delays caused by weather conditions, natural disasters or courier-related issues beyond our control.",
          ],
        },
        {
          heading: "Shipping Fee & Tracking",
          body: `Standard courier fee is ₹${settings.flat_shipping_fee} (or weight-based courier rates displayed at checkout), with FREE Pan-India shipping on orders above ₹${settings.free_shipping_threshold}. Track your dispatched parcel anytime inside My Orders or on our Track Order page.`,
        },
      ],
    },
    "payment-policy": {
      title: "Payment Policy",
      sections: [
        {
          heading: "Prepaid Orders & Accepted Payment Methods",
          body: `${settings.brand_name} processes all online book purchases through secure, encrypted payment verification.`,
          bullets: [
            "We accept only prepaid orders.",
            "Cash on Delivery (COD) is not available.",
            "Customers must complete the payment before their order is processed.",
            "Accepted payment methods may include UPI, Google Pay, PhonePe, Debit Cards, Credit Cards and Net Banking, depending on the payment gateway.",
            "Orders will be confirmed only after successful payment verification.",
            "If payment is deducted but the order is not confirmed, customers can contact our support team with the transaction details.",
            "All prices are displayed in Indian Rupees (INR).",
          ],
        },
        {
          heading: "Payment Support",
          body: `For transaction verification or payment assistance, please contact us at ${settings.support_email} or WhatsApp ${settings.support_phone} with your Order Number and payment reference ID.`,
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
          heading: "Return, Replacement & Refund Terms",
          body: `Please review our return and refund terms carefully before placing an order with ${settings.brand_name}.`,
          bullets: [
            "We do not accept returns for books purchased by customers due to a change of mind or personal preference.",
            "Customers are requested to carefully check the book title, edition and description before placing an order.",
            "If a customer receives a damaged, defective or incorrect book, they must contact us within 48 hours of delivery.",
            "Customers must provide clear photographs or an unboxing video as supporting evidence of the issue.",
            "After verification, we will provide an appropriate resolution, which may include a replacement or refund.",
            "Refunds, where approved, will be processed through the original payment method.",
            "Refund processing time may depend on the payment provider or bank.",
            "No return or refund request will be rejected where a remedy is required under applicable consumer protection laws.",
            "For assistance, customers can contact our support team through the contact details provided on our website.",
          ],
        },
        {
          heading: "Support Contact Details",
          body: `To submit supporting photographs/unboxing video within 48 hours of delivery, contact ${settings.support_email} or ${settings.support_phone}, or submit a request via My Orders.`,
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
              {sec.bullets && sec.bullets.length > 0 && (
                <ul className="list-disc space-y-2 pl-5 pt-1 text-base leading-relaxed text-navy-800">
                  {sec.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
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
