import { Suspense } from "react";
import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = {
  title: "Create Account",
};

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <div className="rounded-2xl border border-beige-300 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="font-serif text-2xl font-bold text-navy-900">
          Create Customer Account
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Register to order BAMS books, download invoices, and track shipments.
        </p>
        <div className="mt-6">
          <Suspense fallback={<p className="text-sm text-muted">Loading form...</p>}>
            <RegisterForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
