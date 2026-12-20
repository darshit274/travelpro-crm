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

/**
 * The default export: `base` with soft-deleted `Booking`/`User` rows
 * hidden from every read. Every intercepted operation gets `deletedAt:
 * null` merged into its `where` and then calls through to the original
 * operation via `query(args)` — this is what keeps each call correctly
 * scoped to an enclosing `$transaction`'s connection, unlike rerouting to
 * a different operation on a separate client would.
 *
 * `findUnique`/`findUniqueOrThrow`'s generated TypeScript input type only
 * allows `@unique`/`@id` fields, but the query engine itself accepts an
 * extra non-unique field alongside the unique one at runtime (verified
 * directly against this project's database) — so merging `deletedAt:
 * null` in works here exactly as it does for `findMany`/`findFirst`/
 * `count`, just past what the type would let a caller write by hand.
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
        if (SOFT_DELETE_MODELS.has(model)) {
          (args.where as Record<string, unknown>).deletedAt = null;
        }
        return query(args);
      },
      async findUniqueOrThrow({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          (args.where as Record<string, unknown>).deletedAt = null;
        }
        return query(args);
      },
      async aggregate({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          args.where = { ...args.where, deletedAt: null };
        }
        return query(args);
      },
      async groupBy({ model, args, query }) {
        if (SOFT_DELETE_MODELS.has(model)) {
          args.where = { ...args.where, deletedAt: null };
        }
        return query(args);
      },
    },
  },
});
