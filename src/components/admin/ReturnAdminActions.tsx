"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ReturnAdminActions({
  returnId,
  currentStatus,
}: {
  returnId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const act = async (status: "approved" | "rejected" | "refunded") => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/returns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: returnId, status, admin_notes: notes || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error || "Action failed");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  if (currentStatus === "refunded" || currentStatus === "rejected") {
    return (
      <span className="text-xs font-semibold uppercase text-muted">
        Closed ({currentStatus})
      </span>
    );
  }

  return (
    <div className="space-y-2">
      {err && <p className="text-xs text-rose-700">{err}</p>}
      <input
        type="text"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Admin note (optional)"
        aria-label="Admin note for return request"
        className="min-h-9 w-full rounded border border-beige-300 px-2.5 text-xs"
      />
      <div className="flex flex-wrap gap-1.5">
        {currentStatus === "requested" && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => act("approved")}
              className="min-h-9 rounded bg-sky-700 px-2.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => act("rejected")}
              className="min-h-9 rounded bg-rose-700 px-2.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
            >
              Reject
            </button>
          </>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => act("refunded")}
          className="min-h-9 rounded bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          Process Refund
        </button>
      </div>
    </div>
  );
}
