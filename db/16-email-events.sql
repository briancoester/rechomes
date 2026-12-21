-- Every delivery event Resend reports for an email (delivered, opened, clicked, bounced...).
create table if not exists email_events (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null,
  type text not null,
  occurred_at timestamptz not null default now(),
  detail jsonb,
  unique (provider_id, type)
);
create index if not exists email_events_provider_idx on email_events (provider_id);
alter table email_events enable row level security;   -- no policies: only the server's service key reads or writes
