"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Boxes,
  CreditCard,
  Layers,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Package,
  PlusCircle,
  RotateCcw,
  Settings,
  Store,
  Tag,
  Truck,
  Users,
  X,
} from "lucide-react";

const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/books", label: "Manage Books", icon: BookOpen },
  { href: "/admin/books/new", label: "Add New Book", icon: PlusCircle },
  { href: "/admin/combos", label: "Combo Offers", icon: Layers },
  { href: "/admin/orders", label: "Manage Orders", icon: Package },
  { href: "/admin/returns", label: "Returns & Refunds", icon: RotateCcw },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/admin/shipping", label: "Shipping", icon: Truck },
  { href: "/admin/inventory", label: "Inventory", icon: Boxes },
  { href: "/admin/reports", label: "Sales Reports", icon: BarChart3 },
  { href: "/admin/coupons", label: "Coupons", icon: Tag },
  { href: "/admin/inquiries", label: "Inquiries", icon: MessageSquare },
  { href: "/admin/settings", label: "Website Settings", icon: Settings },
];

export function AdminShell({
  adminEmail,
  children,
}: {
  adminEmail: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navContent = (
    <nav aria-label="Admin navigation" className="space-y-1 p-3">
      {ADMIN_NAV.map((item) => {
        const Icon = item.icon;
        const active =
          item.href === "/admin"
            ? pathname === "/admin"
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setSidebarOpen(false)}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              active
                ? "bg-navy-900 font-semibold text-white"
                : "text-navy-900 hover:bg-beige-200/70"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-beige-50 text-navy-900 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-beige-300 bg-white lg:flex lg:flex-col">
        <div className="flex items-center gap-2.5 border-b border-beige-200 px-4 py-4">
          <Image
            src="/brand/trimitra-logo.png"
            alt="Trimitra Publication"
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-md object-contain"
          />
          <div className="min-w-0">
            <p className="font-serif text-lg font-bold text-navy-900 leading-tight">
              Trimitra Admin
            </p>
            <p className="truncate text-xs text-muted">{adminEmail}</p>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">{navContent}</div>
        <div className="border-t border-beige-200 p-3">
          <Link
            href="/"
            className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-beige-300 bg-beige-50 px-3 text-xs font-semibold text-navy-900 hover:bg-beige-200"
          >
            <Store className="h-4 w-4" aria-hidden="true" />
            <span>View Customer Storefront</span>
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-beige-300 bg-white px-4 py-3 lg:hidden">
          <div>
            <p className="font-serif text-base font-bold text-navy-900">
              Trimitra Admin
            </p>
            <p className="text-[11px] text-muted">{adminEmail}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="rounded-lg border border-beige-300 px-3 py-2 text-xs font-semibold text-navy-900"
            >
              Storefront
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-expanded={sidebarOpen}
              aria-label="Toggle admin menu"
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-beige-300"
            >
              {sidebarOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {sidebarOpen && (
          <div className="border-b border-beige-300 bg-white lg:hidden">
            {navContent}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
