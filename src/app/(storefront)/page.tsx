import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Layers,
  MessageCircle,
  ShieldCheck,
  Truck,
} from "lucide-react";
import {
  BAMS_SUBJECTS_BY_YEAR,
  getActiveCombos,
  getBooks,
  getSiteSettings,
} from "@/lib/data/storefront";
import { BookCard } from "@/components/storefront/BookCard";
import { ComboCard } from "@/components/storefront/ComboCard";
import { formatINR } from "@/lib/utils/format";

async function HomeContent() {
  const [settings, featuredBooks, allBooks, combos] =
    await Promise.all([
      getSiteSettings(),
      getBooks({ featuredOnly: true, limit: 8 }),
      getBooks({ limit: 10 }),
      getActiveCombos(),
    ]);

  const showcaseBooks = featuredBooks.length > 0 ? featuredBooks : allBooks;
  const preferredSlugs = [
    "padartha-vigyan-navigator",
    "samhita-adhyayan-navigator",
    "sanskrit-navigator",
  ];
  const preferredCovers = preferredSlugs
    .map((slug) => showcaseBooks.find((b) => b.slug === slug))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));
  const heroCovers =
    preferredCovers.length === 3 ? preferredCovers : showcaseBooks.slice(0, 3);
  const featuredCombo = combos[0] ?? null;
  const comboMrp = featuredCombo
    ? (featuredCombo.combo_items ?? []).reduce(
        (sum, ci) => sum + Number(ci.book?.mrp ?? 0) * ci.quantity,
        0
      )
    : 2793;

  return (
    <div>
      {/* Editorial Hero */}
      <section className="border-b border-beige-300 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:gap-10 sm:px-6 sm:py-12 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-16">
          <div className="space-y-4 sm:space-y-5 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold-500/40 bg-navy-800/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-beige-100 sm:text-xs">
              <Award className="h-3.5 w-3.5 text-gold-500" aria-hidden="true" />
              Official Storefront — {settings.brand_name}
            </span>
            <h1 className="font-serif text-2xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
              Authoritative BAMS &amp; Ayurvedic Medical Textbooks
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-beige-200 sm:text-base lg:text-lg">
              {settings.tagline}. Clear, structured, exam-oriented printed books
              crafted for BAMS students, Ayurvedic scholars, and health-conscious
              readers across India.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1 sm:flex sm:flex-wrap sm:gap-3">
              <Link
                href="/books"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-beige-100 px-4 py-2.5 text-xs font-bold text-navy-950 transition hover:bg-white sm:min-h-12 sm:px-6 sm:text-sm"
              >
                <span>Browse All Books</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                href="/combos"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-beige-300/40 bg-navy-800/60 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-navy-800 sm:min-h-12 sm:px-6 sm:text-sm"
              >
                <span>7-Book Combo ₹1,999</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-beige-300/20 bg-white/10 p-3.5 backdrop-blur-sm sm:p-6">
              {heroCovers.length > 0 ? (
                <div className="grid grid-cols-3 gap-3">
                  {heroCovers.map((book, idx) => {
                    const img =
                      book.book_images?.find((i) => i.is_primary)?.image_url ||
                      book.book_images?.[0]?.image_url;
                    return (
                      <Link
                        key={book.id}
                        href={`/books/${book.slug}`}
                        className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-beige-200/30 bg-navy-950 shadow-lg transition hover:-translate-y-1"
                      >
                        {img ? (
                          <Image
                            src={img}
                            alt={book.title}
                            fill
                            priority={idx === 0}
                            fetchPriority={idx === 0 ? "high" : undefined}
                            sizes="(max-width: 1024px) 28vw, 140px"
                            className="object-cover transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center p-2 text-center text-xs font-semibold text-beige-100">
                            {book.title}
                          </div>
                        )}
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center justify-center py-6">
                  <Image
                    src="/brand/trimitra-logo.png"
                    alt={settings.brand_name}
                    width={160}
                    height={160}
                    priority
                    className="rounded-2xl bg-white p-3 shadow-md"
                  />
                </div>
              )}

              <div className="mt-4 rounded-xl border border-gold-500/40 bg-navy-950/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gold-500">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    7-Book BAMS 1st Year Set
                  </span>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
                    Save {formatINR(Math.max(0, comboMrp - Number(featuredCombo?.combo_price ?? 1999)))}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="text-2xl font-bold text-white">
                    {formatINR(featuredCombo?.combo_price ?? 1999)}
                  </span>
                  <span className="text-sm text-beige-300 line-through">
                    {formatINR(comboMrp || 2793)}
                  </span>
                  <span className="text-xs text-beige-200">
                    • Each book {formatINR(299)} (MRP {formatINR(399)})
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-beige-200">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-gold-500" aria-hidden="true" />
                  Razorpay Verified
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-gold-500" aria-hidden="true" />
                  Free Shipping on Combos
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Immediate Trust & Value Strip */}
      <section
        aria-label="Storefront highlights"
        className="border-b border-beige-300 bg-white"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-3 px-4 py-4 text-xs sm:px-6 lg:grid-cols-4 lg:gap-6 lg:px-8 sm:text-sm">
          <div className="flex items-center gap-2.5">
            <Award className="h-5 w-5 shrink-0 text-gold-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-navy-900">NCISM 1st Year Syllabus</p>
              <p className="text-[11px] text-muted">Marathi Medium Navigator Series</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Truck className="h-5 w-5 shrink-0 text-gold-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-navy-900">Free Shipping ≥ ₹999</p>
              <p className="text-[11px] text-muted">Tracked Pan-India Courier</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-gold-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-navy-900">100% Secure Checkout</p>
              <p className="text-[11px] text-muted">UPI, GPay, PhonePe &amp; Cards</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 shrink-0 text-gold-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-navy-900">Direct Publisher Price</p>
              <p className="text-[11px] text-muted">Save 28% on 7-Book Bundle</p>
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
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4 hover:text-navy-700"
          >
            <span>View Full Catalog</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {showcaseBooks.length > 0 ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
            {showcaseBooks.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-beige-300 bg-white p-8 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-navy-700" aria-hidden="true" />
            <h3 className="mt-3 font-serif text-lg font-bold text-navy-900">
              New Printed Editions Restocking Soon
            </h3>
            <p className="mx-auto mt-2 max-w-xl text-sm text-muted">
              Our NCISM BAMS Navigator volumes are temporarily being updated. Message us on WhatsApp or send an inquiry for immediate student &amp; college bulk orders.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <a
                href={`https://wa.me/${settings.whatsapp_number.replace(/\D/g, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Order via WhatsApp</span>
              </a>
              <Link
                href="/contact"
                className="inline-flex min-h-11 items-center rounded-lg border border-beige-300 bg-beige-50 px-5 text-sm font-semibold text-navy-900 hover:bg-beige-200"
              >
                Contact Publisher
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Complete BAMS Combo Spotlight */}
      {combos.length > 0 && (
        <section
          aria-labelledby="combo-spotlight-heading"
          className="border-t border-beige-300 bg-white py-12"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2
                  id="combo-spotlight-heading"
                  className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl"
                >
                  Complete BAMS Combo Value Sets
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Save more when you order the full NCISM 1st Year Navigator 7-book bundle together.
                </p>
              </div>
              <Link
                href="/combos"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4 hover:text-navy-700"
              >
                <span>View All Combos</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <div
              className={`mt-8 grid gap-6 ${
                combos.length === 1 ? "max-w-3xl" : "lg:grid-cols-2"
              }`}
            >
              {combos.slice(0, 2).map((combo) => (
                <ComboCard key={combo.id} combo={combo} />
              ))}
            </div>
          </div>
        </section>
      )}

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
              Organized by NCISM BAMS 1st Year and 2nd Year subjects.
            </p>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-xs sm:p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-gold-600">
                1st Year BAMS
              </p>
              <h3 className="mt-1 font-serif text-lg font-bold text-navy-900">
                First Professional Subjects
              </h3>
              <div className="mt-4 flex flex-wrap gap-2">
                {BAMS_SUBJECTS_BY_YEAR.firstYear.map((sub, idx) => (
                  <Link
                    key={`yr1-${sub.slug}`}
                    href={`/books?category=${encodeURIComponent(sub.slug)}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-beige-300 bg-beige-50 px-4 py-2 text-sm font-semibold text-navy-900 transition hover:border-navy-800 hover:bg-navy-900 hover:text-white"
                  >
                    <span className="text-xs text-muted">{idx + 1}.</span>
                    <span>{sub.name}</span>
                    <ArrowRight className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-xs sm:p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-gold-600">
                2nd Year BAMS
              </p>
              <h3 className="mt-1 font-serif text-lg font-bold text-navy-900">
                Second Professional Subjects
              </h3>
              <div className="mt-4 flex flex-wrap gap-2">
                {BAMS_SUBJECTS_BY_YEAR.secondYear.map((sub, idx) => (
                  <Link
                    key={`yr2-${sub.slug}`}
                    href={`/books?category=${encodeURIComponent(sub.slug)}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-beige-300 bg-beige-50 px-4 py-2 text-sm font-semibold text-navy-900 transition hover:border-navy-800 hover:bg-navy-900 hover:text-white"
                  >
                    <span className="text-xs text-muted">{idx + 1}.</span>
                    <span>{sub.name}</span>
                    <ArrowRight className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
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

function HomeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading storefront">
      {/* Matched Editorial Hero Skeleton */}
      <section className="border-b border-beige-300 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:gap-10 sm:px-6 sm:py-12 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-16">
          <div className="space-y-4 sm:space-y-5 lg:col-span-7">
            <div className="h-6 w-56 rounded-full bg-navy-800/80" />
            <div className="space-y-2.5">
              <div className="h-8 w-11/12 rounded-lg bg-white/15 sm:h-11" />
              <div className="h-8 w-3/4 rounded-lg bg-white/15 sm:h-11" />
            </div>
            <div className="space-y-2">
              <div className="h-4 w-full max-w-xl rounded bg-white/10" />
              <div className="h-4 w-5/6 max-w-lg rounded bg-white/10" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1 sm:flex sm:flex-wrap sm:gap-3">
              <div className="h-11 rounded-lg bg-beige-100/20 sm:h-12 sm:w-44" />
              <div className="h-11 rounded-lg bg-navy-800/60 sm:h-12 sm:w-44" />
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-beige-300/20 bg-white/10 p-3.5 sm:p-6">
              <div className="grid grid-cols-3 gap-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="aspect-[3/4] rounded-xl border border-beige-200/20 bg-navy-950/80"
                  />
                ))}
              </div>
              <div className="mt-4 h-20 rounded-xl border border-gold-500/30 bg-navy-950/70 p-4" />
              <div className="mt-4 h-4 w-full rounded bg-white/10" />
            </div>
          </div>
        </div>
      </section>

      {/* Matched Trust Strip Skeleton */}
      <section className="border-b border-beige-300 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-6 sm:px-6 lg:grid-cols-4 lg:px-8">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-11 rounded-xl bg-beige-100" />
          ))}
        </div>
      </section>

      {/* Matched Books Grid Skeleton */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-64 rounded bg-beige-200" />
            <div className="h-4 w-80 max-w-full rounded bg-beige-100" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="overflow-hidden rounded-xl border border-beige-300/80 bg-white sm:rounded-2xl"
            >
              <div className="aspect-[3/4] w-full bg-beige-100" />
              <div className="space-y-2 p-3 sm:p-4">
                <div className="h-3 w-20 rounded bg-beige-100" />
                <div className="h-5 w-4/5 rounded bg-beige-200" />
                <div className="h-6 w-24 rounded bg-beige-100" />
                <div className="h-10 w-full rounded-lg bg-beige-200" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}
