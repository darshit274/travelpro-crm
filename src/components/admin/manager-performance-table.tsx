/**
 * Per-manager booking count and revenue total for the admin Reports page.
 * Matches `TopDestinations`' card styling. Pure props-in, markup-out —
 * exercised indirectly by the Reports page test.
 */
export function ManagerPerformanceTable(props: {
  rows: Array<{ managerName: string; bookingCount: number; revenueTotal: string }>;
}) {
  const { rows } = props;

  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
      <h3 className="text-sm font-bold text-slate-900">Manager Performance</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-slate-400">No bookings yet.</p>
      ) : (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-400">
              <th className="font-semibold pb-2">Manager</th>
              <th className="font-semibold pb-2">Bookings</th>
              <th className="font-semibold pb-2">Revenue</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.managerName} className="border-t border-slate-100">
                <td className="py-2 font-bold text-slate-700">{row.managerName}</td>
                <td className="py-2 text-slate-600">{row.bookingCount}</td>
                <td className="py-2 font-bold text-slate-900">{row.revenueTotal}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
