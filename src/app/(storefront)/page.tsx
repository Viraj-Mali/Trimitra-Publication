import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Languages,
  ShieldCheck,
  Truck,
} from "lucide-react";
import {
  getActiveCategories,
  getBooks,
  getSiteSettings,
} from "@/lib/data/storefront";
import { BookCard } from "@/components/storefront/BookCard";
import { isSupabaseConfigured } from "@/lib/env";

async function HomeContent() {
  const [settings, categories, featuredBooks, allBooks] = await Promise.all([
    getSiteSettings(),
    getActiveCategories(),
    getBooks({ featuredOnly: true, limit: 8 }),
    getBooks({ limit: 10 }),
  ]);

  const showcaseBooks = featuredBooks.length > 0 ? featuredBooks : allBooks;

  return (
    <div>
      {/* Editorial Hero */}
      <section className="border-b border-beige-300 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-20">
          <div className="space-y-6 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold-500/40 bg-navy-800/80 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-beige-100">
              <Award className="h-3.5 w-3.5 text-gold-500" aria-hidden="true" />
              Official Storefront — {settings.brand_name}
            </span>
            <h1 className="font-serif text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
              Authoritative BAMS &amp; Ayurvedic Medical Textbooks
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-beige-200 sm:text-lg">
              {settings.tagline}. Clear, structured, exam-oriented printed books
              crafted for BAMS students, Ayurvedic scholars, and health-conscious
              readers across India.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/books"
                className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-beige-100 px-6 py-3 text-sm font-bold text-navy-950 transition hover:bg-white"
              >
                <span>Browse All Books</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/combos"
                className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-beige-300/40 bg-navy-800/60 px-6 py-3 text-sm font-semibold text-white transition hover:bg-navy-800"
              >
                <span>Explore Combo Offers</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-beige-300/20 bg-white/10 p-6 backdrop-blur-sm">
              <p className="font-serif text-lg font-bold text-beige-100">
                Why Students &amp; Practitioners Choose {settings.brand_name}
              </p>
              <ul className="mt-4 space-y-3 text-sm text-beige-200">
                <li className="flex items-start gap-2.5">
                  <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden="true" />
                  <span>
                    Curriculum-aligned BAMS volumes with sample PDF previews before you buy.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Languages className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden="true" />
                  <span>
                    Published across English, Marathi, Hindi, and Sanskrit editions.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden="true" />
                  <span>
                    Verified Razorpay online checkout (UPI, Google Pay, PhonePe, Cards, Net Banking).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden="true" />
                  <span>
                    Tracked pan-India courier shipping with live AWB tracking links.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Published Books Showcase */}
      <section
        aria-labelledby="books-showcase-heading"
        className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="books-showcase-heading"
              className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl"
            >
              Published Medical Books
            </h2>
            <p className="mt-1 text-sm text-muted">
              Explore our printed editions, preview sample pages, and order directly.
            </p>
          </div>
          <Link
            href="/books"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4 hover:text-navy-700"
          >
            <span>View Full Catalog</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {showcaseBooks.length > 0 ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {showcaseBooks.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-beige-300 bg-white p-8 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-navy-700" aria-hidden="true" />
            <h3 className="mt-3 font-serif text-lg font-bold text-navy-900">
              {isSupabaseConfigured()
                ? "Catalog Ready for Your 10 BAMS Books"
                : "Connect Supabase to Publish Your 10 Books"}
            </h3>
            <p className="mx-auto mt-2 max-w-xl text-sm text-muted">
              {isSupabaseConfigured()
                ? "Sign in to the Admin Dashboard to upload your book covers, descriptions, prices, stock quantities, and sample PDFs."
                : "Add your NEXT_PUBLIC_SUPABASE_URL and keys in .env.local, run the SQL migrations in supabase/migrations/, and upload your books from the Admin Dashboard."}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Link
                href="/admin/books/new"
                className="inline-flex min-h-11 items-center rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-800"
              >
                Open Admin Book Manager
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* BAMS Categories Grid */}
      <section
        aria-labelledby="categories-heading"
        className="border-y border-beige-300 bg-beige-100/80 py-12"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2
              id="categories-heading"
              className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl"
            >
              Browse by BAMS Subject
            </h2>
            <p className="mt-1 text-sm text-muted">
              Structured across core Ayurvedic classical and clinical disciplines.
            </p>
          </div>

          <div className="mt-7 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/books?category=${encodeURIComponent(cat.slug)}`}
                className="flex flex-col justify-between rounded-xl border border-beige-300 bg-white p-4 transition hover:border-navy-800 hover:shadow-sm"
              >
                <span className="font-serif text-base font-bold text-navy-900">
                  {cat.name}
                </span>
                <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-gold-600">
                  Explore books <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Author Spotlight */}
      <section
        aria-labelledby="author-spotlight-heading"
        className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
      >
        <div className="grid gap-8 rounded-2xl border border-beige-300 bg-white p-6 shadow-sm sm:p-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-gold-600">
              About the Author &amp; Publisher
            </p>
            <h2
              id="author-spotlight-heading"
              className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl"
            >
              {settings.author_name}
            </h2>
            <p className="text-sm font-semibold text-navy-700">
              {settings.author_qualifications}
            </p>
            <p className="text-base leading-relaxed text-navy-800">
              {settings.author_bio}
            </p>
          </div>
          <div className="flex flex-col gap-3 lg:col-span-4 lg:items-end">
            <Link
              href="/about-author"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-800"
            >
              Read Author Profile
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-beige-300 bg-beige-50 px-5 text-sm font-semibold text-navy-900 hover:bg-beige-200"
            >
              Bulk / College Orders Inquiry
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted">
          Loading Trimitra Publication storefront...
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
