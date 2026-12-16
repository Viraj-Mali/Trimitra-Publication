"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "Are these physical printed books or eBooks?",
    a: "All books listed on Trimitra Publication are physical printed books shipped across India via tracked courier. Sample PDF previews are available on book pages so you can inspect sample chapters before ordering.",
  },
  {
    q: "What payment methods are accepted?",
    a: "We accept secure online payments via Razorpay, supporting UPI, Google Pay, PhonePe, Debit Cards, Credit Cards, and Net Banking. Cash on Delivery (COD) is currently not enabled.",
  },
  {
    q: "Do I need an account to place an order?",
    a: "Yes, customer login is required before checkout so you can access your order history, download official PDF invoices, track courier AWB numbers, and submit return requests anytime.",
  },
  {
    q: "How long does courier delivery take?",
    a: "Orders are typically confirmed and packed within 1–2 business days and delivered in 3–7 business days depending on your Indian PIN code.",
  },
  {
    q: "How can I track my order?",
    a: "Visit the Track Order page and enter your Order Number (e.g. ORD0001) along with your email or mobile number, or view live tracking directly from My Orders in your account.",
  },
  {
    q: "What languages are the books available in?",
    a: "Our medical and BAMS books are published across multiple languages including English, Marathi, Hindi, and Sanskrit. You can filter by language on the All Books page.",
  },
  {
    q: "What if I receive a damaged or incorrect book?",
    a: "If a printed book arrives damaged or incorrect, you can submit a return request from your My Orders page after delivery. Approved returns are eligible for replacement or online refund.",
  },
];

export default function FaqPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-beige-300 pb-6">
        <h1 className="font-serif text-3xl font-bold text-navy-900">
          Frequently Asked Questions
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Answers about BAMS printed editions, online payments, courier shipping, and returns.
        </p>
      </div>

      <div className="mt-8 space-y-3">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          const panelId = `faq-panel-${idx}`;
          return (
            <div
              key={item.q}
              className="rounded-2xl border border-beige-300 bg-white shadow-sm"
            >
              <h2>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left font-serif text-base font-bold text-navy-900 sm:text-lg"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-navy-700 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </h2>
              <div
                id={panelId}
                hidden={!isOpen}
                className="border-t border-beige-200 px-5 py-4 text-sm leading-relaxed text-navy-800"
              >
                {item.a}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-10 rounded-2xl border border-beige-300 bg-beige-100 p-6 text-center">
        <p className="font-serif text-lg font-bold text-navy-900">
          Still have questions?
        </p>
        <p className="mt-1 text-sm text-muted">
          Contact Trimitra Publication directly via email or WhatsApp.
        </p>
        <Link
          href="/contact"
          className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white"
        >
          Contact Support
        </Link>
      </div>
    </div>
  );
}
