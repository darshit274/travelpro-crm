// tests/integration/cascade-delete.test.ts
// Requires a reachable Postgres database (DATABASE_URL/DIRECT_URL) with migrations applied.
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";

async function makeCustomerWithBooking() {
  const customer = await prisma.user.create({
    data: { id: randomUUID(), name: "Cascade Customer", email: `cc-${Date.now()}@test.com`, role: "customer" },
  });
  const staff = await prisma.user.create({
    data: { id: randomUUID(), name: "Cascade Staff", email: `cs-${Date.now()}@test.com`, role: "staff" },
  });
  const booking = await prisma.booking.create({
    data: {
      bookingCode: `CD-${Date.now()}`, customerId: customer.id, managerId: staff.id,
      destination: "Bali", packageName: "Test Package",
      startDate: new Date("2027-01-01"), endDate: new Date("2027-01-05"),
      guests: "2 Adults", totalPrice: "1000.00", paymentStatus: "Paid", tripStatus: "Upcoming",
    },
  });
  const itineraryItem = await prisma.itineraryItem.create({
    data: { bookingId: booking.id, dayNumber: 1, dateTime: new Date(), title: "Arrival", location: "Airport", state: "upcoming" },
  });
  return { customer, staff, booking, itineraryItem };
}

// Cascading multi-table deletes take noticeably longer than the simple
// inserts/selects elsewhere in this suite, and this file runs concurrently
// with the rest of tests/integration against a shared, connection-limited
// Supabase pooler — so the default 5s test timeout is too tight under that
// contention even though each delete completes quickly in isolation. Give
// these tests more headroom.
const DB_TIMEOUT = 20000;

test("deleting a booking cascades to its itinerary items", async () => {
  const { booking, itineraryItem } = await makeCustomerWithBooking();
  await prisma.booking.delete({ where: { id: booking.id } });
  expect(await prisma.itineraryItem.findUnique({ where: { id: itineraryItem.id } })).toBeNull();
}, DB_TIMEOUT);

test("deleting a customer cascades to their bookings and those bookings' itinerary items", async () => {
  const { customer, booking, itineraryItem } = await makeCustomerWithBooking();
  await prisma.user.delete({ where: { id: customer.id } });
  expect(await prisma.booking.findUnique({ where: { id: booking.id } })).toBeNull();
  expect(await prisma.itineraryItem.findUnique({ where: { id: itineraryItem.id } })).toBeNull();
}, DB_TIMEOUT);

test("deleting a staff member does not cascade-delete the booking they manage (no cascade on Booking.manager)", async () => {
  const { staff, booking } = await makeCustomerWithBooking();
  // Booking.managerId is optional and has no onDelete: Cascade, so deleting
  // the staff member must NOT delete the booking. (Its existing ON DELETE
  // SET NULL — Prisma's default for an optional relation with no onDelete
  // argument — nulls out managerId instead; Task 9 owns the application
  // level unassign-then-delete flow.) This isolates the schema-level claim
  // ("no cascade on Booking.manager") from that application logic.
  await prisma.user.delete({ where: { id: staff.id } });
  const survivingBooking = await prisma.booking.findUnique({ where: { id: booking.id } });
  expect(survivingBooking).not.toBeNull();
  expect(survivingBooking?.managerId).toBeNull();
}, DB_TIMEOUT);
