"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { publicEnv } from "@/lib/env";

function getSafeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/account";
  return raw;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = getSafeRedirect(searchParams.get("redirect"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) {
        setError(authErr.message);
        return;
      }
      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Authentication service is not configured yet."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="login-email"
          className="mb-1.5 block text-sm font-semibold text-navy-900"
        >
          Email Address <span aria-hidden="true">*</span>
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          required
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-h-12 w-full rounded-lg border border-beige-300 bg-white px-3.5 text-base text-navy-900 focus:border-navy-800"
          placeholder="student@example.com"
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor="login-password"
            className="text-sm font-semibold text-navy-900"
          >
            Password <span aria-hidden="true">*</span>
          </label>
          <Link
            href="/forgot-password"
            className="inline-flex min-h-10 items-center text-xs font-semibold text-navy-700 hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <input
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-12 w-full rounded-lg border border-beige-300 bg-white px-3.5 pr-12 text-base text-navy-900 focus:border-navy-800"
          />
          <button
            type="button"
            aria-pressed={showPassword}
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-navy-700 hover:bg-beige-100"
          >
            {showPassword ? (
              <EyeOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Eye className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-5 py-3 text-base font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        <span>{loading ? "Signing in..." : "Sign In"}</span>
      </button>

      <p className="text-center text-sm text-muted">
        New to Trimitra Publication?{" "}
        <Link
          href={`/register${redirectTo !== "/account" ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`}
          className="font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = getSafeRedirect(searchParams.get("redirect"));

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            phone: phone.trim() || null,
          },
          emailRedirectTo: `${publicEnv.appUrl}/api/auth/callback?next=${encodeURIComponent(redirectTo)}`,
        },
      });

      if (signUpErr) {
        setError(signUpErr.message);
        return;
      }

      if (data.session) {
        router.push(redirectTo);
        router.refresh();
      } else {
        setSuccessMsg(
          "Account created! Please check your email inbox to confirm your email address, then sign in."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Registration service is not configured yet."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
        >
          {error}
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          {successMsg}
        </div>
      )}

      <div>
        <label
          htmlFor="reg-name"
          className="mb-1.5 block text-sm font-semibold text-navy-900"
        >
          Full Name <span aria-hidden="true">*</span>
        </label>
        <input
          id="reg-name"
          name="fullName"
          type="text"
          required
          minLength={2}
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="min-h-12 w-full rounded-lg border border-beige-300 bg-white px-3.5 text-base text-navy-900"
          placeholder="e.g. Aarav Kulkarni"
        />
      </div>

      <div>
        <label
          htmlFor="reg-email"
          className="mb-1.5 block text-sm font-semibold text-navy-900"
        >
          Email Address <span aria-hidden="true">*</span>
        </label>
        <input
          id="reg-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-h-12 w-full rounded-lg border border-beige-300 bg-white px-3.5 text-base text-navy-900"
          placeholder="student@example.com"
        />
      </div>

      <div>
        <label
          htmlFor="reg-phone"
          className="mb-1.5 block text-sm font-semibold text-navy-900"
        >
          Mobile Number (10 digits)
        </label>
        <input
          id="reg-phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          pattern="[6-9][0-9]{9}"
          autoComplete="tel-national"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="min-h-12 w-full rounded-lg border border-beige-300 bg-white px-3.5 text-base text-navy-900"
          placeholder="9876543210"
        />
      </div>

      <div>
        <label
          htmlFor="reg-password"
          className="mb-1.5 block text-sm font-semibold text-navy-900"
        >
          Password <span aria-hidden="true">*</span>
        </label>
        <div className="relative">
          <input
            id="reg-password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            autoComplete="new-password"
            aria-describedby="reg-pw-help"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-12 w-full rounded-lg border border-beige-300 bg-white px-3.5 pr-12 text-base text-navy-900"
          />
          <button
            type="button"
            aria-pressed={showPassword}
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-navy-700 hover:bg-beige-100"
          >
            {showPassword ? (
              <EyeOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Eye className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
        <p id="reg-pw-help" className="mt-1 text-xs text-muted">
          Minimum 8 characters.
        </p>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-5 py-3 text-base font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        <span>{loading ? "Creating account..." : "Create Account"}</span>
      </button>

      <p className="text-center text-sm text-muted">
        Already registered?{" "}
        <Link
          href={`/login${redirectTo !== "/account" ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`}
          className="font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<{ type: "ok" | "err"; msg: string } | null>(
    null
  );
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${publicEnv.appUrl}/api/auth/callback?next=/account`,
        }
      );
      if (error) {
        setStatus({ type: "err", msg: error.message });
        return;
      }
      setStatus({
        type: "ok",
        msg: "If an account exists for that email, a password reset link has been sent.",
      });
    } catch (err) {
      setStatus({
        type: "err",
        msg:
          err instanceof Error
            ? err.message
            : "Password reset service is unavailable.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {status && (
        <div
          role={status.type === "err" ? "alert" : "status"}
          className={`rounded-lg border px-4 py-3 text-sm font-medium ${
            status.type === "err"
              ? "border-rose-300 bg-rose-50 text-rose-900"
              : "border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          {status.msg}
        </div>
      )}

      <div>
        <label
          htmlFor="reset-email"
          className="mb-1.5 block text-sm font-semibold text-navy-900"
        >
          Registered Email Address <span aria-hidden="true">*</span>
        </label>
        <input
          id="reset-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-h-12 w-full rounded-lg border border-beige-300 bg-white px-3.5 text-base text-navy-900"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-navy-900 px-5 py-3 text-base font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60"
      >
        {loading ? "Sending..." : "Send Reset Link"}
      </button>

      <p className="text-center text-sm text-muted">
        <Link href="/login" className="font-semibold text-navy-900 hover:underline">
          Back to Sign In
        </Link>
      </p>
    </form>
  );
}
