// Requires a reachable Postgres database (DATABASE_URL/DIRECT_URL) with migrations applied.
import { prisma, prismaWithDeleted } from "@/lib/prisma";
import { randomUUID } from "crypto";

test("the default prisma export excludes a soft-deleted user from findUnique/findMany, while prismaWithDeleted still sees it", async () => {
  const id = randomUUID();
  await prismaWithDeleted.user.create({
    data: { id, name: "Soft Deleted Customer", email: `sd-${Date.now()}@test.com`, role: "customer" },
  });

  try {
    await prismaWithDeleted.user.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    expect(await prisma.user.findUnique({ where: { id } })).toBeNull();

    const visibleCustomers = await prisma.user.findMany({ where: { role: "customer" } });
    expect(visibleCustomers.find((u) => u.id === id)).toBeUndefined();

    const stillThere = await prismaWithDeleted.user.findUnique({ where: { id } });
    expect(stillThere?.id).toBe(id);
  } finally {
    await prismaWithDeleted.user.delete({ where: { id } });
  }
}, 20000);

test("a soft-deleted booking is excluded from aggregate, groupBy, findUniqueOrThrow, and a findUnique inside $transaction", async () => {
  const customerId = randomUUID();
  const bookingId = randomUUID();

  await prismaWithDeleted.user.create({
    data: {
      id: customerId,
      name: "Soft Delete Test Customer",
      email: `sd-booking-${Date.now()}@test.com`,
      role: "customer",
    },
  });
  await prismaWithDeleted.booking.create({
    data: {
      id: bookingId,
      bookingCode: `SD-${Date.now()}`,
      customerId,
      destination: "Nowhere",
      packageName: "Test Package",
      startDate: new Date(),
      endDate: new Date(),
      guests: "1 adult",
      totalPrice: "999.00",
      paymentStatus: "Paid in Full",
      tripStatus: "Upcoming",
    },
  });

  try {
    await prismaWithDeleted.booking.update({
      where: { id: bookingId },
      data: { deletedAt: new Date() },
    });

    const aggregate = await prisma.booking.aggregate({
      _sum: { totalPrice: true },
      where: { id: bookingId },
    });
    expect(Number(aggregate._sum.totalPrice ?? 0)).toBe(0);

    const groups = await prisma.booking.groupBy({
      by: ["paymentStatus"],
      where: { id: bookingId },
      _count: true,
    });
    expect(groups).toHaveLength(0);

    await expect(
      prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })
    ).rejects.toThrow();

    const resultInTransaction = await prisma.$transaction(async (tx) => {
      return tx.booking.findUnique({ where: { id: bookingId } });
    });
    expect(resultInTransaction).toBeNull();
  } finally {
    await prismaWithDeleted.booking.delete({ where: { id: bookingId } });
    await prismaWithDeleted.user.delete({ where: { id: customerId } });
  }
}, 20000);
