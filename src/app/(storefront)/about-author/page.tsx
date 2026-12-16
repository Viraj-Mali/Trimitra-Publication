import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Award, BookOpen, CheckCircle2, Mail } from "lucide-react";
import { getBooks, getSiteSettings } from "@/lib/data/storefront";

export const metadata: Metadata = {
  title: "About Author",
};

async function AboutAuthorContent() {
  const [settings, books] = await Promise.all([
    getSiteSettings(),
    getBooks({ limit: 10 }),
  ]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
      <section className="rounded-2xl border border-beige-300 bg-white p-8 shadow-sm sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-beige-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-gold-600">
          <Award className="h-4 w-4" aria-hidden="true" />
          <span>Author &amp; Publisher Profile</span>
        </div>

        <h1 className="mt-4 font-serif text-3xl font-bold text-navy-900 sm:text-4xl">
          {settings.author_name}
        </h1>
        <p className="mt-1 text-base font-semibold text-navy-700">
          {settings.author_qualifications} • {settings.brand_name}
        </p>

        <p className="mt-5 text-base leading-relaxed text-navy-800 whitespace-pre-line">
          {settings.author_bio}
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-beige-200 bg-beige-50 p-4">
            <p className="text-2xl font-bold text-navy-900">
              {books.length > 0 ? books.length : "10+"}
            </p>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Medical Volumes
            </p>
          </div>
          <div className="rounded-xl border border-beige-200 bg-beige-50 p-4">
            <p className="text-2xl font-bold text-navy-900">Multilingual</p>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              English • Marathi • Hindi
            </p>
          </div>
          <div className="rounded-xl border border-beige-200 bg-beige-50 p-4">
            <p className="text-2xl font-bold text-navy-900">BAMS Focused</p>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Syllabus &amp; Clinical Clarity
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-beige-300 bg-beige-100/70 p-8">
        <h2 className="font-serif text-2xl font-bold text-navy-900">
          Publishing Standards &amp; Medical Integrity
        </h2>
        <ul className="mt-4 space-y-3 text-sm text-navy-800">
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              Original academic compilation aligned with classical Ayurvedic Samhitas and contemporary BAMS curriculum requirements.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              Clear diagrams, structured revision tables, and sample PDF previews provided transparently before purchase.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              Published with proper ISBN registration workflow and strict editorial review.
            </span>
          </li>
        </ul>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/books"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-800"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Explore Published Books</span>
          </Link>
          <Link
            href="/contact"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-beige-300 bg-white px-5 text-sm font-semibold text-navy-900 hover:bg-beige-50"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            <span>Contact Author / Publisher</span>
          </Link>
        </div>
      </section>
    </div>
  );
}

export default function AboutAuthorPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-muted">
          Loading author profile...
        </div>
      }
    >
      <AboutAuthorContent />
    </Suspense>
  );
}
