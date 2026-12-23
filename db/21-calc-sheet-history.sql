-- Every save of a net sheet / acquisition sheet is logged as a permanent, time-stamped version.
-- Versions can be added and read but never edited or removed. Deleting a sheet only hides it; its history stays.
alter table calc_sheets add column if not exists deleted_at timestamptz;

create table if not exists calc_sheet_versions (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null references calc_sheets(id) on delete cascade,
  file_id uuid not null references files(id) on delete cascade,
  kind text not null check (kind in ('buyer','seller')),
  version_no int not null,
  name text not null,
  inputs jsonb not null default '{}',
  summary jsonb not null default '{}',
  note text,
  saved_by uuid references profiles(id),
  saved_by_name text,
  saved_at timestamptz not null default now(),
  unique (sheet_id, version_no)
);
create index if not exists calc_sheet_versions_file on calc_sheet_versions (file_id, saved_at desc);
alter table calc_sheet_versions enable row level security;
create policy calc_sheet_versions_read on calc_sheet_versions for select using (can_see_file(file_id));
create policy calc_sheet_versions_add on calc_sheet_versions for insert with check (can_see_file(file_id));

-- Sheets saved before history existed become version 1.
insert into calc_sheet_versions (sheet_id, file_id, kind, version_no, name, inputs, summary, saved_by, saved_at)
select s.id, s.file_id, s.kind, 1, s.name, s.inputs, s.summary, coalesce(s.updated_by, s.created_by), s.updated_at
from calc_sheets s where not exists (select 1 from calc_sheet_versions v where v.sheet_id = s.id);
