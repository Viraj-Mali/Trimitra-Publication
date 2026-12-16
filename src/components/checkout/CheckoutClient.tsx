"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Lock, Tag, Truck } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { formatINR } from "@/lib/utils/format";
import type { Address, SiteSettings } from "@/types/database";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (
        event: string,
        handler: (response: { error?: { description?: string; reason?: string } }) => void
      ) => void;
    };
  }
}

interface CheckoutClientProps {
  userEmail: string;
  userName: string;
  userPhone: string;
  savedAddresses: Address[];
  settings: SiteSettings;
}

export function CheckoutClient({
  userEmail,
  userName,
  userPhone,
  savedAddresses,
  settings,
}: CheckoutClientProps) {
  const router = useRouter();
  const { items, subtotal, totalWeightGrams, hydrated, clearCart } = useCart();

  const defaultAddr =
    savedAddresses.find((a) => a.is_default) ?? savedAddresses[0] ?? null;

  const [address, setAddress] = useState({
    full_name: defaultAddr?.full_name || userName || "",
    phone: defaultAddr?.phone || userPhone || "",
    email: defaultAddr?.email || userEmail || "",
    address_line1: defaultAddr?.address_line1 || "",
    address_line2: defaultAddr?.address_line2 || "",
    city: defaultAddr?.city || "",
    state: defaultAddr?.state || "",
    pin_code: defaultAddr?.pin_code || "",
  });
  const [saveAddress, setSaveAddress] = useState(!defaultAddr);
  const [customerNotes, setCustomerNotes] = useState("");

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discount: number;
  } | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);

  const [shippingFee, setShippingFee] = useState<number>(
    settings.free_shipping_threshold > 0 && subtotal >= settings.free_shipping_threshold
      ? 0
      : settings.flat_shipping_fee
  );
  const [shippingNote, setShippingNote] = useState<string>(
    "Enter 6-digit PIN code to check courier availability"
  );
  const [serviceable, setServiceable] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Load Razorpay Checkout script safely
  useEffect(() => {
    if (document.getElementById("razorpay-checkout-js")) return;
    const script = document.createElement("script");
    script.id = "razorpay-checkout-js";
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    document.body.appendChild(script);
  }, []);

  // Recompute shipping quote whenever PIN code reaches 6 digits or subtotal changes
  useEffect(() => {
    const pin = address.pin_code.trim();
    if (!/^[1-9][0-9]{5}$/.test(pin) || items.length === 0) return;

    const discountedSub = Math.max(0, subtotal - (appliedCoupon?.discount ?? 0));
    let active = true;

    fetch("/api/shipping/rates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin_code: pin,
        total_weight_grams: Math.max(100, totalWeightGrams),
        subtotal: discountedSub,
      }),
    })
      .then((r) => r.json())
      .then((quote) => {
        if (!active) return;
        if (typeof quote.shippingCharges === "number") {
          setShippingFee(quote.shippingCharges);
          setServiceable(quote.serviceable !== false);
          setShippingNote(
            quote.serviceable === false
              ? "Courier delivery unavailable for this PIN code"
              : `${quote.courierName}${quote.estimatedDays ? ` (${quote.estimatedDays})` : ""}`
          );
        }
      })
      .catch(() => {
        // Keep fallback shipping fee
      });

    return () => {
      active = false;
    };
  }, [address.pin_code, subtotal, totalWeightGrams, appliedCoupon, items.length]);

  const discountAmount = appliedCoupon?.discount ?? 0;
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount =
    settings.gst_rate_percent > 0
      ? Math.round(((taxable * settings.gst_rate_percent) / 100) * 100) / 100
      : 0;
  const grandTotal = Math.round((taxable + shippingFee + taxAmount) * 100) / 100;

  const handleApplyCoupon = async () => {
    setCouponMsg(null);
    if (!couponInput.trim()) return;

    const res = await fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: couponInput.trim(), subtotal }),
    });
    const json = await res.json();
    if (!res.ok) {
      setAppliedCoupon(null);
      setCouponMsg(json.error || "Invalid coupon code");
      return;
    }
    setAppliedCoupon({ code: json.code, discount: Number(json.discount_amount) });
    setCouponMsg(`Coupon ${json.code} applied! Saved ${formatINR(json.discount_amount)}.`);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!serviceable) {
      setError("Please enter a serviceable Indian PIN code.");
      return;
    }
    setSubmitting(true);

    try {
      const res = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({ type: i.type, id: i.id, quantity: i.quantity })),
          address,
          save_address: saveAddress,
          coupon_code: appliedCoupon?.code || "",
          customer_notes: customerNotes,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not start checkout.");
        setSubmitting(false);
        return;
      }

      if (!window.Razorpay) {
        await fetch("/api/checkout/cancel-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order_id: json.order_id }),
        }).catch(() => {});
        setError(
          "Razorpay payment script could not load. Please disable blockers or refresh."
        );
        setSubmitting(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: json.razorpay_key_id,
        amount: json.amount_paise,
        currency: json.currency,
        name: settings.brand_name,
        description: `Order ${json.order_number}`,
        order_id: json.razorpay_order_id,
        prefill: {
          name: address.full_name,
          email: address.email,
          contact: address.phone,
        },
        theme: { color: "#0f2342" },
        handler: async (rzpResponse: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              order_id: json.order_id,
              razorpay_order_id: rzpResponse.razorpay_order_id,
              razorpay_payment_id: rzpResponse.razorpay_payment_id,
              razorpay_signature: rzpResponse.razorpay_signature,
            }),
          });
          const verifyJson = await verifyRes.json();
          if (!verifyRes.ok) {
            setError(
              verifyJson.error ||
                "Payment verification failed. Contact support with your order number."
            );
            setSubmitting(false);
            return;
          }
          clearCart();
          router.push(`/account/orders/${json.order_id}?paid=1`);
        },
        modal: {
          ondismiss: () => {
            fetch("/api/checkout/cancel-order", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ order_id: json.order_id }),
            }).catch(() => {});
            setError("Payment was cancelled. Your cart items are still saved.");
            setSubmitting(false);
          },
        },
      });

      rzp.on("payment.failed", (failRes) => {
        fetch("/api/checkout/cancel-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order_id: json.order_id }),
        }).catch(() => {});
        setError(
          failRes?.error?.description ||
            "Payment failed. Please try again with another payment method."
        );
        setSubmitting(false);
      });

      rzp.open();
    } catch {
      setError("Network error during checkout initialization.");
      setSubmitting(false);
    }
  };

  if (!hydrated) {
    return <p className="text-sm text-muted">Loading checkout...</p>;
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-beige-300 bg-white p-10 text-center">
        <h1 className="font-serif text-2xl font-bold text-navy-900">
          Your Cart is Empty
        </h1>
        <p className="mt-2 text-sm text-muted">
          Add at least one book or combo before proceeding to checkout.
        </p>
        <Link
          href="/books"
          className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white"
        >
          Browse Books
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handlePlaceOrder} className="grid gap-8 lg:grid-cols-12">
      <div className="lg:col-span-7 space-y-6">
        {savedAddresses.length > 0 && (
          <section className="rounded-2xl border border-beige-300 bg-white p-5 shadow-sm">
            <h2 className="font-serif text-lg font-bold text-navy-900">
              Select Saved Address
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {savedAddresses.map((sa) => (
                <button
                  key={sa.id}
                  type="button"
                  onClick={() =>
                    setAddress({
                      full_name: sa.full_name,
                      phone: sa.phone,
                      email: sa.email,
                      address_line1: sa.address_line1,
                      address_line2: sa.address_line2 || "",
                      city: sa.city,
                      state: sa.state,
                      pin_code: sa.pin_code,
                    })
                  }
                  className="rounded-xl border border-beige-300 bg-beige-50 p-3 text-left text-xs hover:border-navy-800"
                >
                  <p className="font-bold text-navy-900">{sa.full_name}</p>
                  <p className="mt-1 text-navy-800">
                    {sa.address_line1}, {sa.city} - {sa.pin_code}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm space-y-4">
          <h2 className="font-serif text-xl font-bold text-navy-900">
            Delivery Details
          </h2>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
            >
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="chk-name" className="mb-1 block text-sm font-semibold">
                Full Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="chk-name"
                name="full_name"
                type="text"
                required
                autoComplete="shipping name"
                value={address.full_name}
                onChange={(e) => setAddress({ ...address, full_name: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
              />
            </div>

            <div>
              <label htmlFor="chk-phone" className="mb-1 block text-sm font-semibold">
                Mobile Number (10 digits) <span aria-hidden="true">*</span>
              </label>
              <input
                id="chk-phone"
                name="phone"
                type="tel"
                inputMode="numeric"
                pattern="[6-9][0-9]{9}"
                required
                autoComplete="shipping tel-national"
                value={address.phone}
                onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
              />
            </div>
          </div>

          <div>
            <label htmlFor="chk-email" className="mb-1 block text-sm font-semibold">
              Email for Order &amp; Invoice <span aria-hidden="true">*</span>
            </label>
            <input
              id="chk-email"
              name="email"
              type="email"
              required
              autoComplete="shipping email"
              value={address.email}
              onChange={(e) => setAddress({ ...address, email: e.target.value })}
              className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
            />
          </div>

          <div>
            <label htmlFor="chk-line1" className="mb-1 block text-sm font-semibold">
              Full Street / Hostel / House Address <span aria-hidden="true">*</span>
            </label>
            <input
              id="chk-line1"
              name="address_line1"
              type="text"
              required
              autoComplete="shipping address-line1"
              value={address.address_line1}
              onChange={(e) => setAddress({ ...address, address_line1: e.target.value })}
              className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
            />
          </div>

          <div>
            <label htmlFor="chk-line2" className="mb-1 block text-sm font-semibold">
              Landmark / Area (optional)
            </label>
            <input
              id="chk-line2"
              name="address_line2"
              type="text"
              autoComplete="shipping address-line2"
              value={address.address_line2}
              onChange={(e) => setAddress({ ...address, address_line2: e.target.value })}
              className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="chk-city" className="mb-1 block text-sm font-semibold">
                City <span aria-hidden="true">*</span>
              </label>
              <input
                id="chk-city"
                name="city"
                type="text"
                required
                autoComplete="shipping address-level2"
                value={address.city}
                onChange={(e) => setAddress({ ...address, city: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
              />
            </div>

            <div>
              <label htmlFor="chk-state" className="mb-1 block text-sm font-semibold">
                State <span aria-hidden="true">*</span>
              </label>
              <input
                id="chk-state"
                name="state"
                type="text"
                required
                autoComplete="shipping address-level1"
                value={address.state}
                onChange={(e) => setAddress({ ...address, state: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
              />
            </div>

            <div>
              <label htmlFor="chk-pin" className="mb-1 block text-sm font-semibold">
                PIN Code <span aria-hidden="true">*</span>
              </label>
              <input
                id="chk-pin"
                name="pin_code"
                type="text"
                inputMode="numeric"
                pattern="[1-9][0-9]{5}"
                maxLength={6}
                required
                autoComplete="shipping postal-code"
                value={address.pin_code}
                onChange={(e) => setAddress({ ...address, pin_code: e.target.value })}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
              />
            </div>
          </div>

          <p className="flex items-center gap-2 text-xs text-navy-800">
            <Truck className="h-4 w-4 text-navy-700" aria-hidden="true" />
            <span>{shippingNote}</span>
          </p>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={saveAddress}
              onChange={(e) => setSaveAddress(e.target.checked)}
            />
            <span>Save this address to my account</span>
          </label>

          <div>
            <label htmlFor="chk-notes" className="mb-1 block text-sm font-semibold">
              Delivery Instructions (optional)
            </label>
            <textarea
              id="chk-notes"
              rows={2}
              maxLength={500}
              value={customerNotes}
              onChange={(e) => setCustomerNotes(e.target.value)}
              className="w-full rounded-lg border border-beige-300 p-3 text-sm"
            />
          </div>
        </section>
      </div>

      {/* Summary & Payment Column */}
      <aside className="lg:col-span-5 space-y-5">
        <div className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm space-y-5">
          <h2 className="font-serif text-xl font-bold text-navy-900">
            Order &amp; Payment Summary
          </h2>

          <ul className="divide-y divide-beige-200 text-sm">
            {items.map((item) => (
              <li key={`${item.type}-${item.id}`} className="flex justify-between py-2.5">
                <div>
                  <p className="font-semibold text-navy-900">
                    {item.title} × {item.quantity}
                  </p>
                </div>
                <p className="font-bold text-navy-900">
                  {formatINR(item.price * item.quantity)}
                </p>
              </li>
            ))}
          </ul>

          {/* Coupon Code */}
          <div className="rounded-xl border border-beige-200 bg-beige-50 p-3.5 space-y-2">
            <label htmlFor="coupon-code" className="flex items-center gap-1.5 text-xs font-bold uppercase text-navy-900">
              <Tag className="h-3.5 w-3.5 text-gold-600" aria-hidden="true" />
              Have a Coupon Code?
            </label>
            <div className="flex gap-2">
              <input
                id="coupon-code"
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Enter code"
                className="min-h-10 flex-1 rounded-lg border border-beige-300 bg-white px-3 text-sm uppercase"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="min-h-10 rounded-lg bg-navy-900 px-4 text-xs font-semibold text-white hover:bg-navy-800"
              >
                Apply
              </button>
            </div>
            {couponMsg && (
              <p
                role="status"
                className={`text-xs font-medium ${
                  appliedCoupon ? "text-emerald-800" : "text-rose-700"
                }`}
              >
                {couponMsg}
              </p>
            )}
          </div>

          <dl className="space-y-2 border-t border-beige-200 pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd className="font-semibold">{formatINR(subtotal)}</dd>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-800">
                <dt>Coupon Discount</dt>
                <dd className="font-semibold">− {formatINR(discountAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted">Courier Shipping</dt>
              <dd className="font-semibold">
                {shippingFee === 0 ? "FREE" : formatINR(shippingFee)}
              </dd>
            </div>
            {taxAmount > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">GST ({settings.gst_rate_percent}%)</dt>
                <dd className="font-semibold">{formatINR(taxAmount)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t border-beige-300 pt-3 text-lg font-bold text-navy-900">
              <dt>Total Payable</dt>
              <dd>{formatINR(grandTotal)}</dd>
            </div>
          </dl>

          <button
            type="submit"
            disabled={submitting || !serviceable}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-5 text-base font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Lock className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {submitting ? "Processing Payment..." : `Pay ${formatINR(grandTotal)} Online`}
            </span>
          </button>

          <div className="space-y-1 text-center text-xs text-muted">
            <p className="inline-flex items-center justify-center gap-1 font-medium text-navy-800">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              UPI • Google Pay • PhonePe • Cards • Net Banking via Razorpay
            </p>
          </div>
        </div>
      </aside>
    </form>
  );
}
