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
    addItem(buildCartPayload(), 1, false);
    router.push("/checkout");
  };

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-beige-300/90 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-navy-700 hover:shadow-md sm:rounded-2xl">
      <Link
        href={`/books/${book.slug}`}
        className="block aspect-[3/4] w-full bg-beige-100/80 p-2 sm:p-2.5"
      >
        <div className="relative h-full w-full overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-beige-300/70">
          {primaryImage ? (
            <Image
              src={primaryImage}
              alt={`Cover of ${book.title}`}
              fill
              sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 24vw"
              className="object-cover transition duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-navy-900 to-navy-800 p-4 text-center text-beige-100 sm:p-6">
              <BookOpen className="mb-2 h-8 w-8 text-gold-500 sm:mb-3 sm:h-10 sm:w-10" aria-hidden="true" />
              <p className="font-serif text-sm font-bold leading-snug line-clamp-3 sm:text-base">
                {book.title}
              </p>
            </div>
          )}

          {!inStock && (
            <span className="absolute right-2 top-2 rounded-full bg-rose-700 px-2 py-0.5 text-[10px] font-bold text-white shadow sm:right-2.5 sm:top-2.5 sm:px-2.5 sm:py-1 sm:text-xs">
              Out of Stock
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-gold-600 sm:text-[11px]">
          {[book.category?.name, book.language].filter(Boolean).join(" • ")}
        </p>

        <h2 className="mt-1 line-clamp-2 font-serif text-sm font-bold leading-snug text-navy-900 sm:text-base">
          <Link href={`/books/${book.slug}`} className="hover:underline">
            {book.title}
          </Link>
        </h2>

        <p className="mt-1.5 hidden text-xs text-muted sm:line-clamp-2 sm:block">
          {book.description}
        </p>

        <div className="mt-auto pt-3">
          <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
            <span className="text-base font-bold text-navy-900 sm:text-xl">
              {formatINR(book.selling_price)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-muted line-through sm:text-sm">
                {formatINR(book.mrp)}
              </span>
            )}
            {hasDiscount && book.discount_percent > 0 && (
              <span className="rounded-full bg-gold-500/20 px-2 py-0.5 text-[10px] font-bold text-navy-900 sm:text-xs">
                {book.discount_percent}% OFF
              </span>
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:mt-3 sm:grid-cols-2 sm:gap-2">
            <button
              type="button"
              disabled={!inStock}
              onClick={handleAddToCart}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-navy-900 bg-white px-2.5 text-xs font-semibold text-navy-900 transition hover:bg-beige-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>{addedFeedback ? "Added!" : inStock ? "Add to Cart" : "Sold Out"}</span>
            </button>
            <button
              type="button"
              disabled={!inStock}
              onClick={handleBuyNow}
              className="hidden min-h-11 items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-2.5 text-xs font-semibold text-white transition hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50 sm:inline-flex"
            >
              <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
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
