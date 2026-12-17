import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAuthSession } from "@/lib/auth/session";
import { getBookBySlug, getBookReviews } from "@/lib/data/storefront";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { BookDetailInteractive } from "@/components/storefront/BookDetailInteractive";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const book = await getBookBySlug(slug);
  if (!book) return { title: "Book Not Found" };
  const primaryImage =
    book.book_images?.find((i) => i.is_primary)?.image_url ||
    book.book_images?.[0]?.image_url ||
    "/brand/trimitra-logo.png";

  return {
    title: book.title,
    description: book.description.slice(0, 155),
    openGraph: {
      title: `${book.title} | Trimitra Publication`,
      description: book.description.slice(0, 155),
      type: "book",
      images: [{ url: primaryImage, alt: book.title }],
    },
  };
}

async function BookDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const book = await getBookBySlug(slug);
  if (!book) {
    notFound();
  }

  const [reviews, session] = await Promise.all([
    getBookReviews(book.id),
    getAuthSession(),
  ]);

  let isWishlisted = false;
  if (session && isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("wishlists")
      .select("book_id")
      .eq("user_id", session.userId)
      .eq("book_id", book.id)
      .maybeSingle();
    isWishlisted = Boolean(data);
  }

  const primaryImage =
    book.book_images?.find((i) => i.is_primary)?.image_url ||
    book.book_images?.[0]?.image_url;
  const availableStock = Math.max(
    0,
    (book.inventory?.available_stock ?? 0) -
      (book.inventory?.reserved_stock ?? 0)
  );
  const bookJsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: book.title,
    author: { "@type": "Person", name: book.author_name },
    publisher: { "@type": "Organization", name: "Trimitra Publication" },
    inLanguage: book.language,
    numberOfPages: book.page_count || undefined,
    isbn: book.isbn || undefined,
    image: primaryImage
      ? primaryImage.startsWith("http")
        ? primaryImage
        : `${publicEnv.appUrl.replace(/\/+$/, "")}${primaryImage}`
      : undefined,
    description: book.description,
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: Number(book.selling_price),
      availability:
        availableStock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: `${publicEnv.appUrl}/books/${book.slug}`,
    },
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(bookJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <nav aria-label="Breadcrumb" className="mb-6">
        <Link
          href="/books"
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-navy-800 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to All Books</span>
        </Link>
      </nav>

      <BookDetailInteractive
        book={book}
        initialReviews={reviews}
        isLoggedIn={Boolean(session)}
        isWishlistedInitial={isWishlisted}
      />
    </div>
  );
}

export default function BookDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted">
          Loading book details...
        </div>
      }
    >
      <BookDetailContent params={params} />
    </Suspense>
  );
}
