"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { formatINR } from "@/lib/utils/format";
import type { Coupon } from "@/types/database";

export function CouponManager({ coupons }: { coupons: Coupon[] }) {
  const router = useRouter();
  const [form, setForm] = useState({
    code: "",
    description: "",
    discount_type: "percentage" as "percentage" | "fixed",
    discount_value: "10",
    min_order_amount: "0",
    max_discount_amount: "",
    usage_limit: "",
    valid_until: "",
  });
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          max_discount_amount: form.max_discount_amount || null,
          usage_limit: form.usage_limit || null,
          valid_until: form.valid_until ? new Date(form.valid_until).toISOString() : null,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error || "Could not create coupon");
        return;
      }
      setForm({
        code: "",
        description: "",
        discount_type: "percentage",
        discount_value: "10",
        min_order_amount: "0",
        max_discount_amount: "",
        usage_limit: "",
        valid_until: "",
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (id: string, is_active: boolean) => {
    await fetch("/api/admin/coupons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, is_active: !is_active }),
    });
    router.refresh();
  };

  const deleteCoupon = async (id: string) => {
    await fetch(`/api/admin/coupons?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    router.refresh();
  };

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <form
        onSubmit={handleCreate}
        className="lg:col-span-5 rounded-2xl border border-beige-300 bg-white p-5 shadow-sm space-y-4"
      >
        <h2 className="font-serif text-lg font-bold text-navy-900">
          Create Discount Coupon
        </h2>
        {err && (
          <div role="alert" className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-900">
            {err}
          </div>
        )}
        <div>
          <label htmlFor="cp-code" className="mb-1 block text-xs font-semibold">
            Coupon Code *
          </label>
          <input
            id="cp-code"
            type="text"
            required
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            placeholder="BAMS10"
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm uppercase"
          />
        </div>
        <div>
          <label htmlFor="cp-desc" className="mb-1 block text-xs font-semibold">
            Description
          </label>
          <input
            id="cp-desc"
            type="text"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="10% student welcome discount"
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="cp-type" className="mb-1 block text-xs font-semibold">
              Discount Type
            </label>
            <select
              id="cp-type"
              value={form.discount_type}
              onChange={(e) =>
                setForm({
                  ...form,
                  discount_type: e.target.value as "percentage" | "fixed",
                })
              }
              className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Flat Amount (₹)</option>
            </select>
          </div>
          <div>
            <label htmlFor="cp-val" className="mb-1 block text-xs font-semibold">
              Value *
            </label>
            <input
              id="cp-val"
              type="number"
              min={1}
              required
              value={form.discount_value}
              onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
              className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="cp-min" className="mb-1 block text-xs font-semibold">
              Min Order (₹)
            </label>
            <input
              id="cp-min"
              type="number"
              min={0}
              value={form.min_order_amount}
              onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })}
              className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="cp-max" className="mb-1 block text-xs font-semibold">
              Max Cap (₹, optional)
            </label>
            <input
              id="cp-max"
              type="number"
              min={0}
              value={form.max_discount_amount}
              onChange={(e) =>
                setForm({ ...form, max_discount_amount: e.target.value })
              }
              className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="cp-limit" className="mb-1 block text-xs font-semibold">
              Usage Limit (optional)
            </label>
            <input
              id="cp-limit"
              type="number"
              min={1}
              value={form.usage_limit}
              onChange={(e) => setForm({ ...form, usage_limit: e.target.value })}
              className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="cp-exp" className="mb-1 block text-xs font-semibold">
              Expiry Date (optional)
            </label>
            <input
              id="cp-exp"
              type="date"
              value={form.valid_until}
              onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
              className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-11 w-full rounded-lg bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
        >
          {saving ? "Creating..." : "Create Coupon"}
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {coupons.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-beige-300 bg-white p-8 text-center text-sm text-muted">
            No coupons created yet.
          </p>
        ) : (
          coupons.map((cp) => (
            <div
              key={cp.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-beige-300 bg-white p-4 shadow-sm"
            >
              <div>
                <p className="font-mono text-base font-bold text-navy-900">
                  {cp.code}
                </p>
                <p className="text-xs text-muted">
                  {cp.discount_type === "percentage"
                    ? `${cp.discount_value}% off`
                    : `${formatINR(cp.discount_value)} off`}{" "}
                  • Min order {formatINR(cp.min_order_amount)} • Used {cp.used_count}
                  {cp.usage_limit ? `/${cp.usage_limit}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleActive(cp.id, cp.is_active)}
                  className={`min-h-9 rounded-lg px-3 text-xs font-semibold ${
                    cp.is_active
                      ? "bg-emerald-100 text-emerald-900"
                      : "bg-slate-200 text-slate-800"
                  }`}
                >
                  {cp.is_active ? "Active" : "Paused"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteCoupon(cp.id)}
                  aria-label={`Delete coupon ${cp.code}`}
                  className="min-h-9 min-w-9 rounded-lg text-rose-700 hover:bg-rose-50 flex items-center justify-center"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
