"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function InquiryStatusControl({
  id,
  status,
}: {
  id: string;
  status: string;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(status);
  const [busy, setBusy] = useState(false);

  const handleChange = async (next: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: next }),
      });
      if (res.ok) {
        setCurrent(next);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <select
      aria-label="Inquiry status"
      disabled={busy}
      value={current}
      onChange={(e) => handleChange(e.target.value)}
      className="min-h-9 rounded-lg border border-beige-300 bg-white px-2.5 text-xs font-semibold"
    >
      <option value="new">New</option>
      <option value="in_progress">In Progress</option>
      <option value="resolved">Resolved</option>
    </select>
  );
}
