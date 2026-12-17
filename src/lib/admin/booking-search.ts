/**
 * Shared helpers for the topbar search (`?q=`) on the Overview, Trips, and
 * Customers admin pages, which previously each defined their own identical
 * copy of the `OR` filter shape (matching `booking-status.ts`'s precedent
 * for de-duplicating per-page copies of shared query logic).
 */

/**
 * Normalizes a Next.js `searchParams.q` value into a trimmed, non-empty
 * search term, or `undefined` otherwise.
 *
 * Next.js types every search param as `string | string[] | undefined` —
 * a repeated query param (e.g. `?q=a&q=b`) arrives as an array, and a bare
 * `.trim()` call on that would throw at request time. Treating anything
 * that isn't a plain string as "no search term" (falling through to the
 * unfiltered list) avoids that crash.
 */
export function parseSearchQuery(value: string | string[] | undefined): string | undefined {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Prisma `OR` filter matching a booking's customer name, destination, or
 * booking code against `q` (case-insensitive).
 */
export function bookingSearchFilter(q: string) {
  return {
    OR: [
      { customer: { name: { contains: q, mode: "insensitive" as const } } },
      { destination: { contains: q, mode: "insensitive" as const } },
      { bookingCode: { contains: q, mode: "insensitive" as const } },
    ],
  };
}

/**
 * Prisma `OR` filter matching a customer account's name or email against
 * `q` (case-insensitive), for the Customers page's topbar search now that
 * it queries `prisma.user` directly instead of `prisma.booking`.
 */
export function customerSearchFilter(q: string) {
  return {
    OR: [
      { name: { contains: q, mode: "insensitive" as const } },
      { email: { contains: q, mode: "insensitive" as const } },
    ],
  };
}
