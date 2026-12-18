"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markCheckpointComplete } from "@/app/(portal)/staff/actions";
import { Icon } from "@/components/shared/icon";

export type CheckpointRowData = {
  id: string;
  taskDescription: string;
  scheduledTime: string; // ISO
  isOverdue: boolean;
  customerName: string;
  destination: string;
};

function formatScheduledTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/**
 * Today's Checkpoints checklist: each row has a real "Mark complete"
 * button wired to `markCheckpointComplete`. On success the row is
 * optimistically dropped from the list (it's no longer "pending", so
 * there's nothing left for this page to show it with) and the page is
 * refreshed so the count stays correct if the server is re-queried.
 */
export function CheckpointList(props: {
  checkpoints: CheckpointRowData[];
}): JSX.Element {
  const router = useRouter();
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  const visible = props.checkpoints.filter((c) => !completedIds.has(c.id));

  function handleComplete(id: string) {
    setErrors((prev) => ({ ...prev, [id]: "" }));
    startTransition(async () => {
      const result = await markCheckpointComplete(id);
      if ("error" in result) {
        setErrors((prev) => ({ ...prev, [id]: result.error }));
        return;
      }
      setCompletedIds((prev) => new Set(prev).add(id));
      router.refresh();
    });
  }

  if (visible.length === 0) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <Icon name="check-circle-2" className="mx-auto h-8 w-8 text-emerald-400" />
        <h2 className="mt-3 text-lg font-bold text-slate-900">
          All caught up
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          No pending checkpoints assigned to you right now.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {visible.map((checkpoint) => (
        <div
          key={checkpoint.id}
          className={`flex items-center justify-between gap-4 rounded-2xl border bg-white p-4 shadow-sm ${
            checkpoint.isOverdue ? "border-rose-200" : "border-slate-200"
          }`}
        >
          <div className="flex items-center gap-3">
            <Icon
              name="calendar-clock"
              className={`h-5 w-5 ${checkpoint.isOverdue ? "text-rose-500" : "text-amber-500"}`}
            />
            <div>
              <p className="font-bold text-slate-900">
                {checkpoint.taskDescription}
              </p>
              <p className="text-xs text-slate-500">
                {checkpoint.customerName} · {checkpoint.destination} ·{" "}
                {checkpoint.isOverdue ? "Overdue" : formatScheduledTime(checkpoint.scheduledTime)}
              </p>
              {errors[checkpoint.id] ? (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {errors[checkpoint.id]}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleComplete(checkpoint.id)}
            disabled={isPending}
            className="shrink-0 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
          >
            Mark complete
          </button>
        </div>
      ))}
    </div>
  );
}
