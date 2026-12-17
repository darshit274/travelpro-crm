"use client";

import { useState, type FormEvent } from "react";
import { createBooking } from "@/app/(portal)/admin/actions";
import { Icon } from "@/components/shared/icon";
import { branding } from "@/config/branding";

/**
 * Overlay modal for creating a new customer booking, matching the
 * prototype's `#new-booking-modal` fields/layout. On submit, calls
 * `createBooking` with the form values: on `{ error }` it's shown inline;
 * on `{ bookingId }` it notifies the caller via `onCreated` and closes.
 */
export function NewBookingModal(props: {
  open: boolean;
  onClose: () => void;
  managers: Array<{ id: string; name: string }>;
  onCreated: (bookingId: string) => void;
}) {
  const { open, onClose, managers, onCreated } = props;
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!open) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    setError(null);
    setIsSubmitting(true);
    try {
      const result = await createBooking({
        customerEmail: String(formData.get("customerEmail") ?? ""),
        customerName: String(formData.get("customerName") ?? ""),
        destination: String(formData.get("destination") ?? ""),
        packageName: String(formData.get("packageName") ?? ""),
        startDate: String(formData.get("startDate") ?? ""),
        endDate: String(formData.get("endDate") ?? ""),
        guests: String(formData.get("guests") ?? ""),
        totalPrice: Number(formData.get("totalPrice") ?? 0),
        managerId: String(formData.get("managerId") ?? ""),
      });

      if ("error" in result) {
        setError(result.error);
        return;
      }

      onCreated(result.bookingId);
      onClose();
    } catch {
      // `createBooking` itself returns `{error}` on failure, but guard
      // against an unexpected rejection too, so the button never gets
      // stuck on "Creating…" with no feedback.
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            Create New Customer Booking
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
          >
            <Icon name="x" className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Customer Name
              </label>
              <input
                name="customerName"
                type="text"
                placeholder="e.g. Liam Carter"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email
              </label>
              <input
                name="customerEmail"
                type="email"
                placeholder="liam@mail.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Destination
              </label>
              <input
                name="destination"
                type="text"
                placeholder="e.g. Santorini, Greece"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Package Name
              </label>
              <input
                name="packageName"
                type="text"
                placeholder="e.g. Cycladic Island Escape"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Start Date
              </label>
              <input
                name="startDate"
                type="date"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                End Date
              </label>
              <input
                name="endDate"
                type="date"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Guests
              </label>
              <input
                name="guests"
                type="text"
                placeholder="e.g. 2 Adults"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Total Price ($)
              </label>
              <input
                name="totalPrice"
                type="number"
                placeholder="5400"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Assign Trip Manager
            </label>
            <select
              name="managerId"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs bg-white focus:ring-2 focus:ring-sky-500 outline-none"
              required
              defaultValue=""
            >
              <option value="" disabled>
                Select a manager
              </option>
              {managers.map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {manager.name}
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <p role="alert" className="text-xs text-red-600">
              {error}
            </p>
          ) : null}

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 text-xs font-bold text-white rounded-xl shadow-md disabled:opacity-60"
              style={{ backgroundColor: branding.primaryColor }}
            >
              {isSubmitting ? "Creating…" : "Confirm & Create Trip"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
