-- Office staff (a client coordinator) can be assigned to a file like an agent or loan officer.
alter table assignments drop constraint assignments_role_check;
alter table assignments add constraint assignments_role_check
  check (role = any (array['agent','loan_officer','staff','title','inspector','other']));
