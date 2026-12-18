const TIMELINE_DOT_CLASSNAME: Record<"done" | "active" | "upcoming", string> = {
  done: "bg-emerald-500",
  active: "bg-sky-500 ring-4 ring-sky-100",
  upcoming: "bg-slate-300",
};

function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/**
 * Day-by-day itinerary timeline, shared by the "My Active Trip" and
 * "Daily Itinerary" pages. Dot color matches the admin portal's
 * `BookingDetailModal` (done = emerald, active = sky with a ring,
 * upcoming = slate), so the same itinerary item looks the same whether an
 * admin or the traveler themselves is looking at it.
 */
export function ItineraryTimeline(props: {
  items: Array<{
    id: string;
    dayNumber: number;
    title: string;
    location: string;
    dateTime: Date;
    state: "done" | "active" | "upcoming";
  }>;
}): JSX.Element {
  const { items } = props;

  return (
    <ol className="space-y-5 border-l-2 border-slate-100 pl-5">
      {items.map((item) => (
        <li key={item.id} className="relative">
          <span
            className={`absolute -left-[25px] top-1 h-3 w-3 rounded-full ${TIMELINE_DOT_CLASSNAME[item.state]}`}
          />
          <p className="text-[11px] font-bold uppercase text-slate-400">
            Day {item.dayNumber} · {formatDateTime(item.dateTime)}
          </p>
          <p className="font-bold text-slate-900">{item.title}</p>
          <p className="text-sm text-slate-500">{item.location}</p>
        </li>
      ))}
    </ol>
  );
}
