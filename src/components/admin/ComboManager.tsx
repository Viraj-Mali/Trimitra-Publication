"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { formatINR } from "@/lib/utils/format";
import type { Book, Combo } from "@/types/database";

export function ComboManager({
  books,
  combos,
}: {
  books: Book[];
  combos: Combo[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [comboPrice, setComboPrice] = useState("");
  const [selectedBookIds, setSelectedBookIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggleBook = (id: string) => {
    setSelectedBookIds((prev) =>
      prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/combos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          combo_price: Number(comboPrice),
          items: selectedBookIds.map((book_id) => ({ book_id, quantity: 1 })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error || "Could not create combo");
        return;
      }
      setTitle("");
      setDescription("");
      setComboPrice("");
      setSelectedBookIds([]);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/admin/combos?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) router.refresh();
  };

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <form
        onSubmit={handleCreate}
        className="lg:col-span-5 rounded-2xl border border-beige-300 bg-white p-5 shadow-sm space-y-4"
      >
        <h2 className="font-serif text-lg font-bold text-navy-900">
          Create Combo Offer
        </h2>
        {err && (
          <div role="alert" className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-900">
            {err}
          </div>
        )}
        <div>
          <label htmlFor="cmb-title" className="mb-1 block text-xs font-semibold">
            Combo Title *
          </label>
          <input
            id="cmb-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="First Year BAMS Complete Set"
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="cmb-desc" className="mb-1 block text-xs font-semibold">
            Description
          </label>
          <textarea
            id="cmb-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-beige-300 p-2.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="cmb-price" className="mb-1 block text-xs font-semibold">
            Combo Bundle Price (₹) *
          </label>
          <input
            id="cmb-price"
            type="number"
            min={1}
            required
            value={comboPrice}
            onChange={(e) => setComboPrice(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold">Select Books (min 2) *</p>
          <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-lg border border-beige-200 p-2.5">
            {books.map((b) => (
              <label key={b.id} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={selectedBookIds.includes(b.id)}
                  onChange={() => toggleBook(b.id)}
                />
                <span>
                  {b.title} ({formatINR(b.selling_price)})
                </span>
              </label>
            ))}
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="min-h-11 w-full rounded-lg bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
        >
          {saving ? "Creating..." : "Publish Combo Offer"}
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {combos.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-beige-300 bg-white p-8 text-center text-sm text-muted">
            No combo offers created yet.
          </p>
        ) : (
          combos.map((c) => (
            <div
              key={c.id}
              className="flex items-start justify-between gap-4 rounded-2xl border border-beige-300 bg-white p-5 shadow-sm"
            >
              <div>
                <h3 className="font-serif text-lg font-bold text-navy-900">
                  {c.title}
                </h3>
                <p className="text-sm font-bold text-emerald-800">
                  {formatINR(c.combo_price)}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Includes {(c.combo_items ?? []).length} books
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(c.id)}
                aria-label={`Delete ${c.title}`}
                className="min-h-10 min-w-10 rounded-lg text-rose-700 hover:bg-rose-50 flex items-center justify-center"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
