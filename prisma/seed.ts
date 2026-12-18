// prisma/seed.ts
//
// Creates the three baseline demo accounts used by the public demo
// subdomain. These are the only accounts in the whole plan with a fixed,
// known password (set directly, not via Supabase's invite-email flow) —
// see README.md for why, and never reuse this password in a real client
// deployment.
//
// Run with `npx prisma db seed` (wired up via the `prisma.seed` entry in
// package.json).
import { randomUUID } from "node:crypto";
import { createUserWithRole } from "../src/lib/auth/admin";
import { prisma } from "../src/lib/prisma";
import type { UserRole } from "../src/lib/auth/roles";

// Fixed demo password for all three accounts. Demo-only — see README.md.
const DEMO_PASSWORD = "TravelProDemo!23";

const DEMO_ACCOUNTS: Array<{ email: string; name: string; role: UserRole }> = [
  { email: "admin@travelpro.demo", name: "Alex Morgan", role: "admin" },
  { email: "staff@travelpro.demo", name: "Elena Rostova", role: "staff" },
  { email: "customer@travelpro.demo", name: "Sarah Jenkins", role: "customer" },
];

// Additional demo-only staff accounts (Trip Managers). These exist purely
// so the Trip Managers page has more than one populated card to show —
// nobody is meant to log in as them, so (unlike DEMO_PASSWORD) their
// password is random and thrown away immediately, never logged or
// documented. Combined with the one baseline staff account above, this
// gives 4 named managers in total.
const DEMO_STAFF_EXTRAS: Array<{
  email: string;
  name: string;
  region: string;
  rating: number;
}> = [
  { email: "marco@travelpro.demo", name: "Marco Dias", region: "Asia Pacific", rating: 4.8 },
  { email: "priya@travelpro.demo", name: "Priya Nair", region: "Americas", rating: 4.9 },
  { email: "david@travelpro.demo", name: "David Chen", region: "Europe", rating: 4.7 },
];

// Additional demo-only customer accounts, so the Customers page shows a
// real directory of people instead of just the one baseline customer.
// Same shape as DEMO_STAFF_EXTRAS: a thrown-away random password, nobody
// is meant to log in as them. Combined with the one baseline customer
// account above, this gives 10 named customers in total.
const DEMO_CUSTOMER_EXTRAS: Array<{ email: string; name: string }> = [
  { email: "james@travelpro.demo", name: "James Whitfield" },
  { email: "olivia@travelpro.demo", name: "Olivia Bennett" },
  { email: "daniel@travelpro.demo", name: "Daniel Ortiz" },
  { email: "grace@travelpro.demo", name: "Grace Kim" },
  { email: "michael@travelpro.demo", name: "Michael Thornton" },
  { email: "isabella@travelpro.demo", name: "Isabella Rossi" },
  { email: "ethan@travelpro.demo", name: "Ethan Walker" },
  { email: "amara@travelpro.demo", name: "Amara Okafor" },
  { email: "liam@travelpro.demo", name: "Liam Fitzgerald" },
];

type SampleBooking = {
  bookingCode: string;
  destination: string;
  packageName: string;
  startDate: Date;
  endDate: Date;
  guests: string;
  totalPrice: number;
  paymentStatus: "Paid in Full" | "Partially Paid" | "Pending";
  tripStatus: "Upcoming" | "Boarding Soon" | "In Progress";
  managerEmail: string;
  itineraryItems: Array<{
    dayNumber: number;
    dateTime: Date;
    title: string;
    location: string;
    state: "done" | "active" | "upcoming";
  }>;
  checkpoints: Array<{
    scheduledTime: Date;
    taskDescription: string;
    staffEmail: string;
  }>;
};

type SampleDocument = {
  bookingCode: string;
  type: "flight" | "hotel" | "excursion";
  title: string;
  fileUrl: string;
  uploaderEmail: string;
};

