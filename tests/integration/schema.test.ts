// tests/integration/schema.test.ts
// Requires a reachable Postgres database (DATABASE_URL/DIRECT_URL) with migrations applied.
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";

test("can create a booking linked to a customer and manager", async () => {
  const customer = await prisma.user.create({ data: { id: randomUUID(), name: "Test Customer", email: `c-${Date.now()}@test.com`, role: "customer" } });
  const manager = await prisma.user.create({ data: { id: randomUUID(), name: "Test Staff", email: `s-${Date.now()}@test.com`, role: "staff" } });
  const booking = await prisma.booking.create({
    data: {
      bookingCode: `WF-${Date.now()}`, customerId: customer.id, managerId: manager.id,
      destination: "Bali", packageName: "Test Package",
      startDate: new Date("2027-01-01"), endDate: new Date("2027-01-05"),
      guests: "2 Adults", totalPrice: "1000.00", paymentStatus: "Paid", tripStatus: "Upcoming",
    },
  });
  expect(booking.customerId).toBe(customer.id);
});
