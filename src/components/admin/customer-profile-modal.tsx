"use client";

import { useEffect, useState } from "react";
import {
  getCustomerProfile,
  type CustomerProfile,
} from "@/app/(portal)/admin/user-actions";
import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import { tripStatusBadgeClassName } from "@/lib/trip-status";

/**
 * Overlay modal showing a single customer's profile: account fields
 * (name/avatar, email, phone) in one panel and their bookings in another,
 * matching the fetch-then-render pattern of `EditStaffModal`/
 * `BookingDetailModal`. Fetches via `getCustomerProfile` whenever
 * `customerId` changes (same cancelled-flag pattern). Clicking a booking
 * calls `onSelectBooking` with that booking's id so the caller can open the
 * shared `BookingDetailModal`.
 */
export function CustomerProfileModal(props: {
  customerId: string | null;
  onClose: () => void;
  onSelectBooking: (bookingId: string) => void;
}) {
  const { customerId, onClose, onSelectBooking } = props;
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!customerId) {
      setProfile(null);
      setError(null);
      return;
    }

    setError(null);
    getCustomerProfile(customerId).then((result) => {
      if (cancelled) return;
      if ("error" in result) {
        setError(result.error);
        setProfile(null);
      } else {
        setProfile(result);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [customerId]);

  if (!customerId) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            {profile ? (
              <Avatar
                name={profile.name}
                avatarUrl={profile.avatarUrl}
                sizeClassName="w-12 h-12"
                roundedClassName="rounded-2xl"
              />
            ) : null}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900">
                  {profile?.name ?? "Loading…"}
                </h3>
                {profile?.accountStatus === "invited" ? (
                  <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-700">
                    Pending account setup
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
          >
            <Icon name="x" className="w-5 h-5" />
          </button>
        </div>

        {error ? (
          <p role="alert" className="px-6 py-4 text-xs text-red-600">
            {error}
          </p>
        ) : null}

        {profile ? (
          <div className="p-6 overflow-y-auto grid md:grid-cols-5 gap-6">
            <div className="md:col-span-2 space-y-4">
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Account Details
                </h4>
                <div className="text-xs space-y-2 text-slate-700">
                  <p className="flex items-center gap-2">
                    <Icon name="mail" className="w-3.5 h-3.5 text-slate-400" />
                    <span>{profile.email}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Icon name="phone" className="w-3.5 h-3.5 text-slate-400" />
                    <span>{profile.phone ?? "No phone on file"}</span>
                  </p>
                </div>
              </div>
            </div>

            <div className="md:col-span-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-4">
                Bookings
              </h4>
              {profile.bookings.length ? (
                <div className="space-y-3">
                  {profile.bookings.map((booking) => (
                    <button
                      key={booking.id}
                      type="button"
                      onClick={() => onSelectBooking(booking.id)}
                      className="w-full text-left p-4 rounded-2xl border border-slate-200 hover:border-sky-300 transition flex items-center justify-between"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {booking.destination}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Booking #{booking.bookingCode} &bull; {booking.dates}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${tripStatusBadgeClassName(booking.tripStatus)}`}
                      >
                        {booking.tripStatus}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  No bookings yet.
                </p>
              )}
            </div>
          </div>
        ) : null}

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 rounded-xl transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
