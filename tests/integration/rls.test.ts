// tests/integration/rls.test.ts
// Requires a reachable Supabase project (Postgres + Auth) with migrations
// applied, and NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY /
// SUPABASE_SERVICE_ROLE_KEY / DATABASE_URL / DIRECT_URL set.
//
// Fixture rows are created via Prisma (direct Postgres connection as the
// table owner, which bypasses RLS). Each assertion then signs in as a real
// user through the anon-key client, so every read/write goes through
// PostgREST as the `authenticated` role and is subject to RLS.
//
// Fixture:
//   bookingA: customer custA, manager staff1
//   bookingB: customer custB, manager staff2
//   staff3 manages nothing, but is assigned checkpoint cpB (on bookingB)
//   and sent message msgY (on bookingB).
//   msgX is on bookingB but its receiver is custA.
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createUserWithRole } from "@/lib/auth/admin";
import { createBrowserClient } from "@/lib/supabase/client";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/lib/auth/roles";

const TEST_PASSWORD = "RlsTestPassword!23";
const RUN = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

type TestUser = { id: string; email: string };
const users = {} as Record<
  "custA" | "custB" | "custT" | "staff1" | "staff2" | "staff3" | "admin",
  TestUser
>;
const createdUserIds: string[] = [];
const createdBookingIds: string[] = [];

const ids = {
  bookingA: "",
  bookingB: "",
  itemA: "",
  itemB: "",
  cpA: "",
  cpB: "",
  docA: "",
  docB: "",
  payA: "",
  payB: "",
  msgA: "",
  msgB: "",
  msgX: "",
  msgY: "",
};

async function makeUser(
  key: keyof typeof users,
  role: UserRole
): Promise<void> {
  const email = `rls-${key.toLowerCase()}-${RUN}@test.com`;
  const { id } = await createUserWithRole({
    email,
    name: `RLS ${key}`,
    role,
    password: TEST_PASSWORD,
  });
  createdUserIds.push(id);
  users[key] = { id, email };
}

function bookingData(customerId: string, managerId: string | null) {
  return {
    bookingCode: `RLS-${randomUUID()}`,
    customerId,
    managerId,
    destination: "X",
    packageName: "Y",
    startDate: new Date(),
    endDate: new Date(),
    guests: "1",
    totalPrice: "100",
    paymentStatus: "Paid",
    tripStatus: "Upcoming",
  };
}

/** Same shape, but with raw DB column names, for PostgREST inserts. */
function bookingRow(customerId: string, managerId: string | null) {
  const id = randomUUID();
  createdBookingIds.push(id);
  return {
    id,
    booking_code: `RLS-${randomUUID()}`,
    customerId,
    managerId,
    destination: "X",
    packageName: "Y",
    startDate: new Date().toISOString(),
    endDate: new Date().toISOString(),
    guests: "1",
    totalPrice: 100,
    paymentStatus: "Paid",
    tripStatus: "Upcoming",
  };
}

const clientCache = new Map<string, SupabaseClient>();

async function signInAs(user: TestUser): Promise<SupabaseClient> {
  const cached = clientCache.get(user.id);
  if (cached) return cached;
  const client = createBrowserClient();
  const { error } = await client.auth.signInWithPassword({
    email: user.email,
    password: TEST_PASSWORD,
  });
  if (error) throw new Error(`sign-in failed for ${user.email}: ${error.message}`);
  clientCache.set(user.id, client);
  return client;
}

/** Returns which of `candidateIds` the signed-in user can select from `table`, sorted. */
async function visible(
  client: SupabaseClient,
  table: string,
  candidateIds: string[]
): Promise<string[]> {
  const { data, error } = await client.from(table).select("id").in("id", candidateIds);
  expect(error).toBeNull();
  return (data ?? []).map((r: { id: string }) => r.id).sort();
}

const sorted = (...xs: string[]) => [...xs].sort();

