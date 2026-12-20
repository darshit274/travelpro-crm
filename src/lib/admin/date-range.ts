export type CreatedAtFilter =
  | { createdAt: { gte: Date; lt: Date } }
  | Record<string, never>;

/**
 * Builds a Prisma `createdAt` range filter from `from`/`to` date-only
 * strings (as `<input type="date">` sends them). Uses `lt` on the day
 * *after* `to` rather than `lte` on `to` itself — `new Date("2026-01-31")`
 * is midnight UTC at the *start* of the 31st, so an `lte` bound would
 * silently exclude that whole day's bookings. Invalid or missing dates
 * fall back to no filter at all, rather than letting `new Date(...)`
 * produce an Invalid Date that corrupts the query or throws.
 */
export function buildCreatedAtFilter(
  from: string | undefined | null,
  to: string | undefined | null
): CreatedAtFilter {
  if (!from || !to) {
    return {};
  }

  const gte = new Date(from);
  const toDate = new Date(to);

  if (Number.isNaN(gte.getTime()) || Number.isNaN(toDate.getTime())) {
    return {};
  }

  const lt = new Date(toDate.getTime() + 24 * 60 * 60 * 1000);

  return { createdAt: { gte, lt } };
}
