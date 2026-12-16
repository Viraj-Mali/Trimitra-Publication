"use client";

import React, { useState } from "react";

export function ReturnRequestForm({
  orderId,
  existingStatus,
}: {
  orderId: string;
  existingStatus: string | null;
}) {
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState<string | null>(existingStatus);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (status) {
    return (
      <div className="rounded-xl border border-beige-300 bg-beige-50 p-4 text-sm">
        <p className="font-semibold text-navy-900">
          Return Request Status: <span className="uppercase">{status}</span>
        </p>
        <p className="mt-1 text-xs text-muted">
          Our team reviews return and refund requests within 24–48 business hours.
        </p>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error || "Could not submit return request.");
        return;
      }
      setStatus("requested");
    } catch {
      setErr("Network error while submitting return request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-beige-300 bg-white p-5 space-y-3"
    >
      <h3 className="font-serif text-lg font-bold text-navy-900">
        Request Return / Refund
      </h3>
      {err && (
        <div role="alert" className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-900">
          {err}
        </div>
      )}
      <div>
        <label htmlFor="ret-reason" className="mb-1 block text-xs font-semibold">
          Reason for Return (e.g., damaged print, wrong book received) *
        </label>
        <textarea
          id="ret-reason"
          required
          minLength={10}
          maxLength={1000}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full rounded-lg border border-beige-300 p-3 text-sm"
        />
      </div>
      <button
        type="submit"
        disabled={loading}
        className="min-h-11 rounded-lg bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
      >
        {loading ? "Submitting..." : "Submit Return Request"}
      </button>
    </form>
  );
}