beforeAll(async () => {
  await makeUser("custA", "customer");
  await makeUser("custB", "customer");
  await makeUser("custT", "customer");
  await makeUser("staff1", "staff");
  await makeUser("staff2", "staff");
  await makeUser("staff3", "staff");
  await makeUser("admin", "admin");

  const bookingA = await prisma.booking.create({
    data: bookingData(users.custA.id, users.staff1.id),
  });
  const bookingB = await prisma.booking.create({
    data: bookingData(users.custB.id, users.staff2.id),
  });
  createdBookingIds.push(bookingA.id, bookingB.id);
  ids.bookingA = bookingA.id;
  ids.bookingB = bookingB.id;

  const item = (bookingId: string) =>
    prisma.itineraryItem.create({
      data: { bookingId, dayNumber: 1, dateTime: new Date(), title: "T", location: "L", state: "upcoming" },
    });
  ids.itemA = (await item(bookingA.id)).id;
  ids.itemB = (await item(bookingB.id)).id;

  const cp = (bookingId: string, staffId: string) =>
    prisma.checkpoint.create({
      data: { bookingId, staffId, scheduledTime: new Date(), taskDescription: "D" },
    });
  ids.cpA = (await cp(bookingA.id, users.staff1.id)).id;
  ids.cpB = (await cp(bookingB.id, users.staff3.id)).id;

  const doc = (bookingId: string, uploadedBy: string) =>
    prisma.document.create({
      data: { bookingId, type: "flight", title: "T", fileUrl: "https://example.com/f", uploadedBy },
    });
  ids.docA = (await doc(bookingA.id, users.staff1.id)).id;
  ids.docB = (await doc(bookingB.id, users.staff2.id)).id;

  const pay = (bookingId: string) =>
    prisma.payment.create({ data: { bookingId, amount: "100", status: "Paid" } });
  ids.payA = (await pay(bookingA.id)).id;
  ids.payB = (await pay(bookingB.id)).id;

  const msg = (bookingId: string, senderId: string, receiverId: string) =>
    prisma.message.create({ data: { bookingId, senderId, receiverId, messageText: "hi" } });
  ids.msgA = (await msg(bookingA.id, users.custA.id, users.staff1.id)).id;
  ids.msgB = (await msg(bookingB.id, users.custB.id, users.staff2.id)).id;
  ids.msgX = (await msg(bookingB.id, users.staff2.id, users.custA.id)).id;
  ids.msgY = (await msg(bookingB.id, users.staff3.id, users.staff2.id)).id;
}, 120000);

afterAll(async () => {
  await Promise.all(
    [...clientCache.values()].map((c) => c.auth.signOut().catch(() => {}))
  );
  const where = { bookingId: { in: createdBookingIds } };
  await prisma.itineraryItem.deleteMany({ where });
  await prisma.checkpoint.deleteMany({ where });
  await prisma.document.deleteMany({ where });
  await prisma.payment.deleteMany({ where });
  await prisma.message.deleteMany({ where });
  await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  for (const id of createdUserIds) {
    await supabaseAdmin.auth.admin.deleteUser(id).catch(() => {});
  }
}, 120000);

// ---------------------------------------------------------------------------
// The four tests sketched in the brief
// ---------------------------------------------------------------------------

test("a customer cannot read another customer's booking", async () => {
  const client = await signInAs(users.custA);
  const { data, error } = await client.from("bookings").select("*").eq("id", ids.bookingB);
  expect(error).toBeNull();
  expect(data).toEqual([]);

  // ...but can read their own.
  expect(await visible(client, "bookings", [ids.bookingA, ids.bookingB])).toEqual([ids.bookingA]);
});

test("a customer with tampered user_metadata still cannot read staff-only rows", async () => {
  const client = createBrowserClient();
  const { error: signInError } = await client.auth.signInWithPassword({
    email: users.custT.email,
    password: TEST_PASSWORD,
  });
  expect(signInError).toBeNull();
  clientCache.set(users.custT.id, client);

  // A user CAN write their own user_metadata — that is exactly the spoofing vector.
  const { error: updateError } = await client.auth.updateUser({ data: { role: "admin" } });
  expect(updateError).toBeNull();
  const { data: refreshed, error: refreshError } = await client.auth.refreshSession();
  expect(refreshError).toBeNull();
  expect(refreshed.user?.user_metadata?.role).toBe("admin");
  expect(refreshed.user?.app_metadata?.role).toBe("customer");

  // The JWT now carries user_metadata.role = "admin"; RLS must ignore it.
  expect(await visible(client, "bookings", [ids.bookingA, ids.bookingB])).toEqual([]);
  // users: staff/admin can list everyone; a customer may only see themselves.
  expect(
    await visible(client, "users", [users.custA.id, users.staff1.id, users.admin.id, users.custT.id])
  ).toEqual([users.custT.id]);
  for (const table of ["itinerary_items", "checkpoints", "documents", "payments", "messages"]) {
    const all = Object.values(ids);
    expect(await visible(client, table, all)).toEqual([]);
  }

  // ...and cannot write a booking either.
  const { error: insertError } = await client
    .from("bookings")
    .insert(bookingRow(users.custT.id, null));
  expect(insertError?.code).toBe("42501");
});

