import { z } from 'zod';

const uuid = z.string().uuid();
const date = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date');
const nullableDate = date.nullable().optional();
const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => text(max).nullable().optional();

export const priority = z.enum(['Low', 'Medium', 'High', 'Critical']);
export const projectStatus = z.enum(['Idea', 'Planning', 'In Progress', 'On Hold', 'In Review', 'Completed', 'Archived']);
export const taskStatus = z.enum(['To Do', 'In Progress', 'Review', 'Completed', 'Cancelled']);
export const progressMode = z.enum(['manual', 'auto_tasks', 'auto_milestones']);

export const projectCreate = z.object({
  name: text(200),
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens').max(120).optional(),
  description: optionalText(10000),
  category: z.string().trim().max(80).default('General'),
  status: projectStatus.default('Idea'),
  priority: priority.default('Medium'),
  progress: z.number().min(0).max(100).default(0),
  progress_mode: progressMode.default('auto_tasks'),
  start_date: nullableDate,
  deadline: nullableDate,
  repository_url: optionalText(500),
  deployment_url: optionalText(500),
  documentation_url: optionalText(500),
  project_image: optionalText(500),
  technologies: z.array(z.string().max(80)).default([]),
  notes: optionalText(20000),
});

export const projectUpdate = projectCreate.partial();

export const milestoneCreate = z.object({
  project_id: uuid,
  title: text(200),
  description: optionalText(5000),
  due_date: nullableDate,
  completed: z.boolean().default(false),
});
export const milestoneUpdate = milestoneCreate.omit({ project_id: true }).partial();

export const taskCreate = z.object({
  project_id: uuid.nullable().optional(),
  title: text(300),
  description: optionalText(10000),
  status: taskStatus.default('To Do'),
  priority: priority.default('Medium'),
  category: z.string().trim().max(80).default('General'),
  start_date: nullableDate,
  due_date: nullableDate,
  estimated_minutes: z.number().int().min(0).default(0),
  actual_minutes: z.number().int().min(0).default(0),
  tags: z.array(z.string().trim().min(1).max(40)).default([]),
  subtasks: z.array(z.object({ title: text(200) })).default([]),
});
export const taskUpdate = z.object({
  project_id: uuid.nullable().optional(),
  title: text(300).optional(),
  description: optionalText(10000),
  status: taskStatus.optional(),
  priority: priority.optional(),
  category: z.string().trim().max(80).optional(),
  start_date: nullableDate,
  due_date: nullableDate,
  estimated_minutes: z.number().int().min(0).optional(),
  actual_minutes: z.number().int().min(0).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).optional(),
});

export const subtaskCreate = z.object({ task_id: uuid, title: text(200), completed: z.boolean().default(false) });
export const subtaskUpdate = z.object({ title: text(200).optional(), completed: z.boolean().optional() });
export const tagCreate = z.object({ tag: z.string().trim().min(1).max(40) });

export const eventType = z.enum(['Personal', 'Academic', 'Business', 'Project deadline', 'Meeting', 'Learning', 'Research']);
export const calendarCreate = z.object({
  title: text(200),
  description: optionalText(5000),
  type: eventType.default('Personal'),
  start_at: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid start'),
  end_at: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid end').nullable().optional(),
  all_day: z.boolean().default(false),
  location: optionalText(300),
  project_id: uuid.nullable().optional(),
  task_id: uuid.nullable().optional(),
  color: optionalText(20),
});
export const calendarUpdate = calendarCreate.partial();

export const goalCategory = z.enum(['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Annual', 'Five-Year Vision']);
export const goalStatus = z.enum(['Not Started', 'In Progress', 'Completed', 'Paused', 'Cancelled']);
export const goalCreate = z.object({
  title: text(200),
  description: optionalText(10000),
  category: goalCategory.default('Weekly'),
  target_date: nullableDate,
  status: goalStatus.default('Not Started'),
  progress: z.number().min(0).max(100).default(0),
  success_criteria: optionalText(10000),
  measurable: z.boolean().default(false),
  target_value: z.number().nullable().optional(),
  current_value: z.number().default(0),
  unit: optionalText(30),
});
export const goalUpdate = goalCreate.partial();
export const goalMilestoneCreate = z.object({ goal_id: uuid, title: text(200), due_date: nullableDate, completed: z.boolean().default(false) });
export const goalMilestoneUpdate = z.object({ title: text(200).optional(), due_date: nullableDate, completed: z.boolean().optional() });

