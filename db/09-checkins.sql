-- 90-day check-ins for every open file.
alter table files add column if not exists next_checkin_at timestamptz default (now() + interval '90 days');
alter table files add column if not exists last_checkin_at timestamptz;
alter table files add column if not exists last_checkin_status text;
alter table files add column if not exists last_checkin_note text;
create index if not exists files_checkin_due_idx on files (next_checkin_at) where status = 'active';
