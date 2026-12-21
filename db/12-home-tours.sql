-- Home tour scheduling: biweekly invite to buyers, and the blocks of time they ask for.
alter table files add column if not exists tour_invited_at timestamptz;

create table if not exists tour_blocks (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references files(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  day date not null,
  part text not null check (part in ('morning','afternoon','evening','all_day')),
  note text,
  status text not null default 'requested' check (status in ('requested','confirmed','declined','cancelled')),
  confirmed_by uuid references profiles(id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists tour_blocks_slot on tour_blocks (file_id, day, part) where status in ('requested','confirmed');
create index if not exists tour_blocks_file_idx on tour_blocks (file_id, day);
alter table tour_blocks enable row level security;

-- Reads only. Every write goes through the server, which checks who is asking.
drop policy if exists tour_blocks_read on tour_blocks;
create policy tour_blocks_read on tour_blocks for select using (
  owner_id = auth.uid()
  or can_see_file(file_id)
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','admin') and active)
);
