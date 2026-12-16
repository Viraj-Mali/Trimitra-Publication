import { Suspense } from "react";
import type { Metadata } from "next";
import { getActiveCategories, getSiteSettings } from "@/lib/data/storefront";
import { BookForm } from "@/components/admin/BookForm";

export const metadata: Metadata = {
  title: "Add New Book",
};

async function NewBookContent() {
  const [categories, settings] = await Promise.all([
    getActiveCategories(),
    getSiteSettings(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Add New Book
        </h1>
        <p className="mt-1 text-sm text-muted">
          Enter all book details, cover images, sample PDF, pricing, and shipping weight.
        </p>
      </div>
      <BookForm categories={categories} defaultAuthorName={settings.author_name} />
    </div>
  );
}

export default function AdminNewBookPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading form...</p>}>
      <NewBookContent />
    </Suspense>
  );
}
