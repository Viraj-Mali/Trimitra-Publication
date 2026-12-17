"use client";

import React, { useState } from "react";
import { Loader2, Send } from "lucide-react";

export function ContactForm() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
    website: "", // Honeypot
  });
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; msg: string } | null>(
    null
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setLoading(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatus({ type: "err", msg: json.error || "Could not send message." });
        return;
      }
      setStatus({
        type: "ok",
        msg: "Thank you! Your message has been received. Our team will respond shortly.",
      });
      setForm({
        name: "",
        email: "",
        phone: "",
        subject: "",
        message: "",
        website: "",
      });
    } catch {
      setStatus({ type: "err", msg: "Network error while sending message." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {status && (
        <div
          role={status.type === "err" ? "alert" : "status"}
          className={`rounded-lg border px-4 py-3 text-sm font-medium ${
            status.type === "err"
              ? "border-rose-300 bg-rose-50 text-rose-900"
              : "border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          {status.msg}
        </div>
      )}

      {/* Honeypot field hidden from screen readers and keyboard focus */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="cnt-website">Website</label>
        <input
          id="cnt-website"
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => setForm({ ...form, website: e.target.value })}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cnt-name" className="mb-1 block text-sm font-semibold">
            Full Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="cnt-name"
            type="text"
            required
            autoComplete="name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
          />
        </div>
        <div>
          <label htmlFor="cnt-phone" className="mb-1 block text-sm font-semibold">
            Mobile Number (10 digits)
          </label>
          <input
            id="cnt-phone"
            type="tel"
            inputMode="numeric"
            pattern="[6-9][0-9]{9}"
            autoComplete="tel-national"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
          />
        </div>
      </div>

      <div>
        <label htmlFor="cnt-email" className="mb-1 block text-sm font-semibold">
          Email Address <span aria-hidden="true">*</span>
        </label>
        <input
          id="cnt-email"
          type="email"
          required
          autoComplete="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
        />
      </div>

      <div>
        <label htmlFor="cnt-sub" className="mb-1 block text-sm font-semibold">
          Subject <span aria-hidden="true">*</span>
        </label>
        <input
          id="cnt-sub"
          type="text"
          required
          value={form.subject}
          onChange={(e) => setForm({ ...form, subject: e.target.value })}
          placeholder="Order help / Bulk college inquiry / Book question"
          className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
        />
      </div>

      <div>
        <label htmlFor="cnt-msg" className="mb-1 block text-sm font-semibold">
          Message <span aria-hidden="true">*</span>
        </label>
        <textarea
          id="cnt-msg"
          required
          minLength={10}
          maxLength={2500}
          rows={5}
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          className="w-full rounded-lg border border-beige-300 p-3 text-base"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-navy-900 px-6 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Send className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{loading ? "Sending..." : "Send Message"}</span>
      </button>
    </form>
  );
}
