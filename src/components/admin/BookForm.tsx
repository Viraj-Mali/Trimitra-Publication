"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import { calculateDiscountPercent } from "@/lib/utils/format";
import type { Book, Category } from "@/types/database";

interface BookFormProps {
  categories: Category[];
  initialBook?: Book | null;
  defaultAuthorName?: string;
}

export function BookForm({
  categories,
  initialBook,
  defaultAuthorName = "Trimitra Editorial & BAMS Author Team",
}: BookFormProps) {
  const router = useRouter();
  const isEdit = Boolean(initialBook);

  const [form, setForm] = useState({
    book_code: initialBook?.book_code || "",
    title: initialBook?.title || "",
    slug: initialBook?.slug || "",
    author_name: initialBook?.author_name || defaultAuthorName,
    description: initialBook?.description || "",
    category_id: initialBook?.category_id || (categories[0]?.id ?? ""),
    language: initialBook?.language || "English",
    page_count: String(initialBook?.page_count ?? 250),
    mrp: String(initialBook?.mrp ?? 500),
    selling_price: String(initialBook?.selling_price ?? 450),
    isbn: initialBook?.isbn || "",
    available_stock: String(initialBook?.inventory?.available_stock ?? 50),
    low_stock_threshold: String(initialBook?.inventory?.low_stock_threshold ?? 5),
    sample_pdf_url: initialBook?.sample_pdf_url || "",
    publication_date: initialBook?.publication_date || "",
    edition: initialBook?.edition || "1st Edition",
    weight_grams: String(initialBook?.weight_grams ?? 450),
    is_featured: initialBook?.is_featured ?? true,
    is_active: initialBook?.is_active ?? true,
  });

  const [coverImages, setCoverImages] = useState<
    Array<{ image_url: string; alt_text?: string | null; is_primary: boolean }>
  >(
    (initialBook?.book_images ?? []).map((img) => ({
      image_url: img.image_url,
      alt_text: img.alt_text,
      is_primary: img.is_primary,
    }))
  );

  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const discountPreview = calculateDiscountPercent(
    Number(form.mrp),
    Number(form.selling_price)
  );

  const handleUploadFile = async (
    file: File,
    kind: "book-cover" | "sample-pdf"
  ) => {
    setError(null);
    if (kind === "book-cover") setUploadingCover(true);
    else setUploadingPdf(true);

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", kind);

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "File upload failed.");
        return;
      }

      if (kind === "book-cover") {
        setCoverImages((prev) => [
          ...prev,
          {
            image_url: json.url,
            alt_text: form.title || "Book cover",
            is_primary: prev.length === 0,
          },
        ]);
      } else {
        setForm((f) => ({ ...f, sample_pdf_url: json.url }));
      }
    } catch {
      setError("Network error while uploading file.");
    } finally {
      if (kind === "book-cover") setUploadingCover(false);
      else setUploadingPdf(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const endpoint = isEdit
        ? `/api/admin/books/${initialBook!.id}`
        : "/api/admin/books";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          category_id: form.category_id || null,
          sample_pdf_url: form.sample_pdf_url || null,
          publication_date: form.publication_date || null,
          cover_images: coverImages,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save book.");
        return;
      }
      router.push("/admin/books");
      router.refresh();
    } catch {
      setError("Network error while saving book.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
        >
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-5 rounded-2xl border border-beige-300 bg-white p-6 shadow-sm">
          <h2 className="font-serif text-lg font-bold text-navy-900">
            Book Details (16 Standard Fields)
          </h2>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="bk-title" className="mb-1 block text-xs font-semibold">
                Book Name *
              </label>
              <input
                id="bk-title"
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bk-code" className="mb-1 block text-xs font-semibold">
                Book Code (auto if blank)
              </label>
              <input
                id="bk-code"
                type="text"
                value={form.book_code}
                onChange={(e) => setForm({ ...form, book_code: e.target.value })}
                placeholder="BK001"
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm uppercase"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="bk-author" className="mb-1 block text-xs font-semibold">
                Author Name *
              </label>
              <input
                id="bk-author"
                type="text"
                required
                value={form.author_name}
                onChange={(e) => setForm({ ...form, author_name: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bk-cat" className="mb-1 block text-xs font-semibold">
                Book Category *
              </label>
              <select
                id="bk-cat"
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="bk-desc" className="mb-1 block text-xs font-semibold">
              Book Description *
            </label>
            <textarea
              id="bk-desc"
              required
              rows={5}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-beige-300 p-3 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="bk-lang" className="mb-1 block text-xs font-semibold">
                Language *
              </label>
              <select
                id="bk-lang"
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
              >
                <option value="English">English</option>
                <option value="Marathi">Marathi</option>
                <option value="Hindi">Hindi</option>
                <option value="Sanskrit">Sanskrit</option>
                <option value="Bilingual">Bilingual</option>
              </select>
            </div>
            <div>
              <label htmlFor="bk-pages" className="mb-1 block text-xs font-semibold">
                Pages *
              </label>
              <input
                id="bk-pages"
                type="number"
                min={1}
                required
                value={form.page_count}
                onChange={(e) => setForm({ ...form, page_count: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bk-edition" className="mb-1 block text-xs font-semibold">
                Edition
              </label>
              <input
                id="bk-edition"
                type="text"
                value={form.edition}
                onChange={(e) => setForm({ ...form, edition: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bk-pubdate" className="mb-1 block text-xs font-semibold">
                Publication Date
              </label>
              <input
                id="bk-pubdate"
                type="date"
                value={form.publication_date}
                onChange={(e) => setForm({ ...form, publication_date: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="bk-mrp" className="mb-1 block text-xs font-semibold">
                MRP (₹) *
              </label>
              <input
                id="bk-mrp"
                type="number"
                min={1}
                step="0.01"
                required
                value={form.mrp}
                onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bk-price" className="mb-1 block text-xs font-semibold">
                Selling Price (₹) *
              </label>
              <input
                id="bk-price"
                type="number"
                min={1}
                step="0.01"
                required
                value={form.selling_price}
                onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-muted">Auto Discount</p>
              <div className="flex min-h-11 items-center rounded-lg border border-beige-200 bg-beige-50 px-3 text-sm font-bold text-emerald-800">
                {discountPreview}% OFF
              </div>
            </div>
            <div>
              <label htmlFor="bk-isbn" className="mb-1 block text-xs font-semibold">
                ISBN (if available)
              </label>
              <input
                id="bk-isbn"
                type="text"
                value={form.isbn}
                onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                placeholder="978-..."
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="bk-stock" className="mb-1 block text-xs font-semibold">
                Available Stock *
              </label>
              <input
                id="bk-stock"
                type="number"
                min={0}
                required
                value={form.available_stock}
                onChange={(e) => setForm({ ...form, available_stock: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bk-low" className="mb-1 block text-xs font-semibold">
                Low Stock Alert At
              </label>
              <input
                id="bk-low"
                type="number"
                min={0}
                value={form.low_stock_threshold}
                onChange={(e) =>
                  setForm({ ...form, low_stock_threshold: e.target.value })
                }
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bk-weight" className="mb-1 block text-xs font-semibold">
                Shipping Weight (grams) *
              </label>
              <input
                id="bk-weight"
                type="number"
                min={10}
                required
                value={form.weight_grams}
                onChange={(e) => setForm({ ...form, weight_grams: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Cover Images & Sample PDF Upload */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm space-y-4">
            <h2 className="font-serif text-lg font-bold text-navy-900">
              Cover Images
            </h2>
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-navy-700 bg-beige-50 px-4 py-3 text-xs font-semibold text-navy-900 hover:bg-beige-100">
              {uploadingCover ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{uploadingCover ? "Uploading..." : "Upload Cover Image (JPG/PNG/WebP)"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadFile(file, "book-cover");
                }}
              />
            </label>

            {coverImages.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {coverImages.map((img, idx) => (
                  <div
                    key={img.image_url}
                    className="relative overflow-hidden rounded-lg border border-beige-300"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.image_url}
                      alt={img.alt_text || "Book cover"}
                      className="h-28 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCoverImages((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove cover image"
                      className="absolute right-1 top-1 rounded bg-white/90 p-1 text-rose-700 shadow"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm space-y-3">
            <h2 className="font-serif text-lg font-bold text-navy-900">
              Sample PDF Preview
            </h2>
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-navy-700 bg-beige-50 px-4 py-3 text-xs font-semibold text-navy-900 hover:bg-beige-100">
              {uploadingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileText className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{uploadingPdf ? "Uploading PDF..." : "Upload Sample PDF (max 15MB)"}</span>
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadFile(file, "sample-pdf");
                }}
              />
            </label>
            {form.sample_pdf_url && (
              <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                <a
                  href={form.sample_pdf_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline"
                >
                  Sample PDF Uploaded
                </a>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, sample_pdf_url: "" })}
                  className="text-rose-700 underline"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm space-y-3">
            <h2 className="font-serif text-lg font-bold text-navy-900">
              Visibility
            </h2>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              <span>Published &amp; visible to customers</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
              />
              <span>Feature on Home Page</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{isEdit ? "Update Book" : "Publish Book"}</span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
