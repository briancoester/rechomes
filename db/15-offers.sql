-- Offers received on a listing: a long-term log, separate from general documents.
create table if not exists offers (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  received_on date not null default current_date,
  buyer_name text,
  buyer_agent text,
  amount numeric(14,2) not null,
  financing text,
  emd numeric(14,2),
  emd_due_days int,
  closing_date date,
  inspection_days int,
  financing_days int,
  appraisal_contingency boolean,
  sale_contingency boolean,
  seller_concessions numeric(14,2),
  expires_at timestamptz,
  status text not null default 'received' check (status in ('received','countered','accepted','rejected','withdrawn','expired')),
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists offers_file_idx on offers (file_id, received_on desc);
alter table offers enable row level security;
create policy offers_access on offers for all using (can_see_file(file_id)) with check (can_see_file(file_id));
alter table documents add column if not exists offer_id uuid references offers(id) on delete set null;
create index if not exists documents_offer_idx on documents (offer_id);

-- Offers are staff-only at the database level (internal notes stay internal). Sellers see a
-- safe summary through the server, and by email.
drop policy if exists offers_access on offers;
create policy offers_staff_read on offers for select using (is_staff() and can_see_file(file_id));
create policy offers_staff_write on offers for all using (is_staff() and can_see_file(file_id)) with check (is_staff() and can_see_file(file_id));
alter table offers add column if not exists client_emailed_at timestamptz;
