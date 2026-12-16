import { Suspense } from "react";
import type { Metadata } from "next";
import { getSiteSettings } from "@/lib/data/storefront";
import { SettingsForm } from "@/components/admin/SettingsForm";

export const metadata: Metadata = {
  title: "Website Settings",
};

async function AdminSettingsContent() {
  const settings = await getSiteSettings();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy-900 sm:text-3xl">
          Website Settings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Configure brand name, author profile, GST rate, shipping fallback rules, and WhatsApp support.
        </p>
      </div>
      <SettingsForm initial={settings} />
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading settings...</p>}>
      <AdminSettingsContent />
    </Suspense>
  );
}
