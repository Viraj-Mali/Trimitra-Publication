import { Suspense } from "react";
import { requireAdminSession } from "@/lib/auth/session";
import { AdminShell } from "@/components/layout/AdminShell";

async function AdminGuard({ children }: { children: React.ReactNode }) {
  const session = await requireAdminSession();
  return <AdminShell adminEmail={session.email}>{children}</AdminShell>;
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-beige-50 text-sm text-muted">
          Verifying administrator session...
        </div>
      }
    >
      <AdminGuard>{children}</AdminGuard>
    </Suspense>
  );
}
