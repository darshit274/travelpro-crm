"use client";

import { useState, type FormEvent } from "react";
import { branding } from "@/config/branding";

/**
 * Invite-a-new-trip-manager form for the admin Staff page. Posts directly
 * to the existing `/api/users/invite` route via browser `fetch` (same
 * origin, so the admin's session cookie is sent automatically) — this is
 * deliberately NOT a Server Action and does NOT call `createUserWithRole`
 * directly; the route owns authorization and the Supabase invite-email
 * flow. Shows the response body's `error` string on failure.
 */
export function InviteStaffForm(): JSX.Element {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/users/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, role: "staff" }),
      });

      // A non-JSON error response (e.g. a raw 500 HTML page) would throw
      // here and leave the button stuck — fall back to a generic message
      // instead of letting that propagate.
      const body: { error?: string } = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(body.error ?? "Something went wrong. Please try again.");
        return;
      }

      setSuccessMessage(`${name} has been invited.`);
      setName("");
      setEmail("");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4"
    >
      <h3 className="text-sm font-bold text-slate-900">Invite a Trip Manager</h3>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="invite-staff-name"
            className="block text-xs font-semibold text-slate-600 mb-1"
          >
            Name
          </label>
          <input
            id="invite-staff-name"
            name="name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Jamie Lee"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
            required
          />
        </div>
        <div>
          <label
            htmlFor="invite-staff-email"
            className="block text-xs font-semibold text-slate-600 mb-1"
          >
            Email
          </label>
          <input
            id="invite-staff-email"
            name="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="jamie@example.com"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
            required
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      ) : null}
      {successMessage ? (
        <p className="text-xs text-emerald-600">{successMessage}</p>
      ) : null}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-5 py-2.5 text-xs font-bold text-white rounded-xl shadow-md disabled:opacity-60"
          style={{ backgroundColor: branding.primaryColor }}
        >
          {isSubmitting ? "Inviting…" : "Invite"}
        </button>
      </div>
    </form>
  );
}
