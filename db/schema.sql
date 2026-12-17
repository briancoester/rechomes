-- My.REC.Homes — client database
-- Postgres (Supabase). The client database is a constant: add columns, never repurpose them.
-- Journey-specific answers live in files.data (jsonb) so intake can evolve without migrations.

create extension if not exists "pgcrypto";

-- ---------- people ----------
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  first_name    text not null,
  last_name     text,
  email         text not null,
  phone         text,
  city          text, state char(2), zip text,
  role          text not null default 'client'
                check (role in ('client','agent','loan_officer','staff','admin')),
  sms_consent            boolean not null default false,
  sms_consent_at         timestamptz,
  sms_consent_ip         inet,
  sms_consent_text       text,
  marketing_consent      boolean not null default false,
  crm_contact_id         text,            -- Zoho contact id, null until synced
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz
);

-- ---------- properties (a home can outlive any one transaction) ----------
create table properties (
  id          uuid primary key default gen_random_uuid(),
  line1 text not null, line2 text,
  city text not null, state char(2) not null, zip text not null,
  style text, beds numeric, baths numeric, sqft int, year_built int,
  parcel_id text, mls_id text,
  created_at  timestamptz not null default now(),
  unique (line1, line2, city, state, zip)
);

-- ---------- files (one client goal = one file = one future Zoho deal) ----------
create table files (
  id             uuid primary key default gen_random_uuid(),
  file_number    text unique not null,            -- REC-0001
  owner_id       uuid not null references profiles(id),
  journey        text not null check (journey in ('sell','buy','rent','listing','finance')),
  journey_version text not null,                  -- which framework/journeys.json built it
  property_id    uuid references properties(id),
  stage_index    int not null default 1,
  steps_done     int not null default 0,
  status         text not null default 'active' check (status in ('active','won','lost','dormant')),
  data           jsonb not null default '{}',     -- answers, keyed by framework field keys
  crm_lead_id    text, crm_deal_id text,          -- null until Zoho sync
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on files (owner_id);
create index on files (status, stage_index);

-- ---------- collaborators (spouse, co-signer, parent) ----------
create table collaborators (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  profile_id uuid references profiles(id),
  invited_email text not null, invited_name text,
  access text not null default 'full' check (access in ('full','view')),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- assignments (who is responsible, and since when) ----------
create table assignments (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  professional_id uuid not null references profiles(id),
  role text not null check (role in ('agent','loan_officer','title','inspector','other')),
  is_primary boolean not null default true,
  assigned_at timestamptz not null default now(),
  released_at timestamptz
);

-- ---------- documents ----------
create table documents (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  folder text not null,                 -- matches framework folder names
  name text not null,
  storage_path text not null,           -- private bucket, signed URLs only
  content_type text, size_bytes bigint,
  uploaded_by uuid references profiles(id),
  signature_status text check (signature_status in ('none','sent','signed','declined')),
  signature_provider_id text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------- messages ----------
create table messages (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  author_id uuid references profiles(id),          -- null when AI
  author_kind text not null check (author_kind in ('client','professional','ai','system')),
  body text not null,
  ai_model text, ai_prompt_version text,           -- every AI message is reproducible
  approved_by uuid references profiles(id),        -- set when a queued message was released
  channel text not null default 'portal' check (channel in ('portal','email','sms')),
  created_at timestamptz not null default now()
);
create index on messages (file_id, created_at);

-- ---------- reports (CMA, rent analysis) ----------
create table reports (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  kind text not null check (kind in ('cma','rent_analysis','net_sheet')),
  low_value numeric, high_value numeric,           -- as-is / as-repaired, or rent range
  narrative text,
  comps jsonb,                                     -- MLS comps once the feed is live
  prepared_by uuid references profiles(id),        -- a licensed human, always
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- tasks ----------
create table tasks (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  label text not null,
  owner_kind text not null default 'client' check (owner_kind in ('client','professional')),
  due_at timestamptz, completed_at timestamptz,
  created_by text not null default 'framework',    -- framework | ai | human
  created_at timestamptz not null default now()
);

-- ---------- events: the spine. Append only. Nothing updates or deletes a row here. ----------
create table events (
  id bigserial primary key,
  file_id uuid references files(id) on delete set null,
  profile_id uuid references profiles(id),
  actor_kind text not null check (actor_kind in ('client','professional','ai','system')),
  type text not null,        -- file.opened, profile.step_completed, document.uploaded,
                             -- message.sent, report.delivered, stage.changed, assignment.created,
                             -- ai.action_taken, ai.escalated, compliance.flagged, consent.captured
  payload jsonb not null default '{}',
  crm_synced_at timestamptz, -- Zoho worker stamps this; null = not yet pushed
  created_at timestamptz not null default now()
);
create index on events (file_id, created_at);
create index on events (type, created_at);
create index on events (crm_synced_at) where crm_synced_at is null;

-- ---------- AI work queue (nothing goes out unapproved until allowlisted) ----------
create table ai_actions (
  id uuid primary key default gen_random_uuid(),
  file_id uuid references files(id) on delete cascade,
  kind text not null,              -- follow_up | triage | summary | report_draft | evolution_proposal
  category text,                   -- maps to compliance.auto_send_allowlist
  proposed jsonb not null,         -- the drafted message or change
  reasoning text,
  status text not null default 'queued' check (status in ('queued','approved','edited','rejected','sent','auto_sent')),
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on ai_actions (status, created_at);

-- ---------- framework versions (the constants, under version control) ----------
create table framework_versions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('journeys','compliance','prompts')),
  version text not null,
  body jsonb not null,
  change_note text,
  proposed_by text not null default 'human',   -- human | ai
  approved_by uuid references profiles(id),
  activated_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- row level security ----------
alter table profiles      enable row level security;
alter table files         enable row level security;
alter table documents     enable row level security;
alter table messages      enable row level security;
alter table reports       enable row level security;
alter table tasks         enable row level security;
alter table collaborators enable row level security;
alter table events        enable row level security;

create or replace function can_see_file(f uuid) returns boolean language sql stable as $$
  select exists (select 1 from files where id = f and owner_id = auth.uid())
      or exists (select 1 from collaborators where file_id = f and profile_id = auth.uid() and accepted_at is not null)
      or exists (select 1 from assignments where file_id = f and professional_id = auth.uid() and released_at is null)
      or exists (select 1 from profiles where id = auth.uid() and role in ('staff','admin'));
$$;

create policy file_access      on files         for all using (can_see_file(id));
create policy doc_access       on documents     for all using (can_see_file(file_id));
create policy msg_access       on messages      for all using (can_see_file(file_id));
create policy report_access    on reports       for all using (can_see_file(file_id));
create policy task_access      on tasks         for all using (can_see_file(file_id));
create policy collab_access    on collaborators for all using (can_see_file(file_id));
create policy event_read       on events        for select using (can_see_file(file_id));
create policy own_profile      on profiles      for all using (id = auth.uid()
                                 or exists (select 1 from profiles p where p.id = auth.uid() and p.role in ('staff','admin')));

-- Documents live in a private bucket. Access is by short-lived signed URL only,
-- issued server-side after can_see_file passes. Never make the bucket public.
