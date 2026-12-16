import { Suspense } from "react";
import type { Metadata } from "next";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { getSiteSettings } from "@/lib/data/storefront";
import { ContactForm } from "@/components/storefront/ContactForm";

export const metadata: Metadata = {
  title: "Contact Us",
};

async function ContactContent() {
  const settings = await getSiteSettings();
  const waDigits = settings.whatsapp_number.replace(/\D/g, "") || "919999999999";

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-6">
          <div>
            <h1 className="font-serif text-3xl font-bold text-navy-900">
              Contact {settings.brand_name}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Need help with an order, bulk college textbook orders, or book inquiries? Reach out via the form, email, or WhatsApp.
            </p>
          </div>

          <div className="space-y-4 rounded-2xl border border-beige-300 bg-white p-6 shadow-sm text-sm">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-5 w-5 text-navy-800" aria-hidden="true" />
              <div>
                <p className="font-bold text-navy-900">Email</p>
                <a
                  href={`mailto:${settings.support_email}`}
                  className="text-navy-700 underline"
                >
                  {settings.support_email}
                </a>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 h-5 w-5 text-navy-800" aria-hidden="true" />
              <div>
                <p className="font-bold text-navy-900">Phone</p>
                <p className="text-navy-800">{settings.support_phone}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 text-navy-800" aria-hidden="true" />
              <div>
                <p className="font-bold text-navy-900">Publisher Location</p>
                <p className="text-navy-800">{settings.address}</p>
              </div>
            </div>

            <a
              href={`https://wa.me/${waDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-beige-300 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="mb-5 font-serif text-xl font-bold text-navy-900">
            Send Us a Message
          </h2>
          <ContactForm />
        </div>
      </div>
    </div>
  );
}

export default function ContactPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted">Loading contact page...</p>}>
      <ContactContent />
    </Suspense>
  );
}
