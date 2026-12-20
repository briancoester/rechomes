-- Applied to the live database 2026-12-19. Phase 2: email notifications.
alter table profiles add column if not exists welcomed_at timestamptz;
alter table profiles add column if not exists notify_email boolean not null default true;
update profiles set welcomed_at = now() where welcomed_at is null;

create table if not exists email_log (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind       text not null,
  file_id    uuid references files(id) on delete set null,
  recipient  text not null,
  subject    text,
  status     text not null default 'sent' check (status in ('sent','logged','failed'))
);
create index if not exists email_log_recent on email_log (kind, recipient, file_id, created_at desc);
alter table email_log enable row level security;
drop policy if exists email_log_admin_read on email_log;
create policy email_log_admin_read on email_log for select using (is_admin());
