-- Applied to the live database 2026-12-19.
-- A client creating a file reads the new row back (INSERT ... RETURNING). can_see_file()
-- can't see a row that is still being inserted, so owners read their own rows directly.
drop policy if exists files_owner_read on files;
create policy files_owner_read on files for select using (owner_id = auth.uid());
