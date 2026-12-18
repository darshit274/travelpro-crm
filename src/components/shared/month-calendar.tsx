const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Plain 7-column month grid shared by the admin and (Task 22) customer
 * calendar pages. `events` are grouped by their `date` (an ISO
 * "YYYY-MM-DD" string) once, up front, so each cell just reads its own
 * day's events out of that `Map` rather than re-filtering the whole list.
 */
export function MonthCalendar(props: {
  month: Date;
  events: Array<{ date: string; label: string }>;
}) {
  const { month, events } = props;

  const eventsByDate = new Map<string, string[]>();
  for (const event of events) {
    const labels = eventsByDate.get(event.date) ?? [];
    labels.push(event.label);
    eventsByDate.set(event.date, labels);
  }

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstWeekday = new Date(year, monthIndex, 1).getDay();

  const cells: Array<{ day: number; dateKey: string } | null> = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      return { day, dateKey: toDateKey(year, monthIndex, day) };
    }),
  ];

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="grid grid-cols-7 border-b border-slate-100">
        {WEEKDAY_LABELS.map((label) => (
          <div key={label} className="p-2 text-center text-[11px] font-bold text-slate-400">
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((cell, index) =>
          cell === null ? (
            <div key={`empty-${index}`} className="min-h-[88px] border-b border-r border-slate-100" />
          ) : (
            <div key={cell.dateKey} className="min-h-[88px] p-1.5 border-b border-r border-slate-100 space-y-1">
              <p className="text-[11px] font-bold text-slate-400">{cell.day}</p>
              {(eventsByDate.get(cell.dateKey) ?? []).map((label, labelIndex) => (
                <p
                  key={`${cell.dateKey}-${labelIndex}`}
                  className="text-[10px] font-semibold text-sky-700 bg-sky-50 rounded px-1 py-0.5 truncate"
                >
                  {label}
                </p>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
