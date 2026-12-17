import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = {
  title: "Customer Login",
};

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <div className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="font-serif text-3xl font-bold text-navy-900">
          Customer Sign In
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Access your orders, saved addresses, wishlist, and checkout.
        </p>
        <div className="mt-6">
          <Suspense fallback={<p className="text-sm text-muted">Loading form...</p>}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