export const learningPathCreate = z.object({
  title: text(200), description: optionalText(5000), category: z.string().max(80).default('Software Engineering'),
  status: z.string().max(50).default('Not Started'), progress: z.number().min(0).max(100).default(0), target_date: nullableDate,
});
export const courseCreate = z.object({
  learning_path_id: uuid.nullable().optional(), title: text(200), provider: optionalText(200),
  category: z.string().max(80).default('Software Engineering'), description: optionalText(5000), url: optionalText(500),
  status: z.string().max(50).default('Not Started'), progress: z.number().min(0).max(100).default(0),
  hours_total: z.number().min(0).default(0), hours_completed: z.number().min(0).default(0),
  certificate_url: optionalText(500), certificate_name: optionalText(200), started_at: nullableDate, completed_at: nullableDate,
});
export const sessionCreate = z.object({
  learning_path_id: uuid.nullable().optional(), course_id: uuid.nullable().optional(), title: text(200),
  session_date: date.default(new Date().toISOString().slice(0, 10)), duration_minutes: z.number().int().positive().max(1440),
  notes: optionalText(10000), resource_url: optionalText(500),
});
export const skillCreate = z.object({
  name: text(100), category: z.string().max(80).default('Software Engineering'),
  level: z.number().int().min(0).max(100).default(0), target_level: z.number().int().min(0).max(100).default(100),
  notes: optionalText(5000), last_assessed_at: nullableDate,
});
export const patchSchema = z.object({}).passthrough();

export const researchProjectCreate = z.object({
  title: text(300), description: optionalText(20000), research_questions: z.array(z.string().max(1000)).default([]),
  hypothesis: optionalText(10000), literature_review: optionalText(30000), datasets: z.array(z.string().max(300)).default([]),
  status: z.string().max(50).default('Idea'), start_date: nullableDate, target_date: nullableDate,
});
export const paperCreate = z.object({
  research_project_id: uuid.nullable().optional(), title: text(300), authors: optionalText(500), journal: optionalText(300),
  doi: optionalText(200), publication_date: nullableDate, abstract: optionalText(30000), document_url: optionalText(500),
  status: z.enum(['Idea', 'Drafting', 'In Progress', 'Submitted', 'Under Review', 'Published']).default('Idea'),
});
export const experimentCreate = z.object({
  research_project_id: uuid, title: text(200), hypothesis: optionalText(10000), method: optionalText(20000),
  results: optionalText(20000), status: z.string().max(50).default('Planned'), run_at: nullableDate,
});

export const noteCategory = z.enum(['Personal', 'Technical', 'Academic', 'Research', 'Business', 'Meeting', 'Ideas']);
export const noteCreate = z.object({
  title: text(300), content: z.string().max(200000).default(''), category: noteCategory.default('Personal'),
  pinned: z.boolean().default(false), archived: z.boolean().default(false),
  project_id: uuid.nullable().optional(), task_id: uuid.nullable().optional(), tags: z.array(z.string().max(40)).default([]),
});
export const noteUpdate = noteCreate.partial();

export const focusCreate = z.object({
  project_id: uuid.nullable().optional(), task_id: uuid.nullable().optional(),
  session_type: z.enum(['focus', 'short_break', 'long_break', 'custom']).default('focus'),
  duration_minutes: z.number().int().positive().max(480), started_at: z.string().optional(),
  ended_at: z.string().nullable().optional(), completed: z.boolean().default(true), notes: optionalText(5000),
});
export const focusUpdate = z.object({
  project_id: uuid.nullable().optional(), task_id: uuid.nullable().optional(),
  session_type: z.enum(['focus', 'short_break', 'long_break', 'custom']).optional(),
  duration_minutes: z.number().int().positive().max(480).optional(), ended_at: z.string().nullable().optional(),
  completed: z.boolean().optional(), notes: optionalText(5000),
});

export const clientCreate = z.object({
  name: text(200), email: z.string().email().nullable().optional(), phone: optionalText(50),
  company: optionalText(200), status: z.string().max(50).default('Active'), notes: optionalText(10000),
});
export const transactionCreate = z.object({
  type: z.enum(['revenue', 'expense']), category: z.string().max(80).default('General'),
  description: optionalText(5000), amount: z.number().min(0), currency: z.string().length(3).default('USD'),
  transaction_date: date.default(new Date().toISOString().slice(0, 10)),
  project_id: uuid.nullable().optional(), client_id: uuid.nullable().optional(),
});

export const achievementCreate = z.object({
  title: text(200), description: optionalText(10000),
  category: z.string().max(80).default('Personal Achievements'), earned_at: z.string().optional(),
});

export const notificationUpdate = z.object({ read: z.boolean().optional() });
export const notificationCreate = z.object({
  type: z.enum(['task_reminder', 'overdue', 'upcoming_deadline', 'project_milestone', 'goal_reminder', 'system']).default('system'),
  title: text(200), message: optionalText(2000), link: optionalText(500),
});

export const profileUpdate = z.object({
  full_name: text(200).optional(), professional_identity: optionalText(300), company: optionalText(200),
  academic_institution: optionalText(200), interests: z.array(z.string().max(100)).optional(),
  programming_languages: z.array(z.string().max(100)).optional(), long_term_vision: optionalText(2000),
  daily_available_minutes: z.number().int().min(0).max(1440).optional(),
  avatar_url: optionalText(500), phone: optionalText(50), location: optionalText(200), bio: optionalText(5000),
});