async function main() {
  if (process.env.SEED_DEMO_ACCOUNTS !== "true") {
    console.log(
      "Skipping demo account seeding: SEED_DEMO_ACCOUNTS is not set to " +
        '"true". This guard exists so that `prisma migrate reset` (which ' +
        "auto-runs this seed script) cannot silently plant the known-" +
        "password demo accounts into a real, per-client deployment's " +
        "database. Set SEED_DEMO_ACCOUNTS=true in the environment to run " +
        "this seed on the intended public demo project."
    );
    return;
  }

  for (const account of DEMO_ACCOUNTS) {
    // Idempotency: `npx prisma db seed` is a realistic thing to run more
    // than once in development, and `createUserWithRole` would otherwise
    // fail (or worse, duplicate state) on a second run. Since the `users`
    // row's `email` column is unique, an existing row is a reliable signal
    // that the account was already seeded — skip it and log rather than
    // erroring out or attempting to re-create it.
    const existing = await prisma.user.findUnique({
      where: { email: account.email },
    });

    if (existing) {
      console.log(`Skipping ${account.email} — already seeded.`);
      continue;
    }

    await createUserWithRole({
      email: account.email,
      name: account.name,
      role: account.role,
      password: DEMO_PASSWORD,
    });
    console.log(`Seeded ${account.email} (${account.role}).`);
  }

  // --- Extra demo-only staff, so the Trip Managers page has more than one
  // populated card. Idempotency follows the same by-email pattern as above.
  for (const extra of DEMO_STAFF_EXTRAS) {
    const existing = await prisma.user.findUnique({
      where: { email: extra.email },
    });

    if (existing) {
      console.log(`Skipping ${extra.email} — already seeded.`);
      continue;
    }

    const created = await createUserWithRole({
      email: extra.email,
      name: extra.name,
      role: "staff",
      // Random, throwaway password — never logged, documented, or meant
      // for anyone to actually sign in with.
      password: randomUUID(),
    });

    // `createUserWithRole` leaves capacity/status/region/rating null; set
    // them here directly so the Trip Managers page shows a populated card
    // for these demo-only accounts.
    await prisma.user.update({
      where: { id: created.id },
      data: {
        capacity: 5,
        status: "Online",
        region: extra.region,
        rating: extra.rating,
      },
    });

    console.log(`Seeded ${extra.email} (staff).`);
  }

  // --- Extra demo-only customers, so the Customers page shows a real
  // directory of 10 named people instead of just the one baseline
  // customer. Same idempotency and throwaway-password pattern as the
  // staff extras above.
  for (const extra of DEMO_CUSTOMER_EXTRAS) {
    const existing = await prisma.user.findUnique({
      where: { email: extra.email },
    });

    if (existing) {
      console.log(`Skipping ${extra.email} — already seeded.`);
      continue;
    }

    await createUserWithRole({
      email: extra.email,
      name: extra.name,
      role: "customer",
      // Random, throwaway password — never logged, documented, or meant
      // for anyone to actually sign in with.
      password: randomUUID(),
    });

    console.log(`Seeded ${extra.email} (customer).`);
  }

  // --- Avatars for all demo accounts (the 3 baseline + 3 extra demo staff +
  // 9 extra demo customers), so they show a real photo instead of initials
  // throughout the admin portal. Only fills in `avatarUrl` when it's still
  // null, via `updateMany`'s `where`, so re-running this seed script never
  // clobbers an `avatarUrl` a real deployment's admin might have since set.
  const DEMO_AVATAR_EMAILS = [
    ...DEMO_ACCOUNTS.map((account) => account.email),
    ...DEMO_STAFF_EXTRAS.map((extra) => extra.email),
    ...DEMO_CUSTOMER_EXTRAS.map((extra) => extra.email),
  ];

  for (const email of DEMO_AVATAR_EMAILS) {
    const result = await prisma.user.updateMany({
      where: { email, avatarUrl: null },
      data: { avatarUrl: `https://i.pravatar.cc/100?u=${encodeURIComponent(email)}` },
    });

    if (result.count > 0) {
      console.log(`Set avatarUrl for ${email}.`);
    }
  }

  // --- Sample bookings, itinerary items, and checkpoints, so the admin
  // portal's pages (customers-and-bookings, all-ongoing-trips, revenue,
  // overview) have real demo content to show instead of empty states.
  const customer = await prisma.user.findUnique({
    where: { email: "customer@travelpro.demo" },
  });

  if (!customer) {
    throw new Error(
      "Expected customer@travelpro.demo to already be seeded before sample bookings can be created."
    );
  }

  const now = Date.now();
  const MINUTE_MS = 60 * 1000;
  const DAY_MS = 24 * 60 * 60 * 1000;

  const SAMPLE_BOOKINGS: SampleBooking[] = [
    {
      bookingCode: "TP-DEMO-1",
      destination: "Zurich, Switzerland",
      packageName: "Alpine Explorer",
      startDate: new Date(now + 1 * DAY_MS),
      endDate: new Date(now + 9 * DAY_MS),
      guests: "2 Adults",
      totalPrice: 4200,
      paymentStatus: "Paid in Full",
      tripStatus: "Boarding Soon",
      managerEmail: "staff@travelpro.demo",
      itineraryItems: [
        {
          dayNumber: 1,
          dateTime: new Date(now + 1 * DAY_MS),
          title: "Airport pickup & hotel check-in",
          location: "Zurich Airport",
          state: "done",
        },
        {
          dayNumber: 2,
          dateTime: new Date(now + 2 * DAY_MS),
          title: "Jungfraujoch excursion",
          location: "Interlaken",
          state: "active",
        },
        {
          dayNumber: 3,
          dateTime: new Date(now + 3 * DAY_MS),
          title: "Lake Lucerne cruise",
          location: "Lucerne",
          state: "upcoming",
        },
      ],
      checkpoints: [
        {
          // ~40 minutes out, matching the prototype's "Zurich pickup in
          // 40m" example — comfortably inside the 24h "urgent" window.
          scheduledTime: new Date(now + 40 * MINUTE_MS),
          taskDescription: "Zurich airport pickup",
          staffEmail: "staff@travelpro.demo",
        },
      ],
    },
    {
      bookingCode: "TP-DEMO-2",
      destination: "Bali, Indonesia",
      packageName: "Tropical Getaway",
      startDate: new Date(now + 30 * DAY_MS),
      endDate: new Date(now + 37 * DAY_MS),
      guests: "2 Adults, 1 Child",
      totalPrice: 3100,
      paymentStatus: "Pending",
      tripStatus: "Upcoming",
      managerEmail: "marco@travelpro.demo",
      itineraryItems: [],
      checkpoints: [],
    },
    {
      bookingCode: "TP-DEMO-3",
      destination: "New York City, USA",
      packageName: "City Lights Weekend",
      startDate: new Date(now - 2 * DAY_MS),
      endDate: new Date(now + 3 * DAY_MS),
      guests: "1 Adult",
      totalPrice: 1800,
      paymentStatus: "Partially Paid",
      tripStatus: "In Progress",
      managerEmail: "priya@travelpro.demo",
      itineraryItems: [],
      checkpoints: [],
    },
  ];

  // --- Sample documents (boarding pass/vouchers/tickets) for TP-DEMO-1,
  // so the customer portal's "Tickets & Vouchers" page has real content.
  // There's no file storage wired up yet, so `fileUrl` points at a
  // well-known public dummy PDF rather than an actual uploaded file.
  const SAMPLE_DOCUMENTS: SampleDocument[] = [
    {
      bookingCode: "TP-DEMO-1",
      type: "flight",
      title: "Flight E-Ticket — ZRH Round Trip",
      fileUrl: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
      uploaderEmail: "staff@travelpro.demo",
    },
    {
      bookingCode: "TP-DEMO-1",
      type: "hotel",
      title: "Baur au Lac Hotel Voucher",
      fileUrl: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
      uploaderEmail: "staff@travelpro.demo",
    },
    {
      bookingCode: "TP-DEMO-1",
      type: "excursion",
      title: "Jungfraujoch Excursion Ticket",
      fileUrl: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
      uploaderEmail: "staff@travelpro.demo",
    },
  ];

  for (const booking of SAMPLE_BOOKINGS) {
    // Idempotency: each sample booking has a fixed, hardcoded bookingCode.
    // A booking's itinerary items and checkpoints have no natural unique
    // key of their own, so they're only ever created in the nested
    // `create` below, in the same branch where the booking itself is new —
    // never checked for existence separately.
    const existingBooking = await prisma.booking.findUnique({
      where: { bookingCode: booking.bookingCode },
    });

    if (existingBooking) {
      console.log(`Skipping booking ${booking.bookingCode} — already seeded.`);
      continue;
    }

    const manager = await prisma.user.findUnique({
      where: { email: booking.managerEmail },
    });

    if (!manager) {
      throw new Error(
        `Expected ${booking.managerEmail} to already be seeded before booking ${booking.bookingCode} can reference it as manager.`
      );
    }

    await prisma.booking.create({
      data: {
        bookingCode: booking.bookingCode,
        customerId: customer.id,
        managerId: manager.id,
        destination: booking.destination,
        packageName: booking.packageName,
        startDate: booking.startDate,
        endDate: booking.endDate,
        guests: booking.guests,
        totalPrice: booking.totalPrice,
        paymentStatus: booking.paymentStatus,
        tripStatus: booking.tripStatus,
        itineraryItems:
          booking.itineraryItems.length > 0
            ? { create: booking.itineraryItems }
            : undefined,
        checkpoints:
          booking.checkpoints.length > 0
            ? {
                create: await Promise.all(
                  booking.checkpoints.map(async (checkpoint) => {
                    const staff = await prisma.user.findUnique({
                      where: { email: checkpoint.staffEmail },
                    });

                    if (!staff) {
                      throw new Error(
                        `Expected ${checkpoint.staffEmail} to already be seeded before a checkpoint on booking ${booking.bookingCode} can reference it.`
                      );
                    }

                    return {
                      scheduledTime: checkpoint.scheduledTime,
                      taskDescription: checkpoint.taskDescription,
                      isCompleted: false,
                      staffId: staff.id,
                    };
                  })
                ),
              }
            : undefined,
      },
    });

    console.log(`Seeded booking ${booking.bookingCode}.`);
  }

  // --- Documents, independent of whether their booking was already
  // seeded above (idempotency check by bookingId + title, since a
  // Document has no natural unique key of its own).
  for (const doc of SAMPLE_DOCUMENTS) {
    const booking = await prisma.booking.findUnique({
      where: { bookingCode: doc.bookingCode },
    });

    if (!booking) {
      throw new Error(
        `Expected booking ${doc.bookingCode} to already be seeded before document "${doc.title}" can reference it.`
      );
    }

    const existingDocument = await prisma.document.findFirst({
      where: { bookingId: booking.id, title: doc.title },
    });

    if (existingDocument) {
      console.log(`Skipping document "${doc.title}" — already seeded.`);
      continue;
    }

    const uploader = await prisma.user.findUnique({
      where: { email: doc.uploaderEmail },
    });

    if (!uploader) {
      throw new Error(
        `Expected ${doc.uploaderEmail} to already be seeded before document "${doc.title}" can reference it as uploader.`
      );
    }

    await prisma.document.create({
      data: {
        bookingId: booking.id,
        type: doc.type,
        title: doc.title,
        fileUrl: doc.fileUrl,
        uploadedBy: uploader.id,
      },
    });

    console.log(`Seeded document "${doc.title}" on ${doc.bookingCode}.`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
