const MONTH_PARAM_PATTERN = /^(\d{4})-(\d{2})$/;

/**
 * Parses a `?month=YYYY-MM` query param into the first of that month,
 * falling back to the real current month (not the earliest event in the
 * data) when the param is absent or malformed — a calendar that opens on
 * an arbitrary historical month because that's where the oldest seed
 * booking lands looks broken to a real user, who expects "today" by
 * default and navigates from there via Prev/Next.
 */
export function parseMonthParam(param: string | undefined, now: Date): Date {
  const match = param ? MONTH_PARAM_PATTERN.exec(param) : null;

  if (match) {
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    if (monthIndex >= 0 && monthIndex <= 11) {
      return new Date(year, monthIndex, 1);
    }
  }

  return new Date(now.getFullYear(), now.getMonth(), 1);
}

export function formatMonthParam(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function addMonths(date: Date, delta: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1);
}
