"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Eye, ShoppingBag, Zap } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { formatINR } from "@/lib/utils/format";
import { PdfPreviewModal } from "@/components/storefront/PdfPreviewModal";
import type { Book } from "@/types/database";

export function BookCard({ book }: { book: Book }) {
  const router = useRouter();
  const { addItem } = useCart();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const primaryImage =
    book.book_images?.find((img) => img.is_primary)?.image_url ||
    book.book_images?.[0]?.image_url ||
    null;

  const stock = Math.max(
    0,
    (book.inventory?.available_stock ?? 0) -
      (book.inventory?.reserved_stock ?? 0)
  );
  const inStock = stock > 0;
  const hasDiscount = Number(book.mrp) > Number(book.selling_price);

  const buildCartPayload = () => ({
    type: "book" as const,
    id: book.id,
    slug: book.slug,
    title: book.title,
    author_name: book.author_name,
    image_url: primaryImage,
    mrp: Number(book.mrp),
    price: Number(book.selling_price),
    weight_grams: book.weight_grams,
    max_stock: stock,
  });

  const handleAddToCart = () => {
    if (!inStock) return;
    addItem(buildCartPayload(), 1);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1600);
  };

  const handleBuyNow = () => {
    if (!inStock) return;
    addItem(buildCartPayload(), 1);
    router.push("/checkout");
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-beige-300 bg-white shadow-sm transition hover:border-navy-700 hover:shadow-md">
      <Link
        href={`/books/${book.slug}`}
        className="relative block aspect-[3/4] w-full overflow-hidden bg-beige-100"
      >
        {primaryImage ? (
          <Image
            src={primaryImage}
            alt={`Cover of ${book.title}`}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover transition duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-navy-900 to-navy-800 p-6 text-center text-beige-100">
            <BookOpen className="mb-3 h-10 w-10 text-gold-500" aria-hidden="true" />
            <p className="font-serif text-base font-bold leading-snug line-clamp-3">
              {book.title}
            </p>
            <p className="mt-2 text-xs text-beige-300">{book.author_name}</p>
          </div>
        )}

        {hasDiscount && book.discount_percent > 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-gold-600 px-2.5 py-1 text-xs font-bold text-white shadow">
            {book.discount_percent}% OFF
          </span>
        )}
        {!inStock && (
          <span className="absolute right-3 top-3 rounded-full bg-rose-700 px-2.5 py-1 text-xs font-bold text-white shadow">
            Out of Stock
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-navy-700">
          {book.category?.name && (
            <span className="rounded bg-beige-100 px-2 py-0.5 text-navy-900">
              {book.category.name}
            </span>
          )}
          <span className="rounded bg-navy-900/5 px-2 py-0.5 text-navy-800">
            {book.language}
          </span>
        </div>

        <h2 className="mt-2 font-serif text-lg font-bold leading-snug text-navy-900">
          <Link href={`/books/${book.slug}`} className="hover:underline">
            {book.title}
          </Link>
        </h2>
        <p className="mt-1 text-xs font-medium text-muted">
          By {book.author_name}
        </p>
        <p className="mt-2 line-clamp-2 text-sm text-navy-800/90">
          {book.description}
        </p>

        <div className="mt-auto pt-4">
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-bold text-navy-900">
              {formatINR(book.selling_price)}
            </span>
            {hasDiscount && (
              <span className="text-sm text-muted line-through">
                {formatINR(book.mrp)}
              </span>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!inStock}
              onClick={handleAddToCart}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-navy-900 bg-white px-3 text-xs font-semibold text-navy-900 transition hover:bg-beige-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>{addedFeedback ? "Added!" : "Add to Cart"}</span>
            </button>
            <button
              type="button"
              disabled={!inStock}
              onClick={handleBuyNow}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 text-xs font-semibold text-white transition hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span>Buy Now</span>
            </button>
          </div>

          {book.sample_pdf_url && (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-beige-100 px-3 text-xs font-semibold text-navy-900 transition hover:bg-beige-200"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>Preview Sample Pages (PDF)</span>
            </button>
          )}
        </div>
      </div>

      {book.sample_pdf_url && (
        <PdfPreviewModal
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title={book.title}
          pdfUrl={book.sample_pdf_url}
        />
      )}
    </article>
  );
}
