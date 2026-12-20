-- One-tap service requests from clients (paint, cleanout, repairs, turnover, lender, title, rental help).
create table if not exists service_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  file_id uuid references files(id) on delete cascade,
  service text not null,
  note text,
  status text not null default 'new' check (status in ('new','quoted','accepted','scheduled','done','declined','cancelled')),
  quote_amount numeric(12,2),
  quote_note text,
  quoted_at timestamptz,
  quoted_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_requests_open_idx on service_requests (status, created_at desc);
create index if not exists service_requests_file_idx on service_requests (file_id);
create index if not exists service_requests_owner_idx on service_requests (owner_id);
alter table service_requests enable row level security;

-- Reads only. Every write goes through the server, which checks who is asking.
drop policy if exists service_requests_read on service_requests;
create policy service_requests_read on service_requests for select using (
  owner_id = auth.uid()
  or (file_id is not null and can_see_file(file_id))
  or exists (select 1 from profiles where id = auth.uid() and role in ('staff','admin') and active)
);
