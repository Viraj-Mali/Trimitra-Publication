"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Heart,
  KeyRound,
  LogOut,
  MapPin,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  User,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { useCart } from "@/hooks/useCart";
import { formatINR } from "@/lib/utils/format";
import type { Address, Book, CustomerProfile } from "@/types/database";

interface WishlistRow {
  created_at: string;
  book: Book | null;
}

interface AccountManagerProps {
  initialProfile: CustomerProfile | null;
  initialAddresses: Address[];
  initialWishlist: WishlistRow[];
  userEmail: string;
  isAdmin: boolean;
}

export function AccountManager({
  initialProfile,
  initialAddresses,
  initialWishlist,
  userEmail,
  isAdmin,
}: AccountManagerProps) {
  const router = useRouter();
  const { addItem } = useCart();

  const [fullName, setFullName] = useState(initialProfile?.full_name || "");
  const [phone, setPhone] = useState(initialProfile?.phone || "");
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [addresses, setAddresses] = useState<Address[]>(initialAddresses);
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [addrForm, setAddrForm] = useState({
    full_name: initialProfile?.full_name || "",
    phone: initialProfile?.phone || "",
    email: userEmail,
    address_line1: "",
    address_line2: "",
    city: "",
    state: "",
    pin_code: "",
    is_default: initialAddresses.length === 0,
  });
  const [addrError, setAddrError] = useState<string | null>(null);
  const [savingAddr, setSavingAddr] = useState(false);

  const [wishlist, setWishlist] = useState<WishlistRow[]>(initialWishlist);
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    if (newPassword.length < 8) {
      setPwErr("Password must be at least 8 characters.");
      return;
    }
    setSavingPw(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setPwErr(error.message);
        return;
      }
      setNewPassword("");
      setPwMsg("Password updated successfully.");
    } finally {
      setSavingPw(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    setSavingProfile(true);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: fullName, phone }),
      });
      const json = await res.json();
      if (!res.ok) {
        setProfileErr(json.error || "Failed to update profile");
      } else {
        setProfileMsg("Profile updated successfully.");
      }
    } catch {
      setProfileErr("Network error while updating profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError(null);
    setSavingAddr(true);
    try {
      const res = await fetch("/api/account/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(addrForm),
      });
      const json = await res.json();
      if (!res.ok) {
        setAddrError(json.error || "Failed to save address");
        return;
      }
      setAddresses((prev) =>
        addrForm.is_default
          ? [json.address, ...prev.map((a) => ({ ...a, is_default: false }))]
          : [...prev, json.address]
      );
      setShowAddAddress(false);
      setAddrForm({
        full_name: fullName,
        phone,
        email: userEmail,
        address_line1: "",
        address_line2: "",
        city: "",
        state: "",
        pin_code: "",
        is_default: false,
      });
    } catch {
      setAddrError("Network error while saving address.");
    } finally {
      setSavingAddr(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const res = await fetch(`/api/account/addresses?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    }
  };

  const handleRemoveWishlist = async (bookId: string) => {
    const res = await fetch(
      `/api/account/wishlist?book_id=${encodeURIComponent(bookId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setWishlist((prev) => prev.filter((w) => w.book?.id !== bookId));
    }
  };

  return (
    <div className="space-y-8">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-beige-300 bg-white p-6 shadow-sm">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
            My Account
          </h1>
          <p className="mt-1 text-sm text-muted">{userEmail}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/account/orders"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800"
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            <span>My Orders</span>
          </Link>
          {isAdmin && (
            <Link
              href="/admin"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-gold-600 px-4 py-2 text-sm font-semibold text-white hover:bg-gold-500"
            >
              <span>Admin Dashboard</span>
            </Link>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-beige-300 bg-beige-50 px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-beige-200"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Profile Form */}
        <section
          aria-labelledby="profile-heading"
          className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm"
        >
          <div className="mb-4 flex items-center gap-2">
            <User className="h-5 w-5 text-navy-800" aria-hidden="true" />
            <h2 id="profile-heading" className="font-serif text-xl font-bold text-navy-900">
              Personal Details
            </h2>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            {profileErr && (
              <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
                {profileErr}
              </div>
            )}
            {profileMsg && (
              <div role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
                {profileMsg}
              </div>
            )}

            <div>
              <label htmlFor="acc-name" className="mb-1 block text-sm font-semibold">
                Full Name
              </label>
              <input
                id="acc-name"
                name="full_name"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
              />
            </div>

            <div>
              <label htmlFor="acc-phone" className="mb-1 block text-sm font-semibold">
                Mobile Number
              </label>
              <input
                id="acc-phone"
                name="phone"
                type="tel"
                inputMode="numeric"
                pattern="[6-9][0-9]{9}"
                autoComplete="tel-national"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-11 rounded-lg bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
            >
              {savingProfile ? "Saving..." : "Save Changes"}
            </button>
          </form>
        </section>

        {/* Saved Addresses */}
        <section
          aria-labelledby="addresses-heading"
          className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-navy-800" aria-hidden="true" />
              <h2 id="addresses-heading" className="font-serif text-xl font-bold text-navy-900">
                Saved Delivery Addresses
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAddAddress((v) => !v)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-beige-300 bg-beige-50 px-3 text-sm font-semibold text-navy-900 hover:bg-beige-200"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{showAddAddress ? "Cancel" : "Add Address"}</span>
            </button>
          </div>

          {showAddAddress && (
            <form
              onSubmit={handleAddAddress}
              className="mb-6 space-y-3 rounded-xl border border-beige-200 bg-beige-50 p-4"
            >
              {addrError && (
                <div role="alert" className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-900">
                  {addrError}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="addr-name" className="mb-1 block text-xs font-semibold">
                    Full Name *
                  </label>
                  <input
                    id="addr-name"
                    type="text"
                    required
                    autoComplete="shipping name"
                    value={addrForm.full_name}
                    onChange={(e) => setAddrForm({ ...addrForm, full_name: e.target.value })}
                    className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="addr-phone" className="mb-1 block text-xs font-semibold">
                    Mobile Number *
                  </label>
                  <input
                    id="addr-phone"
                    type="tel"
                    inputMode="numeric"
                    pattern="[6-9][0-9]{9}"
                    required
                    autoComplete="shipping tel-national"
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                    className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="addr-email" className="mb-1 block text-xs font-semibold">
                  Email *
                </label>
                <input
                  id="addr-email"
                  type="email"
                  required
                  autoComplete="shipping email"
                  value={addrForm.email}
                  onChange={(e) => setAddrForm({ ...addrForm, email: e.target.value })}
                  className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="addr-line1" className="mb-1 block text-xs font-semibold">
                  Address Line 1 *
                </label>
                <input
                  id="addr-line1"
                  type="text"
                  required
                  autoComplete="shipping address-line1"
                  value={addrForm.address_line1}
                  onChange={(e) => setAddrForm({ ...addrForm, address_line1: e.target.value })}
                  className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="addr-line2" className="mb-1 block text-xs font-semibold">
                  Address Line 2 (Landmark / Area)
                </label>
                <input
                  id="addr-line2"
                  type="text"
                  autoComplete="shipping address-line2"
                  value={addrForm.address_line2}
                  onChange={(e) => setAddrForm({ ...addrForm, address_line2: e.target.value })}
                  className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="addr-city" className="mb-1 block text-xs font-semibold">
                    City *
                  </label>
                  <input
                    id="addr-city"
                    type="text"
                    required
                    autoComplete="shipping address-level2"
                    value={addrForm.city}
                    onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                    className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="addr-state" className="mb-1 block text-xs font-semibold">
                    State *
                  </label>
                  <input
                    id="addr-state"
                    type="text"
                    required
                    autoComplete="shipping address-level1"
                    value={addrForm.state}
                    onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                    className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="addr-pin" className="mb-1 block text-xs font-semibold">
                    PIN Code *
                  </label>
                  <input
                    id="addr-pin"
                    type="text"
                    inputMode="numeric"
                    pattern="[1-9][0-9]{5}"
                    maxLength={6}
                    required
                    autoComplete="shipping postal-code"
                    value={addrForm.pin_code}
                    onChange={(e) => setAddrForm({ ...addrForm, pin_code: e.target.value })}
                    className="min-h-11 w-full rounded-lg border border-beige-300 bg-white px-3 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={addrForm.is_default}
                  onChange={(e) => setAddrForm({ ...addrForm, is_default: e.target.checked })}
                />
                <span>Set as default delivery address</span>
              </label>
              <button
                type="submit"
                disabled={savingAddr}
                className="min-h-11 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
              >
                {savingAddr ? "Saving..." : "Save Address"}
              </button>
            </form>
          )}

          {addresses.length === 0 ? (
            <p className="rounded-xl border border-dashed border-beige-300 p-6 text-center text-sm text-muted">
              No saved addresses yet. Add one here or during checkout.
            </p>
          ) : (
            <ul className="space-y-3">
              {addresses.map((addr) => (
                <li
                  key={addr.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-beige-200 bg-beige-50/60 p-4"
                >
                  <div className="text-sm">
                    <p className="font-semibold text-navy-900">
                      {addr.full_name}{" "}
                      {addr.is_default && (
                        <span className="ml-2 rounded-full bg-navy-900 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                          Default
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-navy-800">
                      {addr.address_line1}
                      {addr.address_line2 ? `, ${addr.address_line2}` : ""}
                    </p>
                    <p className="text-navy-800">
                      {addr.city}, {addr.state} — {addr.pin_code}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Phone: {addr.phone} • Email: {addr.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(addr.id)}
                    aria-label={`Delete address for ${addr.full_name}`}
                    className="min-h-10 min-w-10 rounded-lg p-2 text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Wishlist & Update Password */}
      <div className="grid gap-8 lg:grid-cols-12">
        <section
          aria-labelledby="wishlist-heading"
          className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm lg:col-span-7"
        >
        <div className="mb-4 flex items-center gap-2">
          <Heart className="h-5 w-5 text-gold-600" aria-hidden="true" />
          <h2 id="wishlist-heading" className="font-serif text-xl font-bold text-navy-900">
            Saved Wishlist
          </h2>
        </div>

        {wishlist.length === 0 ? (
          <p className="rounded-xl border border-dashed border-beige-300 p-6 text-center text-sm text-muted">
            Your wishlist is empty.{" "}
            <Link href="/books" className="font-semibold text-navy-900 underline">
              Browse books
            </Link>{" "}
            and save your favourites.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {wishlist.map(({ book }) => {
              if (!book) return null;
              const cover =
                book.book_images?.find((img) => img.is_primary)?.image_url ||
                book.book_images?.[0]?.image_url ||
                null;
              const stock = book.inventory?.available_stock ?? 0;

              return (
                <div
                  key={book.id}
                  className="flex flex-col justify-between rounded-xl border border-beige-200 bg-beige-50/50 p-4"
                >
                  <div>
                    <Link
                      href={`/books/${book.slug}`}
                      className="font-serif text-base font-bold text-navy-900 hover:underline"
                    >
                      {book.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">{book.author_name}</p>
                    <p className="mt-2 text-base font-bold text-navy-900">
                      {formatINR(book.selling_price)}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={stock <= 0}
                      onClick={() =>
                        addItem({
                          type: "book",
                          id: book.id,
                          slug: book.slug,
                          title: book.title,
                          author_name: book.author_name,
                          image_url: cover,
                          mrp: Number(book.mrp),
                          price: Number(book.selling_price),
                          weight_grams: book.weight_grams,
                          max_stock: stock,
                        })
                      }
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-50"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{stock > 0 ? "Add to Cart" : "Out of Stock"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveWishlist(book.id)}
                      aria-label={`Remove ${book.title} from wishlist`}
                      className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-beige-300 bg-white text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Change Password */}
      <section
        aria-labelledby="password-heading"
        className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm lg:col-span-5"
      >
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-navy-800" aria-hidden="true" />
          <h2 id="password-heading" className="font-serif text-xl font-bold text-navy-900">
            Update Password
          </h2>
        </div>

        <form onSubmit={handlePasswordChange} className="max-w-md space-y-4">
          {pwErr && (
            <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
              {pwErr}
            </div>
          )}
          {pwMsg && (
            <div role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
              {pwMsg}
            </div>
          )}
          <div>
            <label htmlFor="acc-new-pw" className="mb-1 block text-sm font-semibold">
              New Password (min 8 characters)
            </label>
            <input
              id="acc-new-pw"
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-beige-300 px-3 text-base"
            />
          </div>
          <button
            type="submit"
            disabled={savingPw}
            className="min-h-11 rounded-lg bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
          >
            {savingPw ? "Updating..." : "Update Password"}
          </button>
        </form>
        </section>
      </div>
    </div>
  );
}
