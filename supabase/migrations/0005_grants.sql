-- AYUOB OS — restore the standard Supabase API grants.
-- Supabase normally applies these automatically to tables created by the
-- `postgres` role. If migrations were applied through another role, the
-- anon/authenticated/service_role roles end up with no privileges and every
-- API request fails with "permission denied for table ...". Safe to re-run.

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;

alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on routines to anon, authenticated, service_role;

-- Defense in depth: RLS must stay enabled on every public table. Access is
-- still governed by the owner policies in 0004_row_level_security.sql.
do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
