"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { requestPasswordReset } from "./actions";
import { Icon } from "@/components/shared/icon";

/**
 * Single email-input form matching `login/page.tsx`'s card styling.
 * Always shows the same success message regardless of whether the email
 * matched an account, per `requestPasswordReset`'s own non-enumeration
 * posture.
 */
export default function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    startTransition(async () => {
      await requestPasswordReset(email);
      setSubmitted(true);
    });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-900/5">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <div className="rounded-2xl bg-gradient-to-br from-sky-600 to-teal-500 p-3 text-white shadow-md shadow-sky-600/20">
            <Icon name="compass" className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Reset your password
            </h1>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              We&apos;ll email you a link to reset it
            </p>
          </div>
        </div>

        {submitted ? (
          <p className="text-center text-sm font-semibold text-slate-600">
            If that email matches an account, a reset link is on its way.
          </p>
        ) : (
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

            <button
              type="submit"
              disabled={isPending}
              className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-3 py-3 text-sm font-bold text-white shadow-lg shadow-sky-600/25 transition hover:bg-sky-700 disabled:opacity-60"
            >
              {isPending ? "Sending…" : "Send reset link"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs font-semibold text-slate-500">
          Remembered it?{" "}
          <Link href="/login" className="font-bold text-sky-600 hover:text-sky-700">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
