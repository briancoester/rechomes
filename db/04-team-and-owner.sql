-- Run AFTER 01-03. Safe to run more than once.
--
-- 1. FIXES a bug in schema.sql: the "own_profile" policy read the profiles table from inside
--    the profiles table's own access rule. Postgres refuses that ("infinite recursion detected in
--    policy for relation profiles"), so EVERY profile lookup failed — which is why signed-in
--    admins were treated as clients. It also let any user edit their own role.
-- 2. Owner admin: the one owner email is set here, in the database. Whoever signs in with it is
--    an admin automatically. After that, the owner adds admins / staff / agents from the portal.
-- 3. Staff profile fields + an "active" switch, so someone who leaves can be turned off.
-- 4. Locks down tables that had no row-level security at all (properties, assignments,
--    ai_actions, framework_versions).

-- ---------- staff profile fields ----------
alter table profiles add column if not exists title          text;
alter table profiles add column if not exists license_number text;
alter table profiles add column if not exists active         boolean not null default true;
alter table profiles add column if not exists invited_by     uuid references profiles(id);

-- ---------- owner email lives in the database ----------
create table if not exists app_settings (key text primary key, value text not null);
alter table app_settings enable row level security;   -- no policies: only the server can read it
insert into app_settings (key, value) values ('owner_email', 'brian@rec.homes')
  on conflict (key) do update set value = excluded.value;

-- ---------- role helpers (security definer = they read profiles without tripping RLS) ----------
create or replace function my_role() returns text
language sql stable security definer set search_path = public as $$
  select case when active then role else 'client' end from profiles where id = auth.uid();
$$;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(my_role() in ('staff','admin','agent','loan_officer'), false);
$$;

create or replace function is_admin() returns boolean       -- office: staff + admin
language sql stable security definer set search_path = public as $$
  select coalesce(my_role() in ('staff','admin'), false);
$$;

create or replace function is_owner_admin() returns boolean -- may manage the team
language sql stable security definer set search_path = public as $$
  select coalesce(my_role() = 'admin', false);
$$;

create or replace function can_see_file(f uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from files where id = f and owner_id = auth.uid())
      or exists (select 1 from collaborators where file_id = f and profile_id = auth.uid() and accepted_at is not null)
      or (coalesce(my_role() in ('agent','loan_officer','staff','admin'), false)
          and exists (select 1 from assignments where file_id = f and professional_id = auth.uid() and released_at is null))
      or coalesce(my_role() in ('staff','admin'), false);
$$;

-- ---------- profiles: replace the recursive policy ----------
drop policy if exists own_profile on profiles;
drop policy if exists profiles_self_read on profiles;
drop policy if exists profiles_self_update on profiles;
drop policy if exists profiles_staff_read on profiles;
drop policy if exists profiles_file_read on profiles;

create policy profiles_self_read   on profiles for select using (id = auth.uid());
create policy profiles_self_update on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_staff_read  on profiles for select using (is_admin());
-- An agent can read the people on the files they can see (client name, co-professionals).
create policy profiles_file_read   on profiles for select using (
  exists (select 1 from files f where f.owner_id = profiles.id and can_see_file(f.id))
  or exists (select 1 from assignments a where a.professional_id = profiles.id and can_see_file(a.file_id))
);

-- Nobody can change a role or active flag from a browser unless they are an admin.
-- (The server's service key has no auth.uid(), so it passes through.)
create or replace function guard_profile_privileges() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_owner_admin() and
     (new.role is distinct from old.role or new.active is distinct from old.active
      or new.invited_by is distinct from old.invited_by or new.id is distinct from old.id) then
    raise exception 'Only an admin can change roles';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on profiles;
create trigger profiles_guard before update on profiles
  for each row execute function guard_profile_privileges();

-- ---------- owner becomes admin automatically ----------
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  full_name text := coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '');
  owner text := (select lower(value) from app_settings where key = 'owner_email');
begin
  insert into profiles (id, first_name, last_name, email, phone, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'first_name',''), nullif(split_part(full_name,' ',1),''), 'Friend'),
    coalesce(nullif(new.raw_user_meta_data->>'last_name',''),
             nullif(substring(full_name from position(' ' in full_name) + 1), full_name)),
    new.email,
    new.raw_user_meta_data->>'phone',
    case when lower(new.email) = owner then 'admin' else 'client' end
  )
  on conflict (id) do nothing;

  insert into events (profile_id, actor_kind, type, payload)
  values (new.id, 'system', 'account.created',
          jsonb_build_object('provider', new.raw_app_meta_data->>'provider'));
  return new;
end $$;

-- Anyone who already signed in before the profiles table existed gets a profile now.
insert into profiles (id, first_name, email, role)
select u.id,
       coalesce(nullif(u.raw_user_meta_data->>'first_name',''),
                nullif(split_part(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name',''),' ',1),''),
                'Friend'),
       u.email, 'client'
from auth.users u
where not exists (select 1 from profiles p where p.id = u.id);

update profiles set role = 'admin', active = true
where lower(email) = (select lower(value) from app_settings where key = 'owner_email');

-- ---------- tables that had no row-level security ----------
alter table properties         enable row level security;
alter table assignments        enable row level security;
alter table ai_actions         enable row level security;
alter table framework_versions enable row level security;

drop policy if exists properties_read    on properties;
drop policy if exists properties_staff   on properties;
drop policy if exists assignments_read   on assignments;
drop policy if exists assign_staff       on assignments;
drop policy if exists ai_actions_staff   on ai_actions;
drop policy if exists fw_versions_staff  on framework_versions;

create policy properties_read   on properties  for select using (
  exists (select 1 from files f where f.property_id = properties.id and can_see_file(f.id)));
create policy properties_staff  on properties  for all using (is_admin()) with check (is_admin());
create policy assignments_read  on assignments for select using (can_see_file(file_id));
create policy assign_staff      on assignments for all using (is_admin()) with check (is_admin());
create policy ai_actions_staff  on ai_actions  for all using (is_admin()) with check (is_admin());
create policy fw_versions_staff on framework_versions for all using (is_admin()) with check (is_admin());
