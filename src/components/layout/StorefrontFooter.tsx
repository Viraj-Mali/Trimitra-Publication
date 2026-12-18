import Image from "next/image";
import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { CopyrightYear } from "@/components/layout/CopyrightYear";
import { BAMS_SUBJECTS_BY_YEAR } from "@/lib/data/storefront";
import type { SiteSettings } from "@/types/database";

const LEGAL_LINKS = [
  { href: "/legal/shipping-policy", label: "Shipping Policy" },
  { href: "/legal/payment-policy", label: "Payment Policy" },
  { href: "/legal/return-refund-policy", label: "Return & Refund Policy" },
  { href: "/legal/privacy-policy", label: "Privacy Policy" },
  { href: "/legal/terms-and-conditions", label: "Terms & Conditions" },
  { href: "/legal/cancellation-policy", label: "Cancellation Policy" },
];

export function StorefrontFooter({ settings }: { settings: SiteSettings }) {
  return (
    <footer className="mt-auto border-t border-beige-300 bg-navy-950 text-beige-100">
      <div className="mx-auto max-w-7xl px-4 pt-12 pb-24 sm:px-6 sm:pb-12 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand Column */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-sm">
                <Image
                  src="/brand/trimitra-logo.png"
                  alt={`${settings.brand_name} logo`}
                  width={44}
                  height={44}
                  className="h-full w-full object-contain"
                />
              </span>
              <div>
                <p className="font-serif text-lg font-bold text-white">
                  {settings.brand_name}
                </p>
                <p className="text-xs text-beige-300">{settings.tagline}</p>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-beige-200/85">
              Trusted publisher of BAMS textbooks, Ayurvedic clinical guides, and
              exam-ready reference volumes in multiple Indian languages.
            </p>
            <div className="space-y-2 text-xs text-beige-200/85">
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-gold-500" aria-hidden="true" />
                <a
                  href={`mailto:${settings.support_email}`}
                  className="hover:text-white hover:underline"
                >
                  {settings.support_email}
                </a>
              </p>
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-gold-500" aria-hidden="true" />
                <span>{settings.support_phone}</span>
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-gold-500" aria-hidden="true" />
                <span>{settings.address}</span>
              </p>
            </div>
          </div>

          {/* Storefront Links */}
          <div>
            <h2 className="font-serif text-sm font-bold uppercase tracking-wider text-white">
              Bookstore
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-beige-200/90">
              <li>
                <Link href="/books" className="inline-flex py-1 hover:text-white hover:underline">
                  All Books
                </Link>
              </li>
              <li>
                <Link href="/combos" className="inline-flex py-1 hover:text-white hover:underline">
                  Combo Offers
                </Link>
              </li>
              <li>
                <Link
                  href="/about-author"
                  className="inline-flex py-1 hover:text-white hover:underline"
                >
                  About Author
                </Link>
              </li>
              <li>
                <Link
                  href="/account/orders"
                  className="inline-flex py-1 hover:text-white hover:underline"
                >
                  My Orders
                </Link>
              </li>
              <li>
                <Link
                  href="/track-order"
                  className="inline-flex py-1 hover:text-white hover:underline"
                >
                  Track Order
                </Link>
              </li>
              <li>
                <Link href="/contact" className="inline-flex py-1 hover:text-white hover:underline">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link href="/faq" className="inline-flex py-1 hover:text-white hover:underline">
                  Frequently Asked Questions
                </Link>
              </li>
            </ul>
          </div>

          {/* BAMS Categories */}
          <div>
            <h2 className="font-serif text-sm font-bold uppercase tracking-wider text-white">
              BAMS Subjects
            </h2>
            <div className="mt-4 space-y-4 text-sm text-beige-200/90">
              <div>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-gold-500">
                  1st Year
                </p>
                <ul className="space-y-1.5">
                  {BAMS_SUBJECTS_BY_YEAR.firstYear.map((cat) => (
                    <li key={`f-yr1-${cat.slug}`}>
                      <Link
                        href={`/books?category=${cat.slug}`}
                        className="hover:text-white hover:underline"
                      >
                        {cat.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-gold-500">
                  2nd Year
                </p>
                <ul className="space-y-1.5">
                  {BAMS_SUBJECTS_BY_YEAR.secondYear.map((cat) => (
                    <li key={`f-yr2-${cat.slug}`}>
                      <Link
                        href={`/books?category=${cat.slug}`}
                        className="hover:text-white hover:underline"
                      >
                        {cat.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Legal & Policies */}
          <div>
            <h2 className="font-serif text-sm font-bold uppercase tracking-wider text-white">
              Legal &amp; Policies
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-beige-200/90">
              {LEGAL_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="hover:text-white hover:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-5 rounded-lg border border-navy-700 bg-navy-900/70 p-3 text-xs leading-relaxed text-beige-200/80">
              Medical Disclaimer: Books published are intended for academic study
              and professional reference. Not a substitute for licensed clinical
              consultation.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-navy-800 pt-6 text-xs text-beige-300 sm:flex-row">
          <p>
            © <CopyrightYear /> {settings.brand_name}. All rights
            reserved.
          </p>
          <p>Online Payments via Razorpay • Courier Delivery via Shiprocket</p>
        </div>
      </div>
    </footer>
  );
}
