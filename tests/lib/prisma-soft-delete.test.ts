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
