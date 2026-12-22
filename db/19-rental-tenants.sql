-- Rental-property owners (listing journey): tenants, lease terms, and a recommended rent on the analysis.
-- (Applied live as rental_tenants_and_lease.) Staff write; anyone who can see the file can read.
create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  name text not null, email text, phone text,
  is_primary boolean not null default false, notes text,
  created_at timestamptz not null default now(), deleted_at timestamptz
);
create table if not exists lease_terms (
  file_id uuid primary key references files(id) on delete cascade,
  monthly_rent numeric(12,2), security_deposit numeric(12,2), pet_deposit numeric(12,2), rent_due_day int,
  lease_start date, lease_end date, renewal_date date, notes text, updated_at timestamptz not null default now()
);
alter table reports add column if not exists recommended_value numeric(14,2);

-- Remembers which renewal date has already been reminded, so each one is emailed once. (Applied live as lease_renewal_reminded.)
alter table lease_terms add column if not exists renewal_reminded_for date;

-- Who opened a service request (client, staff, or a tenant using their link). (Applied live as service_requests_requester.)
alter table service_requests
  add column if not exists requested_by text not null default 'client' check (requested_by in ('client','staff','tenant')),
  add column if not exists requester_name text,
  add column if not exists requester_email text,
  add column if not exists requester_phone text;

-- The MLS-generated search link for a buy or rent file (never changes; shared with the client). (Applied live as files_search_link.)
alter table files add column if not exists search_link text, add column if not exists search_link_shared_at timestamptz;

-- When we asked for text permission (a Yes or a No), so the question is only ever asked once. (Applied live as profiles_sms_asked.)
alter table profiles add column if not exists sms_asked_at timestamptz;
update profiles set sms_asked_at = coalesce(sms_consent_at, now()) where phone is not null and sms_asked_at is null;
