"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { formatINR, formatWeight } from "@/lib/utils/format";

interface SyncNotice {
  available: boolean;
  max_stock: number;
  oldPrice?: number;
  newPrice?: number;
}

export default function CartPage() {
  const {
    items,
    subtotal,
    totalWeightGrams,
    hydrated,
    updateQuantity,
    reconcileItems,
    removeItem,
    clearCart,
  } = useCart();

  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncNotices, setSyncNotices] = useState<Record<string, SyncNotice>>({});
  const syncSeqRef = useRef(0);
  const initialSyncKeyRef = useRef<string | null>(null);

  const itemKeys = items.map((i) => `${i.type}:${i.id}`).join(",");

  useEffect(() => {
    if (!hydrated || items.length === 0) return;
    if (initialSyncKeyRef.current === itemKeys) return;
    initialSyncKeyRef.current = itemKeys;

    const seq = ++syncSeqRef.current;
    const controller = new AbortController();

    async function syncCart() {
      setSyncing(true);
      setSyncError(null);
      try {
        const res = await fetch("/api/cart/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: items.map((i) => ({ type: i.type, id: i.id })),
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error("Could not verify latest prices & stock.");
        }
        const json = (await res.json()) as {
          items?: Array<{
            type: "book" | "combo";
            id: string;
            available: boolean;
            price?: number;
            mrp?: number;
            weight_grams?: number;
            max_stock: number;
            title?: string;
            image_url?: string | null;
          }>;
        };
        if (seq !== syncSeqRef.current || !json.items) return;

        const notices: Record<string, SyncNotice> = {};
        for (const updated of json.items) {
          const existing = items.find(
            (x) => x.type === updated.type && x.id === updated.id
          );
          if (!existing) continue;
          const priceChanged =
            updated.price !== undefined && updated.price !== existing.price;
          notices[`${updated.type}:${updated.id}`] = {
            available: updated.available,
            max_stock: updated.max_stock,
            ...(priceChanged
              ? { oldPrice: existing.price, newPrice: updated.price }
              : {}),
          };
        }
        setSyncNotices(notices);
        reconcileItems(json.items);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        if (seq === syncSeqRef.current) {
          setSyncError(
            "Unable to verify live stock right now. Final prices and availability will be confirmed at checkout."
          );
        }
      } finally {
        if (seq === syncSeqRef.current) {
          setSyncing(false);
        }
      }
    }

    syncCart();
    return () => controller.abort();
  }, [hydrated, itemKeys, items, reconcileItems]);

  const hasInvalidCartItems = items.some((item) => {
    const notice = syncNotices[`${item.type}:${item.id}`];
    if (notice && (!notice.available || notice.max_stock <= 0)) return true;
    return item.max_stock <= 0 || item.quantity > item.max_stock;
  });

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-muted">
        Loading your shopping cart...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-beige-300 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-bold text-navy-900">
            Shopping Cart
          </h1>
          <p className="mt-1 text-sm text-muted">
            Review your selected printed books before proceeding to delivery &amp; payment.
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={clearCart}
            className="text-sm font-semibold text-rose-700 hover:underline"
          >
            Clear Cart
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-beige-300 bg-white p-12 text-center">
          <ShoppingBag className="mx-auto h-12 w-12 text-navy-700" aria-hidden="true" />
          <h2 className="mt-4 font-serif text-xl font-bold text-navy-900">
            Your Cart is Empty
          </h2>
          <p className="mt-1 text-sm text-muted">
            Explore our BAMS medical books and combo offers to add items.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/books"
              className="inline-flex min-h-11 items-center rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-800"
            >
              Browse All Books
            </Link>
            <Link
              href="/combos"
              className="inline-flex min-h-11 items-center rounded-lg border border-beige-300 bg-beige-50 px-5 text-sm font-semibold text-navy-900 hover:bg-beige-200"
            >
              View Combo Offers
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {syncing && (
            <div className="flex items-center gap-2 rounded-xl border border-beige-300 bg-white px-4 py-2.5 text-xs text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Checking latest prices and stock availability...</span>
            </div>
          )}
          {syncError && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{syncError}</span>
            </div>
          )}

          <div className="grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-4">
              {items.map((item) => {
                const notice = syncNotices[`${item.type}:${item.id}`];
                const isUnavailable =
                  (notice && !notice.available) || item.max_stock <= 0;
                const exceedsStock = !isUnavailable && item.quantity > item.max_stock;

                return (
                  <div
                    key={`${item.type}-${item.id}`}
                    className="rounded-2xl border border-beige-300 bg-white p-4 shadow-sm space-y-3"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-lg bg-beige-100">
                        {item.image_url ? (
                          <Image
                            src={item.image_url}
                            alt={item.title}
                            fill
                            sizes="80px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-navy-900 p-2 text-center text-[10px] font-semibold text-beige-100">
                            {item.title}
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <Link
                          href={item.type === "book" ? `/books/${item.slug}` : "/combos"}
                          className="font-serif text-lg font-bold text-navy-900 hover:underline"
                        >
                          {item.title}
                        </Link>
                        {item.author_name && (
                          <p className="text-xs text-muted">{item.author_name}</p>
                        )}
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="font-bold text-navy-900">
                            {formatINR(item.price)}
                          </span>
                          {item.mrp > item.price && (
                            <span className="text-xs text-muted line-through">
                              {formatINR(item.mrp)}
                            </span>
                          )}
                          <span className="text-xs text-muted">
                            • {formatWeight(item.weight_grams * item.quantity)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <div className="flex items-center rounded-lg border border-beige-300 bg-beige-50">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${item.title}`}
                            onClick={() =>
                              updateQuantity(item.type, item.id, item.quantity - 1)
                            }
                            className="min-h-10 min-w-10 flex items-center justify-center text-navy-900 hover:bg-beige-200"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <span className="w-9 text-center text-sm font-bold text-navy-900">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${item.title}`}
                            disabled={isUnavailable || item.quantity >= item.max_stock}
                            onClick={() =>
                              updateQuantity(item.type, item.id, item.quantity + 1)
                            }
                            className="min-h-10 min-w-10 flex items-center justify-center text-navy-900 hover:bg-beige-200 disabled:opacity-40"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <p className="w-20 text-right font-bold text-navy-900">
                          {formatINR(item.price * item.quantity)}
                        </p>

                        <button
                          type="button"
                          aria-label={`Remove ${item.title}`}
                          onClick={() => removeItem(item.type, item.id)}
                          className="min-h-10 min-w-10 flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {notice?.oldPrice !== undefined && notice.newPrice !== undefined && (
                      <p className="rounded-lg bg-sky-50 px-3 py-1.5 text-xs font-medium text-navy-900">
                        Price updated from {formatINR(notice.oldPrice)} to{" "}
                        {formatINR(notice.newPrice)}.
                      </p>
                    )}

                    {isUnavailable && (
                      <p role="alert" className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800">
                        Currently unavailable or out of stock. Please remove this item to proceed.
                      </p>
                    )}

                    {exceedsStock && (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-950"
                      >
                        <span>
                          Only {item.max_stock} copies available in stock (you selected {item.quantity}).
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.type, item.id, item.max_stock)}
                          className="font-bold underline hover:text-navy-900"
                        >
                          Adjust to {item.max_stock}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <aside className="lg:col-span-4">
              <div className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm space-y-4">
                <h2 className="font-serif text-xl font-bold text-navy-900">
                  Order Summary
                </h2>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted">Books Subtotal</dt>
                    <dd className="font-semibold text-navy-900">{formatINR(subtotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Parcel Weight</dt>
                    <dd className="font-semibold text-navy-900">
                      {formatWeight(totalWeightGrams)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Shipping Charges</dt>
                    <dd className="text-xs text-muted">Calculated at checkout</dd>
                  </div>
                </dl>

                {hasInvalidCartItems ? (
                  <button
                    type="button"
                    disabled
                    className="inline-flex min-h-12 w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-navy-900/40 px-5 text-sm font-semibold text-white"
                  >
                    <span>Resolve Stock Issues to Checkout</span>
                  </button>
                ) : (
                  <Link
                    href="/checkout"
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white transition hover:bg-navy-800"
                  >
                    <span>Proceed to Checkout</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
                <p className="text-center text-xs text-muted">
                  Customer login required at checkout. Online payments via Razorpay.
                </p>
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
