export interface ManagerWorkloadEntry {
  id: string;
  name: string;
  region: string | null;
  capacity: number;
  assignedCount: number;
}

/**
 * Presentational "Manager Workload" widget for the admin overview page,
 * matching the prototype's `renderAdminOverview` workload-bar section: one
 * row per staff member with their name, region (or "Unassigned" if null), a
 * `count/capacity` label, and a progress bar. Pure props-in, markup-out —
 * no client-side state, so it does not need "use client".
 */
export function ManagerWorkload(props: {
  staff: ManagerWorkloadEntry[];
}): JSX.Element {
  const { staff } = props;

  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">Manager Workload</h2>
      </div>
      <div className="space-y-4">
        {staff.map((member) => {
          const percent =
            member.capacity > 0
              ? Math.min(
                  100,
                  Math.round((member.assignedCount / member.capacity) * 100)
                )
              : 0;

          return (
            <div key={member.id} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {member.name}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {member.region ?? "Unassigned"}
                  </p>
                </div>
                <span className="text-xs font-bold text-slate-700">
                  {member.assignedCount}/{member.capacity} trips
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-500 rounded-full"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
