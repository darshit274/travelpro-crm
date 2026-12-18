"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  getUserEditValues,
  updateUser,
  type UserEditValues,
} from "@/app/(portal)/admin/user-actions";
import { Icon } from "@/components/shared/icon";
import { branding } from "@/config/branding";

/**
 * Overlay modal for editing an existing staff member's account details,
 * matching `EditBookingModal`'s fetch-then-render pattern. Fetches the
 * staff member's current values via `getUserEditValues` whenever `staffId`
 * changes (same cancelled-flag pattern as `EditBookingModal`) and renders
 * the form only once loaded. On submit, calls `updateUser`: on `{ error }`
 * it's shown inline; on `{ success }` it notifies the caller via
 * `onUpdated` and closes.
 */
export function EditStaffModal(props: {
  staffId: string | null;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { staffId, onClose, onUpdated } = props;
  const [values, setValues] = useState<UserEditValues | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!staffId) {
      setValues(null);
      setError(null);
      return;
    }

    setError(null);
    getUserEditValues(staffId).then((result) => {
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
  }, [staffId]);

  if (!staffId) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!staffId) return;
    const formData = new FormData(event.currentTarget);

    setError(null);
    setIsSubmitting(true);
    try {
      const result = await updateUser(staffId, {
        name: String(formData.get("name") ?? ""),
        email: String(formData.get("email") ?? ""),
        phone: String(formData.get("phone") ?? "") || null,
        region: String(formData.get("region") ?? "") || null,
        status: String(formData.get("status") ?? "") || null,
        capacity: formData.get("capacity")
          ? Number(formData.get("capacity"))
          : null,
        staffRank:
          String(formData.get("staffRank") ?? "junior") === "senior"
            ? "senior"
            : "junior",
      });

      if ("error" in result) {
        setError(result.error);
        return;
      }

      onUpdated();
      onClose();
    } catch {
      // `updateUser` itself returns `{error}` on failure, but guard against
      // an unexpected rejection too, so the button never gets stuck on
      // "Saving…" with no feedback.
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Edit Staff</h3>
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
                <label
                  htmlFor="edit-staff-name"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  Name
                </label>
                <input
                  id="edit-staff-name"
                  name="name"
                  type="text"
                  defaultValue={values.name}
                  placeholder="e.g. Elena Rostova"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="edit-staff-email"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  Email
                </label>
                <input
                  id="edit-staff-email"
                  name="email"
                  type="email"
                  defaultValue={values.email}
                  placeholder="e.g. elena@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="edit-staff-phone"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  Phone
                </label>
                <input
                  id="edit-staff-phone"
                  name="phone"
                  type="text"
                  defaultValue={values.phone ?? ""}
                  placeholder="e.g. 555-1234"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-staff-region"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  Region
                </label>
                <input
                  id="edit-staff-region"
                  name="region"
                  type="text"
                  defaultValue={values.region ?? ""}
                  placeholder="e.g. Europe"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="edit-staff-status"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  Status
                </label>
                <input
                  id="edit-staff-status"
                  name="status"
                  type="text"
                  defaultValue={values.status ?? ""}
                  placeholder="e.g. Online"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-staff-capacity"
                  className="block text-xs font-semibold text-slate-600 mb-1"
                >
                  Capacity
                </label>
                <input
                  id="edit-staff-capacity"
                  name="capacity"
                  type="number"
                  defaultValue={values.capacity ?? ""}
                  placeholder="e.g. 5"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="edit-staff-rank"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Rank
              </label>
              <select
                id="edit-staff-rank"
                name="staffRank"
                defaultValue={values.staffRank ?? "junior"}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
              >
                <option value="junior">Junior</option>
                <option value="senior">Senior</option>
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
