-- Restrict the UPDATE grant on `bookings` to a specific column list.
--
-- The previous migration (20261215225501_rls_policies) ran:
--   grant insert, update on table bookings to authenticated;
-- with no column restriction on the UPDATE grant. The `bookings_update`
-- RLS policy's USING/WITH CHECK clauses only examine "managerId" — RLS
-- cannot compare OLD vs NEW values for any *other* column, so a signed-in
-- staff user managing a booking could satisfy that policy while also
-- changing "customerId" in the very same UPDATE, e.g.:
--   supabase.from('bookings').update({ customerId: '<someone else>' })
-- reassigning the booking — and, via the parent-booking visibility that
-- itinerary_items/checkpoints/documents/payments/messages all key off of
-- "bookingId", everything attached to it — to an arbitrary other customer.
--
-- Fix: drop the blanket UPDATE grant and replace it with one naming every
-- column except the three that must never change via a client UPDATE:
--   - id            (primary key, immutable)
--   - "customerId"  (the reassignment vector this migration closes)
--   - booking_code  (immutable business key, @map("booking_code") in schema)
-- INSERT keeps its unrestricted column grant from the prior migration — a
-- new booking's customerId must be settable at creation time, which is a
-- different, legitimate case from reassigning an existing row.
revoke update on table bookings from authenticated;

grant update (
  "managerId",
  destination,
  "packageName",
  "startDate",
  "endDate",
  guests,
  "totalPrice",
  "paymentStatus",
  "tripStatus",
  "customFields",
  "createdAt"
) on table bookings to authenticated;
