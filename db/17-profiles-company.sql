-- Loan officers and agents can carry the company they work for (lender, brokerage).
alter table profiles add column if not exists company text;
