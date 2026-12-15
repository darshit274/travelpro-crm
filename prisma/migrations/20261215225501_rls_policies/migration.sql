-- Row-Level Security: the authoritative data-access boundary.
--
-- Every role check reads (auth.jwt() -> 'app_metadata' ->> 'role').
-- app_metadata is server-controlled; user_metadata is user-editable and must
-- NEVER be used for authorization.
--
-- Prisma (connecting as the table owner `postgres`) and Supabase's
-- `service_role` bypass RLS; these policies govern the `authenticated` role
-- that browser/anon-key clients run as through PostgREST. `anon` (signed-out)
-- gets no table privileges at all.
--
-- Column names: Prisma created several columns in camelCase ("customerId",
-- "managerId", "bookingId", "staffId", "senderId", "receiverId"), so they are
-- double-quoted below.

-- ---------------------------------------------------------------------------
-- Shadow-database shim
-- ---------------------------------------------------------------------------
-- `prisma migrate dev` replays every migration into a fresh, empty shadow
-- database, which has no Supabase `auth` schema, so the policies below would
-- fail to create there (and every future `migrate dev` would break). Only when
-- the `auth` schema is entirely absent, create deny-everything stand-ins
-- (both return NULL, so every policy evaluates to false). On a real Supabase
-- database the schema exists and this block does nothing — Supabase's own
-- auth.uid()/auth.jwt() are never touched.
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'auth') then
    create schema auth;
    create function auth.uid() returns uuid language sql stable as 'select null::uuid';
    create function auth.jwt() returns jsonb language sql stable as 'select null::jsonb';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Table privileges
-- ---------------------------------------------------------------------------
-- Start from nothing for client roles (this also strips the TRUNCATE /
-- TRIGGER / REFERENCES privileges the project grants by default; TRUNCATE in
-- particular is not subject to RLS), then grant only what the policies below
-- are meant to govern.
revoke all on table
  users, bookings, itinerary_items, checkpoints, documents, payments, messages
from anon, authenticated;

grant select on table
  users, bookings, itinerary_items, checkpoints, documents, payments, messages
to authenticated;

-- Self-service profile edits only. role/email/status/capacity/rating/etc. are
-- server-managed; without this column list a user could rewrite their own
-- users.role row via the users_update_self policy.
grant update (name, phone, avatar_url) on table users to authenticated;

-- Staff/admin booking management (constrained by the policies below).
grant insert, update on table bookings to authenticated;

-- ---------------------------------------------------------------------------
-- users: self-read/update; staff+admin can read all;
-- no client-side insert/delete (service role only)
-- ---------------------------------------------------------------------------
alter table users enable row level security;

create policy users_select on users
  for select to authenticated
  using (
    auth.uid() = id
    or (auth.jwt() -> 'app_metadata' ->> 'role') in ('admin', 'staff')
  );

create policy users_update_self on users
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- bookings: admin sees all; staff sees bookings where they are manager;
-- customer sees own bookings
-- ---------------------------------------------------------------------------
alter table bookings enable row level security;

create policy bookings_select on bookings
  for select to authenticated
  using (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and "managerId" = auth.uid())
    or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'customer' and "customerId" = auth.uid())
  );

-- Insert: admin may create any booking; staff may only create a booking they
-- themselves manage. Customers cannot insert.
create policy bookings_insert on bookings
  for insert to authenticated
  with check (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and "managerId" = auth.uid())
  );

-- Update: USING restricts which existing rows can be targeted (staff: only
-- rows they currently manage); WITH CHECK restricts the row as written (staff:
-- managerId must still be themselves, so they cannot hand a booking to
-- someone else or claim one). Customers cannot update.
create policy bookings_update on bookings
  for update to authenticated
  using (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and "managerId" = auth.uid())
  )
  with check (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and "managerId" = auth.uid())
  );

-- No delete policy on bookings: deletes are server-side (service role) only.

-- ---------------------------------------------------------------------------
-- Child tables: same visibility as the parent booking, re-expressed against
-- the parent's customerId/managerId via bookingId.
-- Read-only for clients: all writes go through the server with the service
-- role, so there are no insert/update/delete policies (and no privileges).
-- ---------------------------------------------------------------------------

alter table itinerary_items enable row level security;

create policy itinerary_items_select on itinerary_items
  for select to authenticated
  using (
    exists (
      select 1 from bookings b
      where b.id = itinerary_items."bookingId"
        and (
          (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
          or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and b."managerId" = auth.uid())
          or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'customer' and b."customerId" = auth.uid())
        )
    )
  );

alter table checkpoints enable row level security;

-- Additionally visible to the staff member the checkpoint is assigned to,
-- even if they do not manage the booking.
create policy checkpoints_select on checkpoints
  for select to authenticated
  using (
    exists (
      select 1 from bookings b
      where b.id = checkpoints."bookingId"
        and (
          (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
          or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and b."managerId" = auth.uid())
          or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'customer' and b."customerId" = auth.uid())
        )
    )
    or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and "staffId" = auth.uid())
  );

alter table documents enable row level security;

create policy documents_select on documents
  for select to authenticated
  using (
    exists (
      select 1 from bookings b
      where b.id = documents."bookingId"
        and (
          (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
          or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and b."managerId" = auth.uid())
          or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'customer' and b."customerId" = auth.uid())
        )
    )
  );

alter table payments enable row level security;

create policy payments_select on payments
  for select to authenticated
  using (
    exists (
      select 1 from bookings b
      where b.id = payments."bookingId"
        and (
          (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
          or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and b."managerId" = auth.uid())
          or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'customer' and b."customerId" = auth.uid())
        )
    )
  );

alter table messages enable row level security;

-- Additionally visible to the message's sender and receiver.
create policy messages_select on messages
  for select to authenticated
  using (
    exists (
      select 1 from bookings b
      where b.id = messages."bookingId"
        and (
          (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
          or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'staff' and b."managerId" = auth.uid())
          or ((auth.jwt() -> 'app_metadata' ->> 'role') = 'customer' and b."customerId" = auth.uid())
        )
    )
    or "senderId" = auth.uid()
    or "receiverId" = auth.uid()
  );
