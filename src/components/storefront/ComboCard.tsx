"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Layers, ShoppingBag, Zap } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { formatINR } from "@/lib/utils/format";
import type { Combo } from "@/types/database";

export function ComboCard({ combo }: { combo: Combo }) {
  const router = useRouter();
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);

  const items = combo.combo_items ?? [];
  const totalIndividualMrp = items.reduce(
    (sum, ci) => sum + Number(ci.book?.mrp ?? 0) * ci.quantity,
    0
  );
  const totalWeight = items.reduce(
    (sum, ci) => sum + Number(ci.book?.weight_grams ?? 400) * ci.quantity,
    0
  );
  const minStock =
    items.length > 0
      ? Math.min(
          ...items.map((ci) => {
            const avail = Math.max(
              0,
              (ci.book?.inventory?.available_stock ?? 0) -
                (ci.book?.inventory?.reserved_stock ?? 0)
            );
            return Math.floor(avail / ci.quantity);
          })
        )
      : 0;

  const inStock = minStock > 0;
  const savings = Math.max(0, totalIndividualMrp - Number(combo.combo_price));
  const savingsPercent =
    totalIndividualMrp > 0
      ? Math.round((savings / totalIndividualMrp) * 100)
      : 0;

  const payload = {
    type: "combo" as const,
    id: combo.id,
    slug: combo.slug,
    title: combo.title,
    image_url: combo.image_url,
    mrp: totalIndividualMrp || Number(combo.combo_price),
    price: Number(combo.combo_price),
    weight_grams: Math.max(100, totalWeight),
    max_stock: Math.max(0, minStock),
  };

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-beige-300 bg-white shadow-sm @2xl:grid @2xl:grid-cols-12">
      {combo.image_url && (
        <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-beige-200 bg-beige-50 @2xl:col-span-5 @2xl:aspect-auto @2xl:h-full @2xl:min-h-[300px] @2xl:border-b-0 @2xl:border-r">
          <Image
            src={combo.image_url}
            alt={combo.title}
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
      )}
      <div className="flex flex-1 flex-col p-6 @2xl:col-span-7 @2xl:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-gold-500/15 px-3 py-1 text-xs font-bold text-gold-600">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Book Bundle</span>
          </div>
          {savings > 0 && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900">
              {savingsPercent > 0 ? `${savingsPercent}% OFF • ` : ""}Save {formatINR(savings)}
            </span>
          )}
        </div>

      <h2 className="mt-3 font-serif text-xl font-bold text-navy-900">
        {combo.title}
      </h2>
      {combo.description && (
        <p className="mt-1.5 text-sm text-navy-800">{combo.description}</p>
      )}

      <div className="mt-4 rounded-xl border border-beige-200 bg-beige-50 p-3.5">
        <p className="text-xs font-bold uppercase tracking-wider text-muted">
          Includes {items.length} Titles:
        </p>
        <ul className="mt-2 space-y-1.5 text-sm">
          {items.map((ci) => (
            <li key={ci.book_id} className="flex items-center justify-between gap-2">
              {ci.book ? (
                <Link
                  href={`/books/${ci.book.slug}`}
                  className="font-medium text-navy-900 hover:underline"
                >
                  {ci.quantity}× {ci.book.title}
                </Link>
              ) : (
                <span>{ci.quantity}× Book</span>
              )}
              {ci.book && (
                <span className="text-xs text-muted">
                  {formatINR(ci.book.selling_price)}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-auto pt-5">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-navy-900">
            {formatINR(combo.combo_price)}
          </span>
          {totalIndividualMrp > Number(combo.combo_price) && (
            <span className="text-sm text-muted line-through">
              {formatINR(totalIndividualMrp)}
            </span>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!inStock}
            onClick={() => {
              addItem(payload, 1);
              setAdded(true);
              setTimeout(() => setAdded(false), 1600);
            }}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-navy-900 bg-white px-3 text-xs font-semibold text-navy-900 hover:bg-beige-100 disabled:opacity-50"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>{added ? "Added!" : inStock ? "Add Bundle" : "Out of Stock"}</span>
          </button>
          <button
            type="button"
            disabled={!inStock}
            onClick={() => {
              addItem(payload, 1, false);
              router.push("/checkout");
            }}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-50"
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            <span>Buy Now</span>
          </button>
        </div>
      </div>
      </div>
    </article>
  );
}