test("staff can read a booking where they are manager_id but not one where they aren't", async () => {
  const staff1 = await signInAs(users.staff1);
  expect(await visible(staff1, "bookings", [ids.bookingA, ids.bookingB])).toEqual([ids.bookingA]);

  const staff2 = await signInAs(users.staff2);
  expect(await visible(staff2, "bookings", [ids.bookingA, ids.bookingB])).toEqual([ids.bookingB]);

  // staff3 manages nothing (being assigned a checkpoint does not grant the booking).
  const staff3 = await signInAs(users.staff3);
  expect(await visible(staff3, "bookings", [ids.bookingA, ids.bookingB])).toEqual([]);
});

test("admin can read all bookings", async () => {
  const admin = await signInAs(users.admin);
  expect(await visible(admin, "bookings", [ids.bookingA, ids.bookingB])).toEqual(
    sorted(ids.bookingA, ids.bookingB)
  );
});

// ---------------------------------------------------------------------------
// users table
// ---------------------------------------------------------------------------

describe("users", () => {
  test("customer sees only themselves; staff and admin see everyone", async () => {
    const all = [users.custA.id, users.custB.id, users.staff1.id, users.admin.id];
    expect(await visible(await signInAs(users.custA), "users", all)).toEqual([users.custA.id]);
    expect(await visible(await signInAs(users.staff1), "users", all)).toEqual(sorted(...all));
    expect(await visible(await signInAs(users.admin), "users", all)).toEqual(sorted(...all));
  });

  test("a user can update their own name but not another user's row", async () => {
    const client = await signInAs(users.custA);
    const { error } = await client.from("users").update({ name: "Renamed A" }).eq("id", users.custA.id);
    expect(error).toBeNull();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: users.custA.id } })).name).toBe("Renamed A");

    // Staff can SEE every user row but must not be able to UPDATE someone else's.
    const staff = await signInAs(users.staff1);
    await staff.from("users").update({ name: "Hijacked" }).eq("id", users.custB.id);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: users.custB.id } })).name).toBe("RLS custB");
  });

  test("a user cannot escalate their own role via the users table", async () => {
    const client = await signInAs(users.custA);
    const { error } = await client.from("users").update({ role: "admin" }).eq("id", users.custA.id);
    expect(error).not.toBeNull();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: users.custA.id } })).role).toBe("customer");
  });

  test("a user cannot insert or delete user rows", async () => {
    const client = await signInAs(users.custA);
    const { error: insertError } = await client
      .from("users")
      .insert({ id: randomUUID(), name: "N", email: `rls-fake-${RUN}@test.com`, role: "admin" });
    expect(insertError).not.toBeNull();

    await client.from("users").delete().eq("id", users.custA.id);
    expect(await prisma.user.findUnique({ where: { id: users.custA.id } })).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// bookings writes: WITH CHECK must constrain managerId
// ---------------------------------------------------------------------------

describe("bookings writes", () => {
  test("staff can insert a booking they manage", async () => {
    const client = await signInAs(users.staff1);
    const row = bookingRow(users.custA.id, users.staff1.id);
    const { error } = await client.from("bookings").insert(row);
    expect(error).toBeNull();
    expect(await prisma.booking.findUnique({ where: { id: row.id } })).not.toBeNull();
  });

  test("staff cannot insert a booking whose manager is someone else, or no one", async () => {
    const client = await signInAs(users.staff1);

    const other = bookingRow(users.custA.id, users.staff2.id);
    const { error: e1 } = await client.from("bookings").insert(other);
    expect(e1?.code).toBe("42501");
    expect(await prisma.booking.findUnique({ where: { id: other.id } })).toBeNull();

    const none = bookingRow(users.custA.id, null);
    const { error: e2 } = await client.from("bookings").insert(none);
    expect(e2?.code).toBe("42501");
    expect(await prisma.booking.findUnique({ where: { id: none.id } })).toBeNull();
  });

  test("staff cannot reassign their own booking to another manager", async () => {
    const client = await signInAs(users.staff1);
    const { error } = await client
      .from("bookings")
      .update({ managerId: users.staff2.id })
      .eq("id", ids.bookingA);
    expect(error?.code).toBe("42501");
    const after = await prisma.booking.findUniqueOrThrow({ where: { id: ids.bookingA } });
    expect(after.managerId).toBe(users.staff1.id);
  });

  test("staff can update their own booking when manager stays themselves", async () => {
    const client = await signInAs(users.staff1);
    const { error } = await client
      .from("bookings")
      .update({ tripStatus: "Ongoing" })
      .eq("id", ids.bookingA);
    expect(error).toBeNull();
    const after = await prisma.booking.findUniqueOrThrow({ where: { id: ids.bookingA } });
    expect(after.tripStatus).toBe("Ongoing");
  });

  test("staff cannot reassign a booking's customerId, even one they manage", async () => {
    // The bookings_update RLS policy's USING/WITH CHECK only examine
    // managerId; without a column-restricted grant, a staff member who
    // legitimately manages bookingA could otherwise rewrite its customerId
    // to an arbitrary other customer in the same UPDATE, handing them
    // everything visible through it (itinerary, documents, payments,
    // messages). The column grant on `bookings` must reject this outright.
    const client = await signInAs(users.staff1);
    const { error } = await client
      .from("bookings")
      .update({ customerId: users.custB.id })
      .eq("id", ids.bookingA);
    expect(error).not.toBeNull();
    const after = await prisma.booking.findUniqueOrThrow({ where: { id: ids.bookingA } });
    expect(after.customerId).toBe(users.custA.id);
  });

  test("staff cannot update or claim a booking they do not manage", async () => {
    const client = await signInAs(users.staff1);
    // Try to claim staff2's booking by setting managerId to self.
    await client.from("bookings").update({ managerId: users.staff1.id }).eq("id", ids.bookingB);
    await client.from("bookings").update({ destination: "Hacked" }).eq("id", ids.bookingB);
    const after = await prisma.booking.findUniqueOrThrow({ where: { id: ids.bookingB } });
    expect(after.managerId).toBe(users.staff2.id);
    expect(after.destination).toBe("X");
  });

  test("customers cannot insert, update or delete bookings, even their own", async () => {
    const client = await signInAs(users.custA);
    const row = bookingRow(users.custA.id, null);
    const { error } = await client.from("bookings").insert(row);
    expect(error?.code).toBe("42501");
    expect(await prisma.booking.findUnique({ where: { id: row.id } })).toBeNull();

    await client.from("bookings").update({ totalPrice: 1 }).eq("id", ids.bookingA);
    await client.from("bookings").delete().eq("id", ids.bookingA);
    const after = await prisma.booking.findUnique({ where: { id: ids.bookingA } });
    expect(after).not.toBeNull();
    expect(after!.totalPrice.toString()).toBe("100");
  });

  test("admin can insert a booking for any manager and reassign it", async () => {
    const client = await signInAs(users.admin);
    const row = bookingRow(users.custB.id, users.staff2.id);
    const { error: insertError } = await client.from("bookings").insert(row);
    expect(insertError).toBeNull();

    const { error: updateError } = await client
      .from("bookings")
      .update({ managerId: users.staff3.id })
      .eq("id", row.id);
    expect(updateError).toBeNull();
    const after = await prisma.booking.findUniqueOrThrow({ where: { id: row.id } });
    expect(after.managerId).toBe(users.staff3.id);
  });
});

// ---------------------------------------------------------------------------
// Child tables: visibility follows the parent booking
// ---------------------------------------------------------------------------

describe("child tables follow parent-booking visibility", () => {
  const bookingScoped: Array<[string, "item" | "doc" | "pay"]> = [
    ["itinerary_items", "item"],
    ["documents", "doc"],
    ["payments", "pay"],
  ];

  for (const [table, prefix] of bookingScoped) {
    test(`${table}: each role sees exactly the rows of bookings it can see`, async () => {
      const a = ids[`${prefix}A` as keyof typeof ids];
      const b = ids[`${prefix}B` as keyof typeof ids];
      const both = [a, b];
      expect(await visible(await signInAs(users.custA), table, both)).toEqual([a]);
      expect(await visible(await signInAs(users.custB), table, both)).toEqual([b]);
      expect(await visible(await signInAs(users.staff1), table, both)).toEqual([a]);
      expect(await visible(await signInAs(users.staff2), table, both)).toEqual([b]);
      expect(await visible(await signInAs(users.staff3), table, both)).toEqual([]);
      expect(await visible(await signInAs(users.admin), table, both)).toEqual(sorted(a, b));
    });
  }

  test("checkpoints: parent-booking visibility, plus the assigned staff member", async () => {
    const both = [ids.cpA, ids.cpB];
    expect(await visible(await signInAs(users.custA), "checkpoints", both)).toEqual([ids.cpA]);
    expect(await visible(await signInAs(users.custB), "checkpoints", both)).toEqual([ids.cpB]);
    expect(await visible(await signInAs(users.staff1), "checkpoints", both)).toEqual([ids.cpA]);
    expect(await visible(await signInAs(users.staff2), "checkpoints", both)).toEqual([ids.cpB]);
    // staff3 cannot see bookingB, but is the assigned staff on cpB.
    expect(await visible(await signInAs(users.staff3), "checkpoints", both)).toEqual([ids.cpB]);
    expect(await visible(await signInAs(users.admin), "checkpoints", both)).toEqual(sorted(ids.cpA, ids.cpB));
  });

  test("messages: parent-booking visibility, plus sender and receiver", async () => {
    const all = [ids.msgA, ids.msgB, ids.msgX, ids.msgY];
    // custA: own booking (msgA) + receiver of msgX; NOT msgB/msgY on bookingB.
    expect(await visible(await signInAs(users.custA), "messages", all)).toEqual(sorted(ids.msgA, ids.msgX));
    // custB: everything on own bookingB.
    expect(await visible(await signInAs(users.custB), "messages", all)).toEqual(
      sorted(ids.msgB, ids.msgX, ids.msgY)
    );
    expect(await visible(await signInAs(users.staff1), "messages", all)).toEqual([ids.msgA]);
    expect(await visible(await signInAs(users.staff2), "messages", all)).toEqual(
      sorted(ids.msgB, ids.msgX, ids.msgY)
    );
    // staff3: only the message they sent (msgY), not the rest of bookingB.
    expect(await visible(await signInAs(users.staff3), "messages", all)).toEqual([ids.msgY]);
    expect(await visible(await signInAs(users.admin), "messages", all)).toEqual(sorted(...all));
  });

  test("clients cannot write child-table rows directly", async () => {
    const staff = await signInAs(users.staff1);
    const { error: payError } = await staff.from("payments").update({ status: "Refunded" }).eq("id", ids.payA);
    expect(payError?.code).toBe("42501");
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: ids.payA } })).status).toBe("Paid");

    const cust = await signInAs(users.custA);
    const { error: msgError } = await cust.from("messages").insert({
      id: randomUUID(),
      bookingId: ids.bookingB,
      senderId: users.custA.id,
      receiverId: users.staff2.id,
      messageText: "injected",
    });
    expect(msgError?.code).toBe("42501");
  });
});

// ---------------------------------------------------------------------------
// Anonymous (signed-out) access
// ---------------------------------------------------------------------------

test("an anonymous client sees nothing", async () => {
  const anon = createBrowserClient();
  for (const table of ["users", "bookings", "itinerary_items", "checkpoints", "documents", "payments", "messages"]) {
    const { data } = await anon.from(table).select("id").limit(1);
    expect(data ?? []).toEqual([]);
  }
});
