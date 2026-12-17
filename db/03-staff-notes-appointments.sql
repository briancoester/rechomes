-- Run AFTER db/schema.sql and db/02-auth-and-triggers.sql.
-- Adds: staff-created clients + invites, internal notes, appointments.

-- ---------- helpers ----------
create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and role in ('staff','admin','agent','loan_officer')
  );
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('staff','admin'));
$$;

-- ---------- invites: staff set a client up, client claims the account ----------
create table if not exists invites (
  id            uuid primary key default gen_random_uuid(),
  token         text unique not null default encode(gen_random_bytes(24), 'hex'),
  email         text not null,
  first_name    text not null,
  last_name     text,
  phone         text,
  journey       text check (journey in ('sell','buy','rent','listing','finance')),
  prefill       jsonb not null default '{}',   -- answers staff already know
  file_id       uuid references files(id) on delete set null,
  invited_by    uuid not null references profiles(id),
  note          text,                          -- shown to the client in the invite email
  expires_at    timestamptz not null default now() + interval '30 days',
  accepted_at   timestamptz,
  accepted_by   uuid references profiles(id),
  created_at    timestamptz not null default now()
);
create index if not exists invites_email_idx on invites (lower(email));
create index if not exists invites_open_idx on invites (accepted_at) where accepted_at is null;

-- ---------- internal notes: staff only, never shown to the client ----------
create table if not exists notes (
  id         uuid primary key default gen_random_uuid(),
  file_id    uuid not null references files(id) on delete cascade,
  author_id  uuid not null references profiles(id),
  body       text not null,
  pinned     boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notes_file_idx on notes (file_id, created_at desc);

-- ---------- appointments ----------
create table if not exists appointments (
  id          uuid primary key default gen_random_uuid(),
  file_id     uuid not null references files(id) on delete cascade,
  title       text not null,
  kind        text not null default 'consultation'
              check (kind in ('consultation','showing','listing_appointment','inspection',
                              'appraisal','walkthrough','closing','call','other')),
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  location    text,                       -- address, or a meeting link
  details     text,
  created_by  uuid not null references profiles(id),
  status      text not null default 'scheduled'
              check (status in ('scheduled','confirmed','completed','cancelled')),
  client_confirmed_at timestamptz,
  google_event_id text,                   -- set once Calendar sync is wired
  created_at  timestamptz not null default now()
);
create index if not exists appt_file_idx on appointments (file_id, starts_at);
create index if not exists appt_upcoming_idx on appointments (starts_at)
  where status in ('scheduled','confirmed');

-- ---------- RLS ----------
alter table invites      enable row level security;
alter table notes        enable row level security;
alter table appointments enable row level security;

-- Invites are staff-only through the API. A client claims one by token, server-side,
-- with the service role — so there is no client-facing select policy here.
create policy invites_staff on invites for all using (is_admin());

-- Notes: staff only. A client can never read these, by design.
create policy notes_staff on notes for all using (is_staff());

-- Appointments: visible to everyone on the file; only staff create or change them,
-- except that a client may confirm their own (handled server-side).
create policy appt_read  on appointments for select using (can_see_file(file_id));
create policy appt_write on appointments for insert with check (is_staff() and can_see_file(file_id));
create policy appt_edit  on appointments for update using (is_staff() and can_see_file(file_id));

-- ---------- staff reach across files ----------
-- can_see_file() already admits staff and admin. Agents and loan officers see only the
-- files they are assigned to, which is what keeps one agent out of another's pipeline.
create policy files_staff_write  on files   for update using (is_staff() and can_see_file(id));
create policy msg_staff_insert   on messages for insert
  with check (is_staff() and can_see_file(file_id) and author_kind = 'professional');
create policy report_staff_write on reports  for insert with check (is_staff() and can_see_file(file_id));
create policy report_staff_edit  on reports  for update using (is_staff() and can_see_file(file_id));
create policy assign_staff       on assignments for all using (is_admin());
create policy task_staff_insert  on tasks    for insert with check (is_staff() and can_see_file(file_id));
create policy profiles_staff_read on profiles for select using (is_admin());

-- ---------- make yourself an admin (run once, with your own email) ----------
-- update profiles set role = 'admin' where email = 'brian@coester.com';
