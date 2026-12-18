"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { reassignBookingManager } from "@/app/(portal)/admin/actions";

/**
 * Senior-staff-only control on `/staff/my-trips` for reassigning a
 * booking's manager — `reassignBookingManager` itself now allows a
 * senior staff caller (Task 9), so this is the UI for that.
 */
export function ReassignControl(props: {
  bookingId: string;
  currentManagerId: string;
  staffOptions: Array<{ id: string; name: string }>;
}): JSX.Element {
  const { bookingId, currentManagerId, staffOptions } = props;
  const router = useRouter();
  const [selectedId, setSelectedId] = useState(currentManagerId);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleReassign() {
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await reassignBookingManager(bookingId, selectedId);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={selectedId}
        onChange={(event) => setSelectedId(event.target.value)}
        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:ring-2 focus:ring-sky-500 outline-none"
      >
        {staffOptions.map((staff) => (
          <option key={staff.id} value={staff.id}>
            {staff.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={handleReassign}
        disabled={isSubmitting || selectedId === currentManagerId}
        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
      >
        Reassign
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
