import { Suspense } from "react";
import type { Metadata } from "next";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/env";
import { ComboManager } from "@/components/admin/ComboManager";
import type { Book, Combo } from "@/types/database";

export const metadata: Metadata = {
  title: "Combo Offers",
};

async function AdminCombosContent() {
  if (!isSupabaseAdminConfigured()) {
    return <p className="text-sm text-muted">Configure Supabase service role key.</p>;
  }
  const admin = createAdminSupabaseClient();
  const [booksRes, combosRes] = await Promise.all([
    admin.from("books").select("*").eq("is_active", true).order("title"),
    admin.from("combos").select("*, combo_items(*)").order("created_at", { ascending: false }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Combo Offers
        </h1>
        <p className="mt-1 text-sm text-muted">
          Bundle multiple books together at special student-friendly prices.
        </p>
      </div>
      <ComboManager
        books={(booksRes.data ?? []) as Book[]}
        combos={(combosRes.data ?? []) as Combo[]}
      />
    </div>
  );
}

export default function AdminCombosPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading combos...</p>}>
      <AdminCombosContent />
    </Suspense>
  );
}
