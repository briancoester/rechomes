-- Education email series: progress per file, and a way for people to opt out.
alter table files add column if not exists drip_step int not null default 0;
alter table files add column if not exists drip_last_at timestamptz;
alter table profiles add column if not exists drip_opt_out boolean not null default false;
create index if not exists files_drip_idx on files (status, drip_step) where status = 'active';

-- Files that already exist join the series at the right place for their age, so nobody gets a year of backlog.
update files set
  drip_step = (select count(*) from unnest(array[1,3,5,7,14,21,34,55,89,144,233,377]) d
               where d - 1 < extract(day from now() - created_at)),
  drip_last_at = case when now() - created_at > interval '1 day' then now() else null end
where drip_last_at is null and drip_step = 0 and created_at < now() - interval '1 hour';