export const uiPreferencesSchema = z.object({
  accent_color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/, 'Invalid hex color').optional(),
  density: z.enum(['compact', 'comfortable', 'spacious']).optional(),
  sidebar_collapsed: z.boolean().optional(),
  starred_projects: z.array(uuid).max(500).optional(),
  learning_track: z.enum(['tech', 'health_science', 'agricultural_science']).optional(),
  login_background_url: z.string().trim().max(1000).nullable().optional(),
  login_background_path: z.string().trim().max(500).nullable().optional(),
  business_logo: z.string().trim().max(1000).refine(
    (v) => v === '' || /^https?:\/\//i.test(v) || v.startsWith('/') || (!v.includes('..') && !/^[a-z][a-z0-9+.-]*:/i.test(v)),
    'Enter a valid http(s) image URL or uploaded image path',
  ).nullable().optional(),
  reminder_interval_minutes: z.number().int().min(0).max(1440).optional(),
  vscode_workspace_root: z.string().trim().max(400).nullable().optional(),
  google_drive_client_id: z.string().trim().max(260).nullable().optional(),
  code_drive_bookmarks: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        name: z.string().trim().min(1).max(160),
        drive_url: z.string().trim().max(1000).optional(),
        drive_folder_id: z.string().trim().max(200).optional(),
        vscode_path: z.string().trim().max(500).optional(),
        language: z.string().trim().max(40).optional(),
        course_id: z.string().trim().max(80).nullable().optional(),
        project_id: z.string().trim().max(80).nullable().optional(),
        updated_at: z.string().trim().max(60).optional(),
      }),
    )
    .max(100)
    .optional(),
  learning_folders: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        name: z.string().trim().min(1).max(120),
        description: z.string().trim().max(400).optional(),
        icon: z.string().trim().min(1).max(60).default('bi-folder-fill'),
        color: z.string().regex(/^#[0-9a-fA-F]{3,8}$/, 'Invalid hex color').default('#2563eb'),
        path_ids: z.array(z.string().trim().max(80)).max(200).default([]),
        course_ids: z.array(z.string().trim().max(80)).max(300).default([]),
        note_ids: z.array(z.string().trim().max(80)).max(200).optional(),
        created_at: z.string().trim().max(60).optional(),
      }),
    )
    .max(60)
    .optional(),
  completed_python_lessons: z.array(z.string().trim().max(80)).max(200).optional(),
  rest_days_config: z
    .object({
      weekly_days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
      custom_dates: z
        .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'))
        .max(120)
        .default([]),
      date_notes: z.record(z.string().trim().max(120)).optional(),
      pause_reminders: z.boolean().default(true),
      protect_streaks: z.boolean().default(true),
    })
    .optional(),
  active_focus_timer: z
    .object({
      status: z.enum(['idle', 'running', 'paused']),
      preset: z.enum(['pomodoro', 'deep_work', 'sprint', 'short_break', 'long_break', 'custom']),
      mode: z.enum(['focus', 'short_break', 'long_break', 'custom']),
      total_seconds: z.number().int().min(60).max(14400),
      paused_remaining_seconds: z.number().int().min(0).max(14400),
      target_end_ms: z.number().nullable(),
      started_at: z.string().max(60).nullable(),
      project_id: z.string().max(80).nullable().optional(),
      task_id: z.string().max(80).nullable().optional(),
      label: z.string().max(160).nullable().optional(),
      floating_hud: z.boolean().optional(),
      updated_at: z.number().optional(),
    })
    .nullable()
    .optional(),
});

export const loginBackgroundUpdate = z.object({
  url: z.string().trim().max(1000).refine(
    (v) => v === '' || /^https?:\/\//i.test(v) || v.startsWith('/'),
    'Enter a valid http(s) image URL or relative path',
  ).nullable().optional(),
  storage_path: z.string().trim().max(500).nullable().optional(),
});

export const settingsUpdate = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  language: z.enum(['en', 'so']).optional(),
  timezone: z.string().max(100).optional(),
  notification_preferences: z.record(z.boolean()).optional(),
  ui_preferences: uiPreferencesSchema.optional(),
  daily_goal_minutes: z.number().int().min(0).max(1440).optional(),
  weekly_goal_minutes: z.number().int().min(0).max(10080).optional(),
  financial_modules_enabled: z.boolean().optional(),
  github_enabled: z.boolean().optional(),
});

export const reportExportCreate = z.object({
  name: text(200),
  type: text(60),
  format: text(20),
  rows: z.number().int().min(0).default(0),
});

export const passwordChangeSchema = z.object({
  new_password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const activityCreate = z.object({
  action: text(100), entity_type: text(80), entity_id: uuid.nullable().optional(),
  metadata: z.record(z.unknown()).default({}),
});

export const manualProgress = z.object({ progress: z.number().min(0).max(100) });
