"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { signIn } from "./actions";
import { branding } from "@/config/branding";
import { Icon } from "@/components/shared/icon";

/**
 * Plain email+password sign-in. Deliberately has no role selector, no
 * "quick role switch" dropdown, and no pre-filled credentials — the real
 * product has no demo-only shortcut anywhere. The portal a user lands on
 * is resolved server-side, from `app_metadata.role`, never chosen here.
 *
 * Styled to match the landing page's auth card (same rounded-3xl card,
 * gradient brand mark, Plus Jakarta Sans), but this form is real — it
 * posts to the same `signIn` server action as before, nothing here is
 * decorative except the brand mark.
 */
export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      const result = await signIn(formData);
      if (result?.error) {
        setError(result.error);
      }
    });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-900/5">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          {branding.logoUrl ? (
            // Plain <img>, not next/image: the logo URL is a per-deployment
            // env var, so its domain isn't known ahead of time to configure
            // in next.config's remote image patterns.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={branding.logoUrl}
              alt={branding.appName}
              width={48}
              height={48}
            />
          ) : (
            <div className="rounded-2xl bg-gradient-to-br from-sky-600 to-teal-500 p-3 text-white shadow-md shadow-sky-600/20">
              <Icon name="compass" className="h-6 w-6" />
            </div>
          )}
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Welcome back
            </h1>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              Sign in to your {branding.appName} portal
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-xs font-bold text-slate-700">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="text-xs font-bold text-slate-700">
                Password
              </label>
              <Link href="/forgot-password" className="text-xs font-bold text-sky-600 hover:text-sky-700">
                Forgot password?
              </Link>
            </div>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
            />
          </div>

          {error ? (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isPending}
            className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-3 py-3 text-sm font-bold text-white shadow-lg shadow-sky-600/25 transition hover:bg-sky-700 disabled:opacity-60"
          >
            <Icon name="log-in" className="h-4 w-4" />
            {isPending ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs font-semibold text-slate-500">
          New customer?{" "}
          <Link href="/register" className="font-bold text-sky-600 hover:text-sky-700">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
