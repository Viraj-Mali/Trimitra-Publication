"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";

export function CancelOrderButton({
  orderId,
  orderNumber,
  isPaid,
}: {
  orderId: string;
  orderNumber: string;
  isPaid: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleConfirmCancel = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reason.trim() ? { reason: reason.trim() } : {}),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setError(json.error || "Could not cancel this order.");
        return;
      }
      setSuccessMessage(
        json.message ||
          (isPaid
            ? "Order cancelled and full refund initiated to your original payment method."
            : "Order cancelled and stock reservation released.")
      );
      setOpen(false);
      router.refresh();
    } catch {
      setError("Network error while cancelling order. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (successMessage) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
        <div>
          <p className="font-semibold">Order Cancelled</p>
          <p className="mt-0.5 text-xs">{successMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-base font-bold text-navy-900">
            Need to cancel this order?
          </h2>
          <p className="mt-1 text-xs text-muted">
            Eligible for instant cancellation before packing and courier dispatch.{" "}
            {isPaid
              ? "A full refund will be initiated automatically via Razorpay."
              : "Your pending reservation will be released immediately."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-4 text-xs font-semibold text-rose-800 hover:bg-rose-100"
        >
          <XCircle className="h-4 w-4" aria-hidden="true" />
          <span>Cancel Order</span>
        </button>
      </div>

      <ModalDialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={`Cancel Order ${orderNumber}`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <p>
              {isPaid
                ? "Cancelling this order will initiate a full refund to your original Razorpay payment method (typically credited in 5–7 business days)."
                : "Cancelling this order will release your reserved items immediately."}
            </p>
          </div>

          <div>
            <label htmlFor="cancel-reason" className="mb-1 block text-xs font-semibold text-navy-900">
              Reason (optional)
            </label>
            <textarea
              id="cancel-reason"
              rows={3}
              maxLength={400}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ordered by mistake, need to change address, etc."
              className="w-full rounded-lg border border-beige-300 px-3 py-2 text-sm"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
              className="inline-flex min-h-11 items-center rounded-lg border border-beige-300 px-4 text-sm font-semibold text-navy-900 hover:bg-beige-100 disabled:opacity-60"
            >
              Keep Order
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmCancel}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{busy ? "Cancelling..." : "Confirm Cancellation"}</span>
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
