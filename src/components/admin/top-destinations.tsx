/**
 * Ranked list of top-performing destinations by revenue for the admin
 * Reports page. Matches the prototype's "Top Performing Destinations" panel
 * (name + revenue total, with a proportional share bar underneath). Pure
 * props-in, markup-out — exercised indirectly by the Reports page test.
 */
function formatValue(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

export function TopDestinations(props: {
  destinations: Array<{ name: string; totalValue: number; bookingCount: number }>;
}) {
  const { destinations } = props;
  const maxValue = Math.max(1, ...destinations.map((destination) => destination.totalValue));

  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
      <h3 className="text-sm font-bold text-slate-900">Top Performing Destinations</h3>
      {destinations.length === 0 ? (
        <p className="text-xs text-slate-400">No bookings yet.</p>
      ) : (
        destinations.map((destination) => (
          <div key={destination.name} className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold">
              <span className="text-slate-700">{destination.name}</span>
              <span className="text-slate-900">{formatValue(destination.totalValue)}</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-500 rounded-full"
                style={{ width: `${Math.round((destination.totalValue / maxValue) * 100)}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400">
              {destination.bookingCount} booking{destination.bookingCount === 1 ? "" : "s"}
            </p>
          </div>
        ))
      )}
    </div>
  );
}
