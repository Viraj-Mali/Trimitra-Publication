import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getActiveCategories } from "@/lib/data/storefront";
import { BookForm } from "@/components/admin/BookForm";
import type { Book } from "@/types/database";

export const metadata: Metadata = {
  title: "Edit Book",
};

async function EditBookContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const admin = createAdminSupabaseClient();

  const [bookRes, categories] = await Promise.all([
    admin
      .from("books")
      .select("*, book_images(*), inventory(*)")
      .eq("id", id)
      .maybeSingle(),
    getActiveCategories(),
  ]);

  if (!bookRes.data) {
    notFound();
  }

  const rawBook = bookRes.data as Book & { inventory?: Book["inventory"] | Array<Book["inventory"]> };
  const normalizedBook: Book = {
    ...rawBook,
    inventory: Array.isArray(rawBook.inventory)
      ? rawBook.inventory[0] ?? null
      : rawBook.inventory ?? null,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Edit Book: {normalizedBook.title}
        </h1>
        <p className="mt-1 text-sm text-muted">
          Update pricing, discounts, stock, cover images, or sample PDF.
        </p>
      </div>
      <BookForm categories={categories} initialBook={normalizedBook} />
    </div>
  );
}

export default function AdminEditBookPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading book editor...</p>}>
      <EditBookContent params={params} />
    </Suspense>
  );
}
