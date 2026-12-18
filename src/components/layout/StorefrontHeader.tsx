"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Menu,
  Search,
  ShoppingBag,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";

interface StorefrontHeaderProps {
  brandName: string;
  userSlot: React.ReactNode;
}

const DESKTOP_NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/books", label: "All Books" },
  { href: "/combos", label: "Combo Offers" },
  { href: "/about-author", label: "About Author" },
  { href: "/contact", label: "Contact" },
];

const MOBILE_NAV_LINKS = [
  ...DESKTOP_NAV_LINKS,
  { href: "/track-order", label: "Track Order" },
  { href: "/faq", label: "FAQ" },
];

export function StorefrontHeader({ brandName, userSlot }: StorefrontHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { totalCount, hydrated, openDrawer } = useCart();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const showCount = mounted && hydrated && totalCount > 0;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setMobileOpen(false);
    router.push(q ? `/books?q=${encodeURIComponent(q)}` : "/books");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-beige-300 bg-white/95 backdrop-blur-md">
      {/* Top academic announcement bar */}
      <div className="bg-navy-900 px-3 py-1.5 text-center text-[11px] font-medium text-beige-100 sm:px-4 sm:text-xs">
        <span className="sm:hidden">
          BAMS Printed Books • Free Shipping ≥ ₹999
        </span>
        <span className="hidden sm:inline">
          Physical Printed BAMS &amp; Ayurvedic Medical Textbooks • Pan-India Courier Delivery • Secure Online Payments
        </span>
      </div>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2.5 px-4 py-3 sm:px-6 lg:gap-3 lg:px-8">
        {/* Brand */}
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2.5 text-navy-900 hover:opacity-90 lg:shrink-0"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-0.5 shadow-sm ring-1 ring-beige-300">
            <Image
              src="/brand/trimitra-logo.png"
              alt={`${brandName} logo`}
              width={40}
              height={40}
              priority
              className="h-full w-full object-contain"
            />
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate font-serif text-lg font-bold tracking-tight text-navy-900 sm:text-xl sm:whitespace-nowrap">
              {brandName}
            </span>
            <span className="truncate text-[11px] font-medium uppercase tracking-wider text-gold-600 sm:whitespace-nowrap">
              Medical &amp; Ayurvedic Press
            </span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex lg:gap-1">
          {DESKTOP_NAV_LINKS.map((link) => {
            const isActive =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium transition xl:px-2.5 ${
                  isActive
                    ? "bg-beige-100 font-semibold text-navy-900 underline decoration-gold-500 decoration-2 underline-offset-4"
                    : "text-navy-800 hover:bg-beige-100/70 hover:text-navy-950"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Actions: Search + Cart + Account + Mobile Menu */}
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/books"
            aria-label="Search books"
            className="hidden min-h-11 min-w-11 items-center justify-center rounded-lg border border-beige-300 bg-beige-50 text-navy-900 transition hover:bg-beige-200 sm:inline-flex xl:hidden"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>
          <search className="hidden xl:block">
            <form onSubmit={handleSearch} className="relative">
              <label htmlFor="header-book-search" className="visually-hidden">
                Search books
              </label>
              <input
                id="header-book-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search books..."
                className="min-h-10 w-48 rounded-lg border border-beige-300 bg-beige-50 py-2 pl-3 pr-10 text-sm text-navy-900 placeholder:text-muted focus:border-navy-800 focus:bg-white 2xl:w-60"
              />
              <button
                type="submit"
                aria-label="Search books"
                className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-navy-700 hover:bg-beige-200"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </search>

          <button
            type="button"
            onClick={openDrawer}
            aria-label={`Shopping cart${showCount ? `, ${totalCount} items` : ""}`}
            className="relative inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-beige-300 bg-beige-50 px-3 text-sm font-semibold text-navy-900 transition hover:bg-beige-200"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Cart</span>
            {showCount && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-navy-900 px-1.5 py-0.5 text-[11px] font-bold text-white">
                {totalCount}
              </span>
            )}
          </button>

          <div className="hidden sm:flex">{userSlot}</div>

          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="mobile-primary-menu"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-beige-300 bg-white text-navy-900 lg:hidden"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-primary-menu"
          className="border-t border-beige-200 bg-white px-4 py-4 lg:hidden"
        >
          <search className="mb-4">
            <form onSubmit={handleSearch} className="flex gap-2">
              <label htmlFor="mobile-book-search" className="visually-hidden">
                Search books
              </label>
              <input
                id="mobile-book-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, author, subject..."
                className="min-h-11 flex-1 rounded-lg border border-beige-300 bg-beige-50 px-3 text-base text-navy-900"
              />
              <button
                type="submit"
                className="min-h-11 rounded-lg bg-navy-900 px-4 text-sm font-semibold text-white"
              >
                Search
              </button>
            </form>
          </search>

          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {MOBILE_NAV_LINKS.map((link) => {
              const isActive =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={isActive ? "page" : undefined}
                  className={`min-h-11 rounded-lg px-3 py-2.5 text-base font-medium ${
                    isActive
                      ? "bg-beige-100 font-semibold text-navy-900"
                      : "text-navy-800 hover:bg-beige-50"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <div className="mt-2 border-t border-beige-200 pt-3 flex flex-wrap gap-2">
              {userSlot}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

export function UserNavLinks({
  isLoggedIn,
  isAdmin,
}: {
  isLoggedIn: boolean;
  isAdmin: boolean;
}) {
  if (!isLoggedIn) {
    return (
      <Link
        href="/login"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-800"
      >
        <User className="h-4 w-4" aria-hidden="true" />
        <span>Login</span>
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link
        href="/account"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-beige-300 bg-white px-3.5 py-2 text-sm font-semibold text-navy-900 transition hover:bg-beige-100"
      >
        <User className="h-4 w-4" aria-hidden="true" />
        <span>My Account</span>
      </Link>
      {isAdmin && (
        <Link
          href="/admin"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-gold-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-gold-500"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Admin</span>
        </Link>
      )}
    </div>
  );
}
