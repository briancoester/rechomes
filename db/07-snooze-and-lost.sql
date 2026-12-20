-- Lost files and 90-day snooze. Applied via the Supabase connector.
alter table files add column if not exists snoozed_until timestamptz;
alter table files add column if not exists snoozed_at timestamptz;
alter table files add column if not exists lost_at timestamptz;
alter table files add column if not exists lost_reason text;
alter table files add column if not exists reengaged_at timestamptz;
create index if not exists files_snooze_due_idx on files (snoozed_until) where status = 'dormant';
