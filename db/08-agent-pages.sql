-- Public agent pages (my.rec.homes/agent/<slug>) and who referred each client.
alter table profiles add column if not exists slug text;
alter table profiles add column if not exists public_profile boolean not null default false;
alter table profiles add column if not exists tagline text;
alter table profiles add column if not exists bio text;
alter table profiles add column if not exists photo_path text;
alter table profiles add column if not exists brokerage text;
alter table profiles add column if not exists service_areas text[] not null default '{}';
alter table profiles add column if not exists specialties text[] not null default '{}';
alter table profiles add column if not exists languages text[] not null default '{}';
alter table profiles add column if not exists years_experience int;
alter table profiles add column if not exists public_phone text;
alter table profiles add column if not exists public_email text;
alter table profiles add column if not exists social jsonb not null default '{}'::jsonb;
alter table profiles add column if not exists referred_by uuid references profiles(id) on delete set null;
create unique index if not exists profiles_slug_key on profiles (lower(slug)) where slug is not null;
create index if not exists profiles_public_idx on profiles (public_profile) where public_profile;

-- Nobody can change a role, active flag or referral from a browser unless they are an admin.
create or replace function guard_profile_privileges() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_owner_admin() and
     (new.role is distinct from old.role or new.active is distinct from old.active
      or new.invited_by is distinct from old.invited_by or new.id is distinct from old.id
      or new.referred_by is distinct from old.referred_by) then
    raise exception 'Only an admin can change roles';
  end if;
  return new;
end $$;

-- Public bucket for agent headshots. Files are written only by the server.
insert into storage.buckets (id, name, public) values ('agent-photos', 'agent-photos', true)
on conflict (id) do update set public = true;
