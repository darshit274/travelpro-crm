/**
 * Formats a Prisma `Decimal`/string/number amount as a USD currency
 * string, e.g. "$7,987.00". Shared by the admin and customer portals so
 * a booking's total price reads identically everywhere it's shown.
 */
export function formatCurrency(value: unknown): string {
  const amount = Number(value);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}
