import type { ReactNode } from "react";

/**
 * Simple CSS-bar monthly revenue chart for the admin Reports page. Matches
 * the prototype's inline bar-chart markup (gradient bars, bottom-aligned,
 * height proportional to the month's share of the tallest month) — no new
 * charting library dependency. Pure props-in, markup-out.
 */
function formatAmount(amount: number): string {
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

export function RevenueChart(props: {
  months: Array<{ label: string; amount: number }>;
  headerExtra?: ReactNode;
}) {
  const { months, headerExtra } = props;
  const maxAmount = Math.max(1, ...months.map((month) => month.amount));

  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Monthly Booking Revenue</h3>
          <p className="text-xs text-slate-500">Confirmed &amp; paid travel packages</p>
        </div>
        {headerExtra}
      </div>
      <div className="h-56 flex items-end justify-between gap-3 pt-4 px-2">
        {months.map((month) => (
          <div key={month.label} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
            <span className="text-[11px] font-bold text-slate-700">{formatAmount(month.amount)}</span>
            <div
              className="w-full max-w-[52px] bg-gradient-to-t from-sky-600 to-teal-400 rounded-t-2xl transition-all hover:opacity-85"
              style={{ height: `${Math.round((month.amount / maxAmount) * 100)}%` }}
            />
            <span className="text-xs font-semibold text-slate-500">{month.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
