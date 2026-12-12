-- AYUOB OS — timestamps, derived values and consistent progress calculation.

-- ------------------------------------------------------------------ updated_at
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_updated_at on public.profiles;
create trigger trg_updated_at before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.projects;
create trigger trg_updated_at before update on public.projects for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.project_milestones;
create trigger trg_updated_at before update on public.project_milestones for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.tasks;
create trigger trg_updated_at before update on public.tasks for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.subtasks;
create trigger trg_updated_at before update on public.subtasks for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.calendar_events;
create trigger trg_updated_at before update on public.calendar_events for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.goals;
create trigger trg_updated_at before update on public.goals for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.goal_milestones;
create trigger trg_updated_at before update on public.goal_milestones for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.learning_paths;
create trigger trg_updated_at before update on public.learning_paths for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.courses;
create trigger trg_updated_at before update on public.courses for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.learning_sessions;
create trigger trg_updated_at before update on public.learning_sessions for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.skills;
create trigger trg_updated_at before update on public.skills for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.research_projects;
create trigger trg_updated_at before update on public.research_projects for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.research_papers;
create trigger trg_updated_at before update on public.research_papers for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.research_experiments;
create trigger trg_updated_at before update on public.research_experiments for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.notes;
create trigger trg_updated_at before update on public.notes for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.focus_sessions;
create trigger trg_updated_at before update on public.focus_sessions for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.clients;
create trigger trg_updated_at before update on public.clients for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.business_transactions;
create trigger trg_updated_at before update on public.business_transactions for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.achievements;
create trigger trg_updated_at before update on public.achievements for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at on public.user_settings;
create trigger trg_updated_at before update on public.user_settings for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------ completion timestamps
create or replace function public.set_completed_at() returns trigger
language plpgsql as $$
begin
  if new.status::text = 'Completed' then
    new.completed_at := coalesce(new.completed_at, now());
  else
    new.completed_at := null;
  end if;
  return new;
end $$;

drop trigger if exists trg_task_completed_at on public.tasks;
create trigger trg_task_completed_at before insert or update of status on public.tasks for each row execute function public.set_completed_at();
drop trigger if exists trg_goal_completed_at on public.goals;
create trigger trg_goal_completed_at before insert or update of status on public.goals for each row execute function public.set_completed_at();
drop trigger if exists trg_project_completed_at on public.projects;
create trigger trg_project_completed_at before insert or update of status on public.projects for each row execute function public.set_completed_at();

create or replace function public.set_flag_completed_at() returns trigger
language plpgsql as $$
begin
  if new.completed then new.completed_at := coalesce(new.completed_at, now());
  else new.completed_at := null; end if;
  return new;
end $$;

drop trigger if exists trg_milestone_completed_at on public.project_milestones;
create trigger trg_milestone_completed_at before insert or update of completed on public.project_milestones for each row execute function public.set_flag_completed_at();
drop trigger if exists trg_goal_milestone_completed_at on public.goal_milestones;
create trigger trg_goal_milestone_completed_at before insert or update of completed on public.goal_milestones for each row execute function public.set_flag_completed_at();
drop trigger if exists trg_subtask_completed_at on public.subtasks;
create trigger trg_subtask_completed_at before insert or update of completed on public.subtasks for each row execute function public.set_flag_completed_at();

-- ------------------------------------------------------------------ progress
-- Defined method (never fake data):
--   auto_tasks      = completed tasks / (all tasks except Cancelled) * 100
--   auto_milestones = completed milestones / all milestones * 100
--   manual          = the owner's explicitly stored value; auto triggers skip it.
create or replace function public.recalc_project_progress(p_project_id uuid) returns void
language plpgsql as $$
declare
  v_mode public.progress_mode;
  v_total integer;
  v_done integer;
  v_pct numeric(5,2);
begin
  select progress_mode into v_mode from public.projects where id = p_project_id;
  if v_mode is null or v_mode = 'manual' then return; end if;

  if v_mode = 'auto_tasks' then
    select count(*), count(*) filter (where status = 'Completed')
      into v_total, v_done
      from public.tasks where project_id = p_project_id and status <> 'Cancelled';
  else
    select count(*), count(*) filter (where completed)
      into v_total, v_done
      from public.project_milestones where project_id = p_project_id;
  end if;

  v_pct := case when v_total = 0 then 0 else round(v_done::numeric * 100 / v_total, 2) end;
  update public.projects set progress = v_pct where id = p_project_id;
end $$;

create or replace function public.trg_task_progress() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform public.recalc_project_progress(new.project_id);
  elsif tg_op = 'DELETE' then
    perform public.recalc_project_progress(old.project_id);
  else
    perform public.recalc_project_progress(new.project_id);
    if old.project_id is distinct from new.project_id then
      perform public.recalc_project_progress(old.project_id);
    end if;
  end if;
  return null;
end $$;

drop trigger if exists trg_task_progress on public.tasks;
create trigger trg_task_progress after insert or update of status, project_id or delete on public.tasks
  for each row execute function public.trg_task_progress();

create or replace function public.trg_milestone_progress() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform public.recalc_project_progress(new.project_id);
  elsif tg_op = 'DELETE' then
    perform public.recalc_project_progress(old.project_id);
  else
    perform public.recalc_project_progress(new.project_id);
    if old.project_id is distinct from new.project_id then
      perform public.recalc_project_progress(old.project_id);
    end if;
  end if;
  return null;
end $$;

drop trigger if exists trg_milestone_progress on public.project_milestones;
create trigger trg_milestone_progress after insert or update of completed, project_id or delete on public.project_milestones
  for each row execute function public.trg_milestone_progress();

-- Switching an auto mode immediately recomputes; switching to manual preserves
-- the last value as the owner's explicit setting (no mixed/inconsistent state).
create or replace function public.trg_project_mode_change() returns trigger language plpgsql as $$
begin
  if new.progress_mode is distinct from old.progress_mode and new.progress_mode <> 'manual' then
    perform public.recalc_project_progress(new.id);
  end if;
  return null;
end $$;

drop trigger if exists trg_project_mode_change on public.projects;
create trigger trg_project_mode_change after update of progress_mode on public.projects
  for each row execute function public.trg_project_mode_change();

-- Goal progress is derived from milestones when the goal has them; otherwise
-- the owner's explicit progress value is retained.
create or replace function public.recalc_goal_progress(p_goal_id uuid) returns void
language plpgsql as $$
declare v_total integer; v_done integer; v_pct numeric(5,2);
begin
  select count(*), count(*) filter (where completed) into v_total, v_done
    from public.goal_milestones where goal_id = p_goal_id;
  if v_total = 0 then return; end if;
  v_pct := round(v_done::numeric * 100 / v_total, 2);
  update public.goals set progress = v_pct where id = p_goal_id;
end $$;

create or replace function public.trg_goal_milestone_progress() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then perform public.recalc_goal_progress(old.goal_id);
  else perform public.recalc_goal_progress(new.goal_id); end if;
  return null;
end $$;

drop trigger if exists trg_goal_milestone_progress on public.goal_milestones;
create trigger trg_goal_milestone_progress after insert or update of completed or delete on public.goal_milestones
  for each row execute function public.trg_goal_milestone_progress();

-- ------------------------------------------------------------------ new user bootstrap
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', 'AYUOB OS Owner'))
  on conflict (user_id) do nothing;

  insert into public.user_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;

  insert into public.notifications (user_id, type, title, message)
  values (new.id, 'system', 'Welcome to AYUOB OS', 'Build. Track. Grow. Your private workspace is ready.')
  on conflict do nothing;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
