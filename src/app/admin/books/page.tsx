import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Edit, Plus } from "lucide-react";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { formatINR } from "@/lib/utils/format";
import { DeleteBookButton } from "@/components/admin/DeleteBookButton";
import type { Book } from "@/types/database";

export const metadata: Metadata = {
  title: "Manage Books",
};

async function AdminBooksContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }

  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("books")
    .select("*, category:categories(name), inventory(*)")
    .order("created_at", { ascending: false });

  const books = (data ?? []) as Book[];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
            Manage Books ({books.length})
          </h1>
          <p className="mt-1 text-sm text-muted">
            Add, edit, price, upload sample PDFs, and manage stock for your books.
          </p>
        </div>
        <Link
          href="/admin/books/new"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add New Book</span>
        </Link>
      </div>

      <div className="rounded-2xl border border-beige-300 bg-white p-4 shadow-sm">
        {books.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">
            No books added yet. Click “Add New Book” to publish your first BAMS book.
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="responsive-table text-sm" data-stack-mobile="true">
              <thead>
                <tr className="border-b border-beige-200 bg-beige-50 text-left text-xs uppercase text-muted">
                  <th scope="col" className="px-3 py-2.5">Code</th>
                  <th scope="col" className="px-3 py-2.5">Book Title</th>
                  <th scope="col" className="px-3 py-2.5">Category</th>
                  <th scope="col" className="px-3 py-2.5">Language</th>
                  <th scope="col" className="px-3 py-2.5">MRP / Price</th>
                  <th scope="col" className="px-3 py-2.5">Stock</th>
                  <th scope="col" className="px-3 py-2.5">Status</th>
                  <th scope="col" className="px-3 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-200">
                {books.map((book) => {
                  const inv = Array.isArray(book.inventory)
                    ? book.inventory[0]
                    : book.inventory;
                  return (
                    <tr key={book.id}>
                      <td data-label="Code" className="px-3 py-3 font-mono text-xs">
                        {book.book_code}
                      </td>
                      <td data-label="Book Title" className="px-3 py-3 font-semibold">
                        <div>{book.title}</div>
                        {!book.sample_pdf_url && (
                          <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                            Sample PDF missing
                          </span>
                        )}
                      </td>
                      <td data-label="Category" className="px-3 py-3 text-muted">
                        {book.category?.name || "—"}
                      </td>
                      <td data-label="Language" className="px-3 py-3">
                        {book.language}
                      </td>
                      <td data-label="MRP / Price" className="px-3 py-3">
                        <span className="font-bold">{formatINR(book.selling_price)}</span>{" "}
                        <span className="text-xs text-muted line-through">
                          {formatINR(book.mrp)}
                        </span>
                      </td>
                      <td data-label="Stock" className="px-3 py-3 font-semibold">
                        {inv?.available_stock ?? 0}
                      </td>
                      <td data-label="Status" className="px-3 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            book.is_active
                              ? "bg-emerald-100 text-emerald-900"
                              : "bg-slate-200 text-slate-800"
                          }`}
                        >
                          {book.is_active ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td data-label="Actions" className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/admin/books/${book.id}/edit`}
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-beige-300 px-2.5 text-xs font-semibold text-navy-900 hover:bg-beige-100"
                          >
                            <Edit className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </Link>
                          <DeleteBookButton bookId={book.id} bookTitle={book.title} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdminBooksPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading books...</p>}>
      <AdminBooksContent />
    </Suspense>
  );
}
