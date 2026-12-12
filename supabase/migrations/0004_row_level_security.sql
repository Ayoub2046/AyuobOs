-- AYUOB OS — Row Level Security.
-- Every user-owned table is protected by user_id derived from auth.uid().
-- Anonymous users have no policies at all; the service role (API only) may
-- bypass RLS, but always scopes queries to the verified JWT's user id.

do $$
declare t text;
begin
  for t in
    select unnest(array[
      'profiles','projects','project_milestones','tasks','subtasks','task_tags',
      'calendar_events','goals','goal_milestones','learning_paths','courses',
      'learning_sessions','skills','research_projects','research_papers',
      'research_experiments','notes','note_tags','focus_sessions','clients',
      'business_transactions','achievements','notifications','user_settings','activity_logs'
    ])
  loop
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists owner_select on public.%I', t);
    execute format('create policy owner_select on public.%I for select to authenticated using (auth.uid() = user_id)', t);

    execute format('drop policy if exists owner_insert on public.%I', t);
    execute format('create policy owner_insert on public.%I for insert to authenticated with check (auth.uid() = user_id)', t);

    execute format('drop policy if exists owner_update on public.%I', t);
    execute format('create policy owner_update on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);

    execute format('drop policy if exists owner_delete on public.%I', t);
    execute format('create policy owner_delete on public.%I for delete to authenticated using (auth.uid() = user_id)', t);
  end loop;
end $$;

-- Storage bucket for private user uploads (avatars, project images, documents).
-- Files are stored under <user_id>/... and guarded by the policy below.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ayuob-files', 'ayuob-files', false, 5242880,
        array['image/jpeg','image/png','image/webp','image/svg+xml','application/pdf','text/plain','text/markdown'])
on conflict (id) do nothing;

drop policy if exists "owner folder access" on storage.objects;
create policy "owner folder access" on storage.objects for all to authenticated
using (
  bucket_id = 'ayuob-files'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'ayuob-files'
  and (storage.foldername(name))[1] = auth.uid()::text
);
