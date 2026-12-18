import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const base = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = base;
}

/**
 * The plain, unfiltered client — sees soft-deleted `Booking`/`User` rows.
 * Only the delete/restore actions and the admin Trash page use this; every
 * other read in the app goes through the default `prisma` export below.
 */
export const prismaWithDeleted = base;

const SOFT_DELETE_MODELS = new Set(["Booking", "User"]);
const SOFT_DELETE_DELEGATE: Record<string, "booking" | "user"> = {
  Booking: "booking",
  User: "user",
};

/**
 * The default export: `base` with soft-deleted `Booking`/`User` rows
 * hidden from every read. `findMany`/`findFirst`/`count` get `deletedAt:
 * null` merged into their `where`. `findUnique`/`findUniqueOrThrow` can
 * only filter on `@unique`/`@id` fields, so Prisma's documented
 * workaround is to reroute them to `findFirst`/`findFirstOrThrow` instead,
 * with the same `where` plus `deletedAt: null` merged in.
 */
export const prisma = base.$extends({
  query: {
    $allModels: {
      async findMany({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          args.where = { ...args.where, deletedAt: null };
        }
        return query(args);
      },
      async findFirst({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          args.where = { ...args.where, deletedAt: null };
        }
        return query(args);
      },
      async count({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          args.where = { ...args.where, deletedAt: null };
        }
        return query(args);
      },
      async findUnique({ model, args, query }) {
        if (!SOFT_DELETE_MODELS.has(model)) {
          return query(args);
        }
        // `findUnique`'s `where` type only accepts @unique/@id fields, so
        // it can't filter on `deletedAt` directly — call `findFirst` on the
        // unextended `base` client instead, with the same unique criteria
        // plus `deletedAt: null` merged in.
        const delegate = SOFT_DELETE_DELEGATE[model];
        // The delegate's type is a union across the two soft-deleted
        // models, whose `findFirst` overloads aren't mutually callable —
        // `any` here is the escape hatch, not a type we need Prisma to
        // check (the where clause is validated at runtime by the engine).
        return (base[delegate] as any).findFirst({
          where: { ...args.where, deletedAt: null },
        });
      },
      async findUniqueOrThrow({ model, args, query }) {
        if (!SOFT_DELETE_MODELS.has(model)) {
          return query(args);
        }
        const delegate = SOFT_DELETE_DELEGATE[model];
        return (base[delegate] as any).findFirstOrThrow({
          where: { ...args.where, deletedAt: null },
        });
      },
    },
  },
});
