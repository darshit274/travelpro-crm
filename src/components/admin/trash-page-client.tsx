"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { restoreBooking, restoreUser } from "@/app/(portal)/admin/user-actions";

interface TrashRow {
  id: string;
  label: string;
}

/**
 * Client wrapper for the admin Trash page. Renders a simple list per
 * entity type with a Restore button each — no confirm dialog, unlike
 * `StaffPageClient`'s delete flow, since restoring isn't destructive.
 */
export function TrashPageClient(props: {
  bookings: TrashRow[];
  users: TrashRow[];
}): JSX.Element {
  const { bookings, users } = props;
  const router = useRouter();
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRestore(id: string, kind: "booking" | "user") {
    setError(null);
    setRestoringId(id);
    try {
      const result =
        kind === "booking" ? await restoreBooking(id) : await restoreUser(id);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setRestoringId(null);
    }
  }

  function renderRows(rows: TrashRow[], kind: "booking" | "user") {
    return rows.map((row) => (
      <li
        key={row.id}
        className="flex items-center justify-between px-4 py-3 text-sm"
      >
        <span className="text-slate-700">{row.label}</span>
        <button
          type="button"
          onClick={() => handleRestore(row.id, kind)}
          disabled={restoringId === row.id}
          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
        >
          Restore
        </button>
      </li>
    ));
  }

  const isEmpty = bookings.length === 0 && users.length === 0;

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-red-600">{error}</p>}

      {isEmpty ? (
        <div className="p-10 text-center text-xs text-slate-400">
          There&apos;s nothing in the trash.
        </div>
      ) : (
        <>
          {bookings.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <h2 className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-100">
                Deleted Trips
              </h2>
              <ul className="divide-y divide-slate-100">
                {renderRows(bookings, "booking")}
              </ul>
            </div>
          )}

          {users.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <h2 className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-100">
                Deleted Accounts
              </h2>
              <ul className="divide-y divide-slate-100">
                {renderRows(users, "user")}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
