"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { formatINR } from "@/lib/utils/format";

export function CartDrawer({
  freeShippingThreshold = 999,
}: {
  freeShippingThreshold?: number;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const {
    items,
    totalCount,
    subtotal,
    hydrated,
    drawerOpen,
    closeDrawer,
    updateQuantity,
    removeItem,
  } = useCart();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const ready = mounted && hydrated;
  const safeItems = ready ? items : [];
  const safeCount = ready ? totalCount : 0;
  const safeSubtotal = ready ? subtotal : 0;

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (drawerOpen) {
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  }, [drawerOpen]);

  // Progressive fallback for browsers lacking native `closedby="any"` (Safari)
  useEffect(() => {
    const el = dialogRef.current;
    if (!el || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) el.close();
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
    };
  }, []);

  const threshold = Math.max(1, freeShippingThreshold);
  const remainingForFree = Math.max(0, threshold - safeSubtotal);
  const progressPct = Math.min(100, Math.round((safeSubtotal / threshold) * 100));

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="cart-drawer-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        closeDrawer();
      }}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-md border-l border-beige-300 bg-white p-0 text-navy-900 shadow-2xl"
    >
      <div className="flex h-full flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-beige-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-navy-900" aria-hidden="true" />
            <h1 id="cart-drawer-title" className="font-serif text-lg font-bold">
              Your Cart ({safeCount})
            </h1>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart drawer"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-beige-200 text-navy-800 hover:bg-beige-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Free shipping progress */}
        <div className="border-b border-beige-200 bg-beige-50 px-5 py-3">
          {remainingForFree === 0 && safeSubtotal > 0 ? (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>You unlocked FREE Pan-India Courier Shipping!</span>
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-xs font-medium text-navy-800">
              <Truck className="h-4 w-4 shrink-0 text-gold-600" aria-hidden="true" />
              <span>
                Add <strong>{formatINR(remainingForFree)}</strong> more for{" "}
                <strong>FREE Shipping</strong>
              </span>
            </p>
          )}
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-beige-200">
            <div
              className="h-full rounded-full bg-emerald-700 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Cart items */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {safeItems.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBag className="h-12 w-12 text-beige-300" aria-hidden="true" />
              <p className="mt-3 font-serif text-lg font-bold text-navy-900">
                Your cart is empty
              </p>
              <p className="mt-1 text-sm text-muted">
                Browse our BAMS 1st Year Navigator books or save ₹794 on the 7-Book Combo.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Link
                  href="/books"
                  onClick={closeDrawer}
                  className="inline-flex min-h-11 items-center rounded-lg bg-navy-900 px-4 text-sm font-semibold text-white"
                >
                  Browse Books
                </Link>
                <Link
                  href="/combos"
                  onClick={closeDrawer}
                  className="inline-flex min-h-11 items-center rounded-lg border border-beige-300 bg-beige-50 px-4 text-sm font-semibold text-navy-900"
                >
                  7-Book Combo
                </Link>
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {safeItems.map((item) => (
                <li
                  key={`${item.type}-${item.id}`}
                  className="flex gap-3 rounded-xl border border-beige-200 bg-beige-50/50 p-3"
                >
                  <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-beige-100">
                    {item.image_url ? (
                      <Image
                        src={item.image_url}
                        alt={item.title}
                        fill
                        sizes="64px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-navy-900 p-1 text-center text-[10px] font-semibold text-white">
                        {item.title}
                      </div>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={item.type === "book" ? `/books/${item.slug}` : "/combos"}
                        onClick={closeDrawer}
                        className="line-clamp-2 font-serif text-sm font-bold leading-snug text-navy-900 hover:underline"
                      >
                        {item.title}
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeItem(item.type, item.id)}
                        aria-label={`Remove ${item.title}`}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-beige-300 bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.type, item.id, item.quantity - 1)
                          }
                          aria-label={`Decrease quantity of ${item.title}`}
                          className="inline-flex h-10 w-10 items-center justify-center text-navy-900 hover:bg-beige-100"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-7 text-center text-xs font-bold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.type, item.id, item.quantity + 1)
                          }
                          aria-label={`Increase quantity of ${item.title}`}
                          className="inline-flex h-10 w-10 items-center justify-center text-navy-900 hover:bg-beige-100"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-bold text-navy-900">
                          {formatINR(item.price * item.quantity)}
                        </p>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        {safeItems.length > 0 && (
          <div className="border-t border-beige-200 bg-white px-5 py-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted">Subtotal</span>
              <span className="text-xl font-bold text-navy-900">
                {formatINR(safeSubtotal)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/cart"
                onClick={closeDrawer}
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-beige-300 bg-beige-50 px-3 text-sm font-semibold text-navy-900 hover:bg-beige-100"
              >
                View Cart
              </Link>
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  router.push("/checkout");
                }}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 text-sm font-semibold text-white hover:bg-navy-800"
              >
                <span>Checkout</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
