import Link from "next/link";
import { prisma } from "@/lib/prisma";

const ENTITY_TYPE_FILTERS = ["booking", "user", "checkpoint"] as const;
type EntityTypeFilter = (typeof ENTITY_TYPE_FILTERS)[number];

function isEntityTypeFilter(value: unknown): value is EntityTypeFilter {
  return (
    typeof value === "string" &&
    (ENTITY_TYPE_FILTERS as readonly string[]).includes(value)
  );
}

function formatTimestamp(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/**
 * Admin "Activity Log" page (async Server Component). Filters audit log
 * entries by `entityType` via a `?entityType=` search param, rendered as
 * plain server-rendered filter chip links — matching `trips/page.tsx`'s
 * `TRIP_STATUS_FILTERS` chip pattern.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: { entityType?: string };
}): Promise<JSX.Element> {
  const activeEntityType = isEntityTypeFilter(searchParams.entityType)
    ? searchParams.entityType
    : null;

  const where = activeEntityType ? { entityType: activeEntityType } : undefined;

  const entries = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Activity Log</h1>
        <p className="mt-1 text-sm text-slate-500">
          The last 50 admin and staff actions across the platform.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/admin/activity"
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
            activeEntityType === null
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          All
        </Link>
        {ENTITY_TYPE_FILTERS.map((filter) => (
          <Link
            key={filter}
            href={`/admin/activity?entityType=${encodeURIComponent(filter)}`}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition capitalize ${
              activeEntityType === filter
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {filter}
          </Link>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                  {formatTimestamp(entry.createdAt)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                  {entry.actorName}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                  {entry.action}
                </td>
                <td className="px-4 py-3 text-slate-700">{entry.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {entries.length === 0 && (
          <p className="px-4 py-8 text-center text-sm text-slate-500">
            No activity recorded yet.
          </p>
        )}
      </div>
    </div>
  );
}
