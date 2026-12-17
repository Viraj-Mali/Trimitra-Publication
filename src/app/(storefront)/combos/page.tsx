import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Layers } from "lucide-react";
import { getActiveCombos } from "@/lib/data/storefront";
import { ComboCard } from "@/components/storefront/ComboCard";

export const metadata: Metadata = {
  title: "Combo Offers",
};

async function CombosContent() {
  const combos = await getActiveCombos();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-beige-300 pb-6">
        <h1 className="font-serif text-3xl font-bold text-navy-900">
          BAMS Book Combo Offers
        </h1>
        <p className="mt-1 text-sm text-muted">
          Save more by purchasing year-wise or subject-wise curated printed book sets together.
        </p>
      </div>

      {combos.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-beige-300 bg-white p-10 text-center">
          <Layers className="mx-auto h-10 w-10 text-navy-700" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-lg font-bold text-navy-900">
            No Combo Sets Published Yet
          </h2>
          <p className="mt-1 text-sm text-muted">
            Individual books are available in our catalog, and combo bundles can be created anytime from the Admin Dashboard.
          </p>
          <Link
            href="/books"
            className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white"
          >
            Browse Individual Books
          </Link>
        </div>
      ) : (
        <div
        className={
          combos.length === 1
            ? "@container mx-auto mt-8 max-w-4xl"
            : "mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3"
        }
      >
          {combos.map((combo) => (
            <ComboCard key={combo.id} combo={combo} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function CombosPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted">
          Loading combo offers...
        </div>
      }
    >
      <CombosContent />
    </Suspense>
  );
}
