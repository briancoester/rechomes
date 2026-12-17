-- Run AFTER db/schema.sql.
-- Turns a Google (or email) sign-in into a row in your internal database, automatically.

-- ---------- file numbers: REC-0001, REC-0002 ... ----------
create sequence if not exists file_number_seq start 1;

create or replace function set_file_number() returns trigger
language plpgsql as $$
begin
  if new.file_number is null then
    new.file_number := 'REC-' || lpad(nextval('file_number_seq')::text, 4, '0');
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists files_number on files;
create trigger files_number before insert on files
  for each row execute function set_file_number();

create or replace function touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;

drop trigger if exists files_touch on files;
create trigger files_touch before update on files
  for each row execute function touch_updated_at();

-- ---------- auth.users -> profiles ----------
-- Fires for every sign-up method. Google supplies full_name/name and email;
-- email sign-ups supply whatever was passed in options.data at signUp time.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  full_name text := coalesce(new.raw_user_meta_data->>'full_name',
                             new.raw_user_meta_data->>'name', '');
begin
  insert into profiles (id, first_name, last_name, email, phone, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'first_name',''), nullif(split_part(full_name,' ',1),''), 'Friend'),
    coalesce(nullif(new.raw_user_meta_data->>'last_name',''),
             nullif(substring(full_name from position(' ' in full_name) + 1), full_name)),
    new.email,
    new.raw_user_meta_data->>'phone',
    'client'
  )
  on conflict (id) do nothing;

  insert into events (profile_id, actor_kind, type, payload)
  values (new.id, 'system', 'account.created',
          jsonb_build_object('provider', new.raw_app_meta_data->>'provider'));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------- writes the client is allowed to make ----------
-- Clients may create their own files and write their own messages. They may never
-- write events (append-only, server-authored) or change an assignment or report.
create policy files_insert_own on files
  for insert with check (owner_id = auth.uid());

create policy msg_insert on messages
  for insert with check (can_see_file(file_id) and author_kind in ('client','professional'));

create policy doc_insert on documents
  for insert with check (can_see_file(file_id));

create policy task_update on tasks
  for update using (can_see_file(file_id));

-- events: no client insert policy on purpose. The server writes them with the
-- service-role key so an event log cannot be forged from a browser.

-- ---------- private document storage ----------
-- Bucket is private. Object path is always <file_id>/<uuid>-<filename>, so the
-- first path segment is the file id and can be checked against can_see_file().
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

create policy "documents read" on storage.objects for select
  using (bucket_id = 'documents' and can_see_file(((storage.foldername(name))[1])::uuid));

create policy "documents write" on storage.objects for insert
  with check (bucket_id = 'documents' and can_see_file(((storage.foldername(name))[1])::uuid));
