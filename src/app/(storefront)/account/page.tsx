import { Suspense } from "react";
import type { Metadata } from "next";
import { requireCustomerSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { AccountManager } from "@/components/account/AccountManager";
import type { Address, Book, CustomerProfile } from "@/types/database";

export const metadata: Metadata = {
  title: "My Account",
};

async function AccountContent() {
  const session = await requireCustomerSession("/account");
  const supabase = await createServerSupabaseClient();

  const [profileRes, addressesRes, wishlistRes] = await Promise.all([
    supabase.from("users").select("*").eq("id", session.userId).maybeSingle(),
    supabase
      .from("addresses")
      .select("*")
      .eq("user_id", session.userId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("wishlists")
      .select("created_at, book:books(*, book_images(*), inventory(*))")
      .eq("user_id", session.userId)
      .order("created_at", { ascending: false }),
  ]);

  const wishlistRows = (wishlistRes.data ?? []).map((row) => ({
    created_at: row.created_at as string,
    book: (Array.isArray(row.book) ? row.book[0] : row.book) as Book | null,
  }));

  return (
    <AccountManager
      initialProfile={(profileRes.data as CustomerProfile) ?? null}
      initialAddresses={(addressesRes.data as Address[]) ?? []}
      initialWishlist={wishlistRows}
      userEmail={session.email}
      isAdmin={session.isAdmin}
    />
  );
}

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Suspense fallback={<p className="text-sm text-muted">Loading your account...</p>}>
        <AccountContent />
      </Suspense>
    </div>
  );
}
