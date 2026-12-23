-- Saved Seller Net Sheets and Buyer Acquisition Sheets. (Applied live as calc_sheets.)
-- Anyone who can see the file (client, collaborators, assigned team, office) can read and write them.
create table if not exists calc_sheets (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  kind text not null check (kind in ('buyer','seller')),
  name text not null default 'Estimate',
  inputs jsonb not null default '{}',
  summary jsonb not null default '{}',
  created_by uuid references profiles(id),
  updated_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists calc_sheets_file on calc_sheets (file_id, kind, updated_at desc);
alter table calc_sheets enable row level security;
create policy calc_sheet_access on calc_sheets for all using (can_see_file(file_id)) with check (can_see_file(file_id));
