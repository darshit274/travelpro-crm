"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import {
  startRegistration,
  verifyRegistrationOtp,
  resendRegistrationOtp,
} from "./actions";
import { branding } from "@/config/branding";
import { Icon } from "@/components/shared/icon";

/**
 * Customer self-registration. Two steps in one page, matching
 * `landing_page.html`'s register tab but with a real backend: step 1
 * collects name/phone/email/password and triggers a 6-digit email OTP
 * (`startRegistration`); step 2 collects that code and actually creates
 * the account (`verifyRegistrationOtp`). Staff/admin accounts stay
 * invite-only — this page is customer-only, so there's no account-type
 * selector here (unlike the mockup's "Travel Agency / Traveler" dropdown).
 */
export default function RegisterPage() {
  const [step, setStep] = useState<"details" | "verify">("details");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleDetailsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const submittedEmail = String(formData.get("email") ?? "").trim();

    setError(null);
    startTransition(async () => {
      const result = await startRegistration(formData);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setEmail(submittedEmail);
      setStep("verify");
    });
  }

  function handleVerifySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.set("email", email);

    setError(null);
    startTransition(async () => {
      const result = await verifyRegistrationOtp(formData);
      if (result?.error) {
        setError(result.error);
      }
    });
  }

  function handleResend() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("email", email);
      const result = await resendRegistrationOtp(formData);
      if ("error" in result) {
        setError(result.error);
      } else {
        setNotice("A new code is on its way.");
      }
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
              {step === "details" ? "Create your account" : "Verify your email"}
            </h1>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              {step === "details"
                ? `Travelers only — sign up for your ${branding.appName} customer portal`
                : `Enter the 6-digit code we sent to ${email}`}
            </p>
          </div>
        </div>

        {step === "details" ? (
          <form onSubmit={handleDetailsSubmit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="name" className="text-xs font-bold text-slate-700">
                Full name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                required
                className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="phone" className="text-xs font-bold text-slate-700">
                Phone number
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </div>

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
              <label htmlFor="password" className="text-xs font-bold text-slate-700">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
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
              <Icon name="sparkles" className="h-4 w-4" />
              {isPending ? "Sending code…" : "Create account"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifySubmit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="token" className="text-xs font-bold text-slate-700">
                6-digit code
              </label>
              <input
                id="token"
                name="token"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-center text-lg font-bold tracking-[0.4em] outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
            </div>

            {error ? (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            ) : null}
            {notice ? <p className="text-sm text-emerald-600">{notice}</p> : null}

            <button
              type="submit"
              disabled={isPending}
              className="mt-1 flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-3 py-3 text-sm font-bold text-white shadow-lg shadow-sky-600/25 transition hover:bg-sky-700 disabled:opacity-60"
            >
              <Icon name="check-circle-2" className="h-4 w-4" />
              {isPending ? "Verifying…" : "Verify & create account"}
            </button>

            <button
              type="button"
              onClick={handleResend}
              disabled={isPending}
              className="text-xs font-bold text-sky-600 hover:text-sky-700 disabled:opacity-60"
            >
              Resend code
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs font-semibold text-slate-500">
          Already have an account?{" "}
          <Link href="/login" className="font-bold text-sky-600 hover:text-sky-700">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
