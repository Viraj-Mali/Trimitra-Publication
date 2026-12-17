"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  Eye,
  Heart,
  ShoppingBag,
  Star,
  Truck,
  Zap,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { formatDateIN, formatINR, formatWeight } from "@/lib/utils/format";
import { PdfPreviewModal } from "@/components/storefront/PdfPreviewModal";
import type { Book, Review } from "@/types/database";

interface BookDetailInteractiveProps {
  book: Book;
  initialReviews: Review[];
  isLoggedIn: boolean;
  isWishlistedInitial: boolean;
}

export function BookDetailInteractive({
  book,
  initialReviews,
  isLoggedIn,
  isWishlistedInitial,
}: BookDetailInteractiveProps) {
  const router = useRouter();
  const { addItem } = useCart();

  const images = [...(book.book_images ?? [])].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order
  );
  const [selectedImage, setSelectedImage] = useState(
    images[0]?.image_url || null
  );
  const [quantity, setQuantity] = useState(1);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [wishlisted, setWishlisted] = useState(isWishlistedInitial);
  const [cartNotice, setCartNotice] = useState<string | null>(null);

  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);
  const [reviewErr, setReviewErr] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  const stock = Math.max(
    0,
    (book.inventory?.available_stock ?? 0) -
      (book.inventory?.reserved_stock ?? 0)
  );
  const inStock = stock > 0;
  const hasDiscount = Number(book.mrp) > Number(book.selling_price);

  const avgRating =
    reviews.length > 0
      ? (
          reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.length
        ).toFixed(1)
      : null;

  const buildPayload = () => ({
    type: "book" as const,
    id: book.id,
    slug: book.slug,
    title: book.title,
    author_name: book.author_name,
    image_url: images[0]?.image_url || null,
    mrp: Number(book.mrp),
    price: Number(book.selling_price),
    weight_grams: book.weight_grams,
    max_stock: stock,
  });

  const handleAddToCart = () => {
    if (!inStock) return;
    addItem(buildPayload(), quantity);
    setCartNotice(`Added ${quantity} ${quantity === 1 ? "copy" : "copies"} to your cart.`);
    setTimeout(() => setCartNotice(null), 2500);
  };

  const handleBuyNow = () => {
    if (!inStock) return;
    addItem(buildPayload(), quantity, false);
    router.push("/checkout");
  };

  const toggleWishlist = async () => {
    if (!isLoggedIn) {
      router.push(`/login?redirect=${encodeURIComponent(`/books/${book.slug}`)}`);
      return;
    }
    const method = wishlisted ? "DELETE" : "POST";
    const url = wishlisted
      ? `/api/account/wishlist?book_id=${encodeURIComponent(book.id)}`
      : "/api/account/wishlist";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(method === "POST" ? { body: JSON.stringify({ book_id: book.id }) } : {}),
    });
    if (res.ok) {
      setWishlisted(!wishlisted);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewMsg(null);
    setReviewErr(null);
    setSubmittingReview(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          book_id: book.id,
          rating,
          title: reviewTitle,
          comment: reviewComment,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setReviewErr(json.error || "Could not submit review");
        return;
      }
      setReviews((prev) => [
        json.review,
        ...prev.filter((r) => r.user_id !== json.review.user_id),
      ]);
      setReviewTitle("");
      setReviewComment("");
      setReviewMsg("Thank you! Your review has been published.");
    } catch {
      setReviewErr("Network error while submitting review.");
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="space-y-12">
      {/* Main Book Overview */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Cover Images */}
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-beige-300 bg-white shadow-sm">
            {selectedImage ? (
              <div className="relative aspect-[3/4] w-full">
                <Image
                  src={selectedImage}
                  alt={`Cover of ${book.title}`}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="flex aspect-[3/4] w-full flex-col items-center justify-center bg-gradient-to-br from-navy-900 to-navy-800 p-8 text-center text-beige-100">
                <BookOpen className="mb-4 h-16 w-16 text-gold-500" aria-hidden="true" />
                <p className="font-serif text-2xl font-bold">{book.title}</p>
                <p className="mt-2 text-sm text-beige-300">{book.author_name}</p>
              </div>
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImage(img.image_url)}
                  className={`relative h-20 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${
                    selectedImage === img.image_url
                      ? "border-navy-900"
                      : "border-beige-300 opacity-75 hover:opacity-100"
                  }`}
                >
                  <Image
                    src={img.image_url}
                    alt={img.alt_text || book.title}
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Info & Purchase Controls */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide">
              {book.category?.name && (
                <span className="rounded-full bg-beige-200 px-3 py-1 text-navy-900">
                  {book.category.name}
                </span>
              )}
              <span className="rounded-full bg-navy-900/10 px-3 py-1 text-navy-900">
                {book.language}
              </span>
              {book.edition && (
                <span className="rounded-full border border-beige-300 px-3 py-1 text-muted">
                  {book.edition}
                </span>
              )}
            </div>

            <h1 className="mt-3 font-serif text-3xl font-bold text-navy-900 sm:text-4xl">
              {book.title}
            </h1>
            <p className="mt-2 text-base font-medium text-navy-700">
              Author: <span className="font-semibold text-navy-900">{book.author_name}</span>
            </p>

            {avgRating && (
              <div className="mt-2 flex items-center gap-2 text-sm text-navy-800">
                <span className="inline-flex items-center gap-1 rounded-md bg-gold-500/15 px-2 py-0.5 font-bold text-gold-600">
                  <Star className="h-4 w-4 fill-gold-500 text-gold-500" aria-hidden="true" />
                  {avgRating}
                </span>
                <span className="text-muted">({reviews.length} customer reviews)</span>
              </div>
            )}
          </div>

          {/* Pricing Box */}
          <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-3xl font-bold text-navy-900">
                {formatINR(book.selling_price)}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-lg text-muted line-through">
                    MRP {formatINR(book.mrp)}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                    Save {book.discount_percent}%
                  </span>
                </>
              )}
            </div>

            <p className="mt-2 text-sm">
              {inStock ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  In Stock ({stock} copies available)
                </span>
              ) : (
                <span className="font-semibold text-rose-700">
                  Currently Out of Stock
                </span>
              )}
            </p>

            {cartNotice && (
              <div
                role="status"
                className="mt-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-900"
              >
                {cartNotice}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-lg border border-beige-300 bg-beige-50">
                <label htmlFor="book-qty" className="visually-hidden">
                  Quantity
                </label>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="min-h-11 min-w-11 px-3 text-lg font-bold text-navy-900 hover:bg-beige-200"
                >
                  −
                </button>
                <input
                  id="book-qty"
                  type="number"
                  min={1}
                  max={Math.max(1, stock)}
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(
                      Math.max(1, Math.min(Math.max(1, stock), Number(e.target.value) || 1))
                    )
                  }
                  className="w-12 bg-transparent text-center text-base font-semibold text-navy-900"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, stock), q + 1))}
                  aria-label="Increase quantity"
                  className="min-h-11 min-w-11 px-3 text-lg font-bold text-navy-900 hover:bg-beige-200"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={!inStock}
                onClick={handleAddToCart}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg border border-navy-900 bg-white px-5 text-sm font-semibold text-navy-900 transition hover:bg-beige-100 disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                <span>Add to Cart</span>
              </button>

              <button
                type="button"
                disabled={!inStock}
                onClick={handleBuyNow}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-50"
              >
                <Zap className="h-4 w-4" aria-hidden="true" />
                <span>Buy Now</span>
              </button>

              <button
                type="button"
                onClick={toggleWishlist}
                aria-pressed={wishlisted}
                aria-label={wishlisted ? "Remove from wishlist" : "Save to wishlist"}
                className={`inline-flex min-h-12 min-w-12 items-center justify-center rounded-lg border px-3 transition ${
                  wishlisted
                    ? "border-rose-300 bg-rose-50 text-rose-700"
                    : "border-beige-300 bg-white text-navy-800 hover:bg-beige-100"
                }`}
              >
                <Heart
                  className={`h-5 w-5 ${wishlisted ? "fill-rose-600" : ""}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {book.sample_pdf_url ? (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-beige-100 px-4 text-sm font-semibold text-navy-900 hover:bg-beige-200"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Read Sample PDF Preview</span>
              </button>
            ) : (
              <p className="mt-3 flex items-center gap-2 rounded-lg border border-beige-200 bg-beige-50 px-3 py-2.5 text-xs text-muted">
                <Eye className="h-4 w-4 shrink-0 text-navy-700" aria-hidden="true" />
                <span>Sample PDF preview: In preparation for this edition.</span>
              </p>
            )}

            <div className="mt-4 rounded-xl border border-beige-200 bg-beige-50/70 p-3 text-xs text-navy-800">
              <p className="flex items-start gap-2 leading-relaxed">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" aria-hidden="true" />
                <span>
                  Direct publisher dispatch across India via courier. Secure Razorpay checkout (UPI, Cards &amp; Net Banking) or direct WhatsApp support.
                </span>
              </p>
            </div>
          </div>

          {/* Description */}
          <section aria-labelledby="desc-heading" className="space-y-2">
            <h2 id="desc-heading" className="font-serif text-xl font-bold text-navy-900">
              About This Book
            </h2>
            <p className="whitespace-pre-line text-base leading-relaxed text-navy-800">
              {book.description}
            </p>
          </section>

          {/* Specifications Table (All 16 PDF fields represented) */}
          <section aria-labelledby="specs-heading">
            <h2 id="specs-heading" className="mb-3 font-serif text-xl font-bold text-navy-900">
              Book Specifications
            </h2>
            <div className="overflow-hidden rounded-xl border border-beige-300 bg-white">
              <dl className="grid grid-cols-1 divide-y divide-beige-200 sm:grid-cols-2 sm:divide-x">
                <div className="flex justify-between px-4 py-3 text-sm">
                  <dt className="font-medium text-muted">Book Code</dt>
                  <dd className="font-semibold text-navy-900">{book.book_code}</dd>
                </div>
                <div className="flex justify-between px-4 py-3 text-sm">
                  <dt className="font-medium text-muted">Language</dt>
                  <dd className="font-semibold text-navy-900">{book.language}</dd>
                </div>
                <div className="flex justify-between px-4 py-3 text-sm">
                  <dt className="font-medium text-muted">Number of Pages</dt>
                  <dd className="font-semibold text-navy-900">{book.page_count} pages</dd>
                </div>
                <div className="flex justify-between px-4 py-3 text-sm">
                  <dt className="font-medium text-muted">Edition</dt>
                  <dd className="font-semibold text-navy-900">{book.edition || "1st Edition"}</dd>
                </div>
                <div className="flex justify-between px-4 py-3 text-sm">
                  <dt className="font-medium text-muted">ISBN</dt>
                  <dd className="font-semibold text-navy-900">{book.isbn || "Assigned / Pending"}</dd>
                </div>
                <div className="flex justify-between px-4 py-3 text-sm">
                  <dt className="font-medium text-muted">Publication Date</dt>
                  <dd className="font-semibold text-navy-900">
                    {book.publication_date ? formatDateIN(book.publication_date) : "Latest NCISM Edition"}
                  </dd>
                </div>
                <div className="flex justify-between px-4 py-3 text-sm">
                  <dt className="font-medium text-muted">Shipping Weight</dt>
                  <dd className="font-semibold text-navy-900">{formatWeight(book.weight_grams)}</dd>
                </div>
                <div className="flex justify-between px-4 py-3 text-sm">
                  <dt className="font-medium text-muted">Format</dt>
                  <dd className="font-semibold text-navy-900">Physical Printed Book</dd>
                </div>
              </dl>
            </div>
          </section>
        </div>
      </div>

      {/* Customer Reviews */}
      <section
        aria-labelledby="reviews-heading"
        className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm sm:p-8"
      >
        <h2 id="reviews-heading" className="font-serif text-2xl font-bold text-navy-900">
          Student &amp; Reader Reviews ({reviews.length})
        </h2>

        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            {isLoggedIn ? (
              <form
                onSubmit={handleReviewSubmit}
                className="space-y-4 rounded-xl border border-beige-200 bg-beige-50 p-5"
              >
                <h3 className="font-serif text-lg font-bold text-navy-900">
                  Write a Review
                </h3>
                {reviewErr && (
                  <div role="alert" className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-900">
                    {reviewErr}
                  </div>
                )}
                {reviewMsg && (
                  <div role="status" className="rounded-lg bg-emerald-50 p-2.5 text-sm text-emerald-900">
                    {reviewMsg}
                  </div>
                )}
                <div>
                  <label htmlFor="review-rating" className="mb-1 block text-sm font-semibold">
                    Rating
                  </label>
                  <select
                    id="review-rating"
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
                  >
                    <option value={5}>5 Stars — Excellent</option>
                    <option value={4}>4 Stars — Very Good</option>
                    <option value={3}>3 Stars — Good</option>
                    <option value={2}>2 Stars — Fair</option>
                    <option value={1}>1 Star — Needs Improvement</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="review-title" className="mb-1 block text-sm font-semibold">
                    Review Headline (optional)
                  </label>
                  <input
                    id="review-title"
                    type="text"
                    maxLength={120}
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="Very helpful for BAMS exams"
                    className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="review-comment" className="mb-1 block text-sm font-semibold">
                    Your Review <span aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="review-comment"
                    required
                    minLength={5}
                    maxLength={1500}
                    rows={4}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share how this book helped your studies or practice..."
                    className="w-full rounded-lg border border-beige-300 bg-white p-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="min-h-11 w-full rounded-lg bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {submittingReview ? "Submitting..." : "Submit Review"}
                </button>
              </form>
            ) : (
              <div className="rounded-xl border border-beige-200 bg-beige-50 p-5 text-sm">
                <p className="font-semibold text-navy-900">Have you read this book?</p>
                <p className="mt-1 text-muted">
                  Sign in to share your review with fellow BAMS students and readers.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    router.push(`/login?redirect=${encodeURIComponent(`/books/${book.slug}`)}`)
                  }
                  className="mt-3 min-h-10 rounded-lg bg-navy-900 px-4 text-xs font-semibold text-white"
                >
                  Sign In to Review
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-4">
            {reviews.length === 0 ? (
              <p className="rounded-xl border border-dashed border-beige-300 p-8 text-center text-sm text-muted">
                No reviews yet. Be the first reader to review this book.
              </p>
            ) : (
              reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-xl border border-beige-200 bg-beige-50/40 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded bg-gold-500/15 px-2 py-0.5 text-xs font-bold text-gold-600">
                        {rev.rating} ★
                      </span>
                      <span className="text-sm font-semibold text-navy-900">
                        {rev.user?.full_name || "Verified Reader"}
                      </span>
                      {rev.is_verified_purchase && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                          Verified Purchase
                        </span>
                      )}
                    </div>
                    <time className="text-xs text-muted">
                      {formatDateIN(rev.created_at)}
                    </time>
                  </div>
                  {rev.title && (
                    <h3 className="mt-2 text-sm font-bold text-navy-900">
                      {rev.title}
                    </h3>
                  )}
                  <p className="mt-1 text-sm leading-relaxed text-navy-800">
                    {rev.comment}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      </section>

      {book.sample_pdf_url && (
        <PdfPreviewModal
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title={book.title}
          pdfUrl={book.sample_pdf_url}
        />
      )}
    </div>
  );
}
