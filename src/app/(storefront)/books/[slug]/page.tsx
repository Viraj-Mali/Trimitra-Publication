import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAuthSession } from "@/lib/auth/session";
import { getBookBySlug, getBookReviews } from "@/lib/data/storefront";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { BookDetailInteractive } from "@/components/storefront/BookDetailInteractive";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const book = await getBookBySlug(slug);
  if (!book) return { title: "Book Not Found" };
  return {
    title: book.title,
    description: book.description.slice(0, 155),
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-6">
        <Link
          href="/books"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-800 hover:underline"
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
