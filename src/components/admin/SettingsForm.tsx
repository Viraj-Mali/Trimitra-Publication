"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import type { SiteSettings } from "@/types/database";

export function SettingsForm({ initial }: { initial: SiteSettings }) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error || "Failed to save settings");
        return;
      }
      setMsg("Website settings updated successfully.");
      router.refresh();
    } catch {
      setErr("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="max-w-3xl rounded-2xl border border-beige-300 bg-white p-6 shadow-sm space-y-5"
    >
      {err && (
        <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
          {err}
        </div>
      )}
      {msg && (
        <div role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          {msg}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="st-brand" className="mb-1 block text-xs font-semibold">
            Brand Name
          </label>
          <input
            id="st-brand"
            type="text"
            required
            value={form.brand_name}
            onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="st-tag" className="mb-1 block text-xs font-semibold">
            Tagline
          </label>
          <input
            id="st-tag"
            type="text"
            required
            value={form.tagline}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="st-author" className="mb-1 block text-xs font-semibold">
            Default Author Name
          </label>
          <input
            id="st-author"
            type="text"
            required
            value={form.author_name}
            onChange={(e) => setForm({ ...form, author_name: e.target.value })}
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="st-qual" className="mb-1 block text-xs font-semibold">
            Author Qualifications / Title
          </label>
          <input
            id="st-qual"
            type="text"
            value={form.author_qualifications}
            onChange={(e) =>
              setForm({ ...form, author_qualifications: e.target.value })
            }
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
      </div>

      <div>
        <label htmlFor="st-bio" className="mb-1 block text-xs font-semibold">
          About Author Bio
        </label>
        <textarea
          id="st-bio"
          rows={4}
          value={form.author_bio}
          onChange={(e) => setForm({ ...form, author_bio: e.target.value })}
          className="w-full rounded-lg border border-beige-300 p-3 text-sm"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="st-email" className="mb-1 block text-xs font-semibold">
            Support Email
          </label>
          <input
            id="st-email"
            type="email"
            required
            value={form.support_email}
            onChange={(e) => setForm({ ...form, support_email: e.target.value })}
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="st-wa" className="mb-1 block text-xs font-semibold">
            WhatsApp Number (with 91)
          </label>
          <input
            id="st-wa"
            type="text"
            required
            value={form.whatsapp_number}
            onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })}
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="st-phone" className="mb-1 block text-xs font-semibold">
            Display Support Phone
          </label>
          <input
            id="st-phone"
            type="text"
            required
            value={form.support_phone}
            onChange={(e) => setForm({ ...form, support_phone: e.target.value })}
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
      </div>

      <div>
        <label htmlFor="st-addr" className="mb-1 block text-xs font-semibold">
          Publisher Address
        </label>
        <input
          id="st-addr"
          type="text"
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
          className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
        />
      </div>

      <div className="grid gap-4 border-t border-beige-200 pt-4 sm:grid-cols-4">
        <div>
          <label htmlFor="st-gst" className="mb-1 block text-xs font-semibold">
            GST Rate (%)
          </label>
          <input
            id="st-gst"
            type="number"
            min={0}
            max={28}
            step="0.5"
            value={form.gst_rate_percent}
            onChange={(e) =>
              setForm({ ...form, gst_rate_percent: Number(e.target.value) })
            }
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="st-ship" className="mb-1 block text-xs font-semibold">
            Fallback Shipping (₹)
          </label>
          <input
            id="st-ship"
            type="number"
            min={0}
            value={form.flat_shipping_fee}
            onChange={(e) =>
              setForm({ ...form, flat_shipping_fee: Number(e.target.value) })
            }
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="st-free" className="mb-1 block text-xs font-semibold">
            Free Shipping Above (₹)
          </label>
          <input
            id="st-free"
            type="number"
            min={0}
            value={form.free_shipping_threshold}
            onChange={(e) =>
              setForm({
                ...form,
                free_shipping_threshold: Number(e.target.value),
              })
            }
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor="st-low" className="mb-1 block text-xs font-semibold">
            Low Stock Alert
          </label>
          <input
            id="st-low"
            type="number"
            min={0}
            value={form.low_stock_threshold}
            onChange={(e) =>
              setForm({ ...form, low_stock_threshold: Number(e.target.value) })
            }
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="min-h-11 rounded-lg bg-navy-900 px-6 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save Website Settings"}
      </button>
    </form>
  );
}
