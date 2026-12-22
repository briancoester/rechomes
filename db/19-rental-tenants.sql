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
