"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  getBookingEditValues,
  updateBooking,
  type BookingEditValues,
} from "@/app/(portal)/admin/actions";
import { Icon } from "@/components/shared/icon";
import { branding } from "@/config/branding";

/**
 * Overlay modal for editing an existing booking's trip details, matching
 * `NewBookingModal`'s field set/layout. Fetches the booking's current
 * values via `getBookingEditValues` whenever `bookingId` changes (same
 * cancelled-flag pattern as `BookingDetailModal`) and renders the form only
 * once loaded, so there's nothing to prefill before the fetch resolves. On
 * submit, calls `updateBooking`: on `{ error }` it's shown inline; on
 * `{ success }` it notifies the caller via `onUpdated` and closes.
 */
export function EditBookingModal(props: {
  bookingId: string | null;
  onClose: () => void;
  managers: Array<{ id: string; name: string }>;
  onUpdated: () => void;
}) {
  const { bookingId, onClose, managers, onUpdated } = props;
  const [values, setValues] = useState<BookingEditValues | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!bookingId) {
      setValues(null);
      setError(null);
      return;
    }

    setError(null);
    getBookingEditValues(bookingId).then((result) => {
      if (cancelled) return;
      if ("error" in result) {
        setError(result.error);
        setValues(null);
      } else {
        setValues(result);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  if (!bookingId) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bookingId) return;
    const formData = new FormData(event.currentTarget);

    setError(null);
    setIsSubmitting(true);
    try {
      const result = await updateBooking(bookingId, {
        destination: String(formData.get("destination") ?? ""),
        packageName: String(formData.get("packageName") ?? ""),
        startDate: String(formData.get("startDate") ?? ""),
        endDate: String(formData.get("endDate") ?? ""),
        guests: String(formData.get("guests") ?? ""),
        totalPrice: Number(formData.get("totalPrice") ?? 0),
        paymentStatus: String(formData.get("paymentStatus") ?? ""),
        tripStatus: String(formData.get("tripStatus") ?? ""),
        managerId: String(formData.get("managerId") ?? ""),
      });

      if ("error" in result) {
        setError(result.error);
        return;
      }

      onUpdated();
      onClose();
    } catch {
      // `updateBooking` itself returns `{error}` on failure, but guard
      // against an unexpected rejection too, so the button never gets
      // stuck on "Saving…" with no feedback.
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Edit Booking</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
          >
            <Icon name="x" className="w-5 h-5" />
          </button>
        </div>

        {error ? (
          <p role="alert" className="px-6 pt-4 text-xs text-red-600">
            {error}
          </p>
        ) : null}

        {values ? (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Destination
                </label>
                <input
                  name="destination"
                  type="text"
                  defaultValue={values.destination}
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
                  defaultValue={values.packageName}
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
                  defaultValue={values.startDate.slice(0, 10)}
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
                  defaultValue={values.endDate.slice(0, 10)}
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
                  defaultValue={values.guests}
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
                  defaultValue={values.totalPrice}
                  placeholder="5400"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Trip Status
                </label>
                <select
                  name="tripStatus"
                  defaultValue={values.tripStatus}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs bg-white focus:ring-2 focus:ring-sky-500 outline-none"
                  required
                >
                  <option value="Upcoming">Upcoming</option>
                  <option value="Boarding Soon">Boarding Soon</option>
                  <option value="In Progress">In Progress</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Payment Status
                </label>
                <input
                  name="paymentStatus"
                  type="text"
                  defaultValue={values.paymentStatus}
                  placeholder="e.g. Paid in Full"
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
                defaultValue={values.managerId}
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
                {isSubmitting ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}
