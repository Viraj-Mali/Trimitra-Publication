import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { BAMS_SUBJECTS_BY_YEAR, getBooksPaginated } from "@/lib/data/storefront";
import { BookCard } from "@/components/storefront/BookCard";

export const metadata: Metadata = {
  title: "All Books",
};

const LANGUAGES = ["all", "English", "Marathi", "Hindi", "Sanskrit", "Bilingual"];

async function BooksCatalog({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    language?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;
  const query = params.q ?? "";
  const categorySlug = params.category ?? "all";
  const language = params.language ?? "all";
  const sort =
    params.sort === "price_asc" || params.sort === "price_desc"
      ? params.sort
      : "newest";
  const page = Math.max(1, parseInt(params.page || "1", 10) || 1);

  const result = await getBooksPaginated({
    query,
    categorySlug,
    language,
    sort,
    page,
    pageSize: 12,
  });

  const { books, total, totalPages } = result;

  const buildPageHref = (targetPage: number) => {
    const sp = new URLSearchParams();
    if (query) sp.set("q", query);
    if (categorySlug !== "all") sp.set("category", categorySlug);
    if (language !== "all") sp.set("language", language);
    if (sort !== "newest") sp.set("sort", sort);
    sp.set("page", String(targetPage));
    return `/books?${sp.toString()}`;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-beige-300 pb-6">
        <h1 className="font-serif text-3xl font-bold text-navy-900">
          All Medical &amp; BAMS Books
        </h1>
        <p className="mt-1 text-sm text-muted">
          Search by title, author, subject, or ISBN, and filter by BAMS category or language.
        </p>

        {/* Search & Filter Form */}
        <search className="mt-6">
          <form
            action="/books"
            method="GET"
            className="grid grid-cols-2 gap-2.5 rounded-2xl border border-beige-300 bg-white p-3 shadow-sm sm:gap-3 sm:p-4 lg:grid-cols-12"
          >
            <div className="col-span-2 lg:col-span-5">
              <label htmlFor="catalog-q" className="mb-1 block text-xs font-semibold text-navy-900">
                Search Books
              </label>
              <div className="relative">
                <input
                  id="catalog-q"
                  name="q"
                  type="search"
                  defaultValue={query}
                  placeholder="Title, author, ISBN, topic..."
                  className="min-h-11 w-full rounded-lg border border-beige-300 bg-beige-50 pl-3 pr-9 text-sm text-navy-900"
                />
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              </div>
            </div>

            <div className="col-span-1 lg:col-span-3">
              <label htmlFor="catalog-cat" className="mb-1 block text-xs font-semibold text-navy-900">
                Category
              </label>
              <select
                id="catalog-cat"
                name="category"
                defaultValue={categorySlug}
                className="min-h-11 w-full rounded-lg border border-beige-300 bg-beige-50 px-3 text-sm text-navy-900"
              >
                <option value="all">All BAMS Categories</option>
                <optgroup label="1st Year BAMS">
                  {BAMS_SUBJECTS_BY_YEAR.firstYear.map((sub) => (
                    <option key={`yr1-${sub.slug}`} value={sub.slug}>
                      1st Yr — {sub.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="2nd Year BAMS">
                  {BAMS_SUBJECTS_BY_YEAR.secondYear.map((sub) => (
                    <option key={`yr2-${sub.slug}`} value={sub.slug}>
                      2nd Yr — {sub.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div className="col-span-1 lg:col-span-2">
              <label htmlFor="catalog-lang" className="mb-1 block text-xs font-semibold text-navy-900">
                Language
              </label>
              <select
                id="catalog-lang"
                name="language"
                defaultValue={language}
                className="min-h-11 w-full rounded-lg border border-beige-300 bg-beige-50 px-3 text-sm text-navy-900"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang === "all" ? "All Languages" : lang}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 flex items-end gap-2 lg:col-span-2">
              <div className="flex-1">
                <label htmlFor="catalog-sort" className="mb-1 block text-xs font-semibold text-navy-900">
                  Sort
                </label>
                <select
                  id="catalog-sort"
                  name="sort"
                  defaultValue={sort}
                  className="min-h-11 w-full rounded-lg border border-beige-300 bg-beige-50 px-2 text-sm text-navy-900"
                >
                  <option value="newest">Newest</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </div>
              <button
                type="submit"
                className="min-h-11 rounded-lg bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800"
              >
                Apply
              </button>
            </div>
          </form>
        </search>
      </div>

      {/* Results */}
      <div className="mt-8">
        <p className="mb-4 text-sm font-medium text-muted">
          Showing {books.length} of {total} {total === 1 ? "book" : "books"}
          {categorySlug !== "all" ? ` in ${categorySlug}` : ""}
          {language !== "all" ? ` (${language})` : ""}
          {query ? ` matching “${query}”` : ""}
        </p>

        {books.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-beige-300 bg-white p-10 text-center">
            <p className="font-serif text-lg font-bold text-navy-900">
              No books matched your current filters.
            </p>
            <p className="mt-1 text-sm text-muted">
              Try clearing filters or browse our complete catalog.
            </p>
            <Link
              href="/books"
              className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white"
            >
              Reset Filters
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
              {books.map((book) => (
                <BookCard key={book.id} book={book} />
              ))}
            </div>

            {totalPages > 1 && (
              <nav
                aria-label="Pagination"
                className="mt-10 flex items-center justify-center gap-2"
              >
                {page > 1 && (
                  <Link
                    href={buildPageHref(page - 1)}
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-beige-300 bg-white px-4 text-sm font-semibold text-navy-900 hover:bg-beige-100"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Previous</span>
                  </Link>
                )}
                <span className="px-3 text-sm font-medium text-muted">
                  Page {page} of {totalPages}
                </span>
                {page < totalPages && (
                  <Link
                    href={buildPageHref(page + 1)}
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-beige-300 bg-white px-4 text-sm font-semibold text-navy-900 hover:bg-beige-100"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function BooksPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    language?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted">
          Loading books catalog...
        </div>
      }
    >
      <BooksCatalog searchParams={searchParams} />
    </Suspense>
  );
}
