// Shared domain types for AYUOB OS

export type ProjectStatus =
  | 'Idea'
  | 'Planning'
  | 'In Progress'
  | 'On Hold'
  | 'In Review'
  | 'Completed'
  | 'Archived';

export type Priority = 'Low' | 'Medium' | 'High' | 'Critical';

export type ProgressMode = 'manual' | 'auto_tasks' | 'auto_milestones';

export interface Project {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  status: ProjectStatus;
  priority: Priority;
  progress: number;
  progress_mode: ProgressMode;
  start_date: string | null;
  deadline: string | null;
  completed_at: string | null;
  repository_url: string | null;
  deployment_url: string | null;
  documentation_url: string | null;
  project_image: string | null;
  technologies: string[];
  notes: string | null;
  created_at: string;
  updated_at: string;
  team_members?: Array<{ name: string; email?: string }>;
  actual_minutes?: number;
  estimated_budget?: number;
}

export type TaskStatus = 'To Do' | 'In Progress' | 'Review' | 'Completed' | 'Cancelled';

export interface Task {
  id: string;
  user_id: string;
  project_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  category: string;
  start_date: string | null;
  due_date: string | null;
  estimated_minutes: number;
  actual_minutes: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  tags?: string[];
  subtasks?: Subtask[];
}

export interface Subtask {
  id: string;
  user_id: string;
  task_id: string;
  title: string;
  completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjectMilestone {
  id: string;
  user_id: string;
  project_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type CalendarEventType =
  | 'Personal'
  | 'Academic'
  | 'Business'
  | 'Project deadline'
  | 'Meeting'
  | 'Learning'
  | 'Research';

export interface CalendarEvent {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  type: CalendarEventType;
  start_at: string;
  end_at: string | null;
  all_day: boolean;
  location: string | null;
  project_id: string | null;
  task_id: string | null;
  color: string | null;
  created_at: string;
  updated_at: string;
}

export type GoalCategory =
  | 'Daily'
  | 'Weekly'
  | 'Monthly'
  | 'Quarterly'
  | 'Annual'
  | 'Five-Year Vision';

export type GoalStatus = 'Not Started' | 'In Progress' | 'Completed' | 'Paused' | 'Cancelled';

export interface Goal {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  category: GoalCategory;
  target_date: string | null;
  status: GoalStatus;
  progress: number;
  success_criteria: string | null;
  measurable: boolean;
  target_value: number | null;
  current_value: number | null;
  unit: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  milestones?: GoalMilestone[];
}

export interface GoalMilestone {
  id: string;
  user_id: string;
  goal_id: string;
  title: string;
  due_date: string | null;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type LearningCategory =
  | 'Machine Learning'
  | 'Deep Learning'
  | 'Natural Language Processing'
  | 'Python'
  | 'Data Science'
  | 'Software Engineering'
  | 'Full-Stack Development'
  | 'Research Methodology'
  | 'Entrepreneurship'
  | 'Graphic and UI/UX Design'
  | string;

export interface LearningPath {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  category: string;
  status: string;
  progress: number;
  target_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface Course {
  id: string;
  user_id: string;
  learning_path_id: string | null;
  title: string;
  provider: string | null;
  category: string;
  description: string | null;
  url: string | null;
  status: string; // Not Started | In Progress | Completed
  progress: number;
  hours_total: number;
  hours_completed: number;
  certificate_url: string | null;
  certificate_name: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LearningSession {
  id: string;
  user_id: string;
  learning_path_id: string | null;
  course_id: string | null;
  title: string;
  session_date: string;
  duration_minutes: number;
  notes: string | null;
  resource_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Skill {
  id: string;
  user_id: string;
  name: string;
  category: string;
  level: number; // 0-100 self assessment
  target_level: number;
  notes: string | null;
  last_assessed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ResearchProjectStatus = 'Idea' | 'Active' | 'On Hold' | 'Completed' | 'Published';

export interface ResearchProject {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  research_questions: string[];
  hypothesis: string | null;
  literature_review: string | null;
  datasets: string[];
  status: ResearchProjectStatus;
  start_date: string | null;
  target_date: string | null;
  created_at: string;
  updated_at: string;
}

export type PublicationStatus =
  | 'Idea'
  | 'Drafting'
  | 'In Progress'
  | 'Submitted'
  | 'Under Review'
  | 'Published';

export interface ResearchPaper {
  id: string;
  user_id: string;
  research_project_id: string | null;
  title: string;
  authors: string;
  journal: string | null;
  doi: string | null;
  publication_date: string | null;
  abstract: string | null;
  document_url: string | null;
  status: PublicationStatus;
  created_at: string;
  updated_at: string;
}

export interface ResearchExperiment {
  id: string;
  user_id: string;
  research_project_id: string;
  title: string;
  hypothesis: string | null;
  method: string | null;
  results: string | null;
  status: string;
  run_at: string | null;
  created_at: string;
  updated_at: string;
}

export type NoteCategory =
  | 'Personal'
  | 'Technical'
  | 'Academic'
  | 'Research'
  | 'Business'
  | 'Meeting'
  | 'Ideas';

export interface Note {
  id: string;
  user_id: string;
  title: string;
  content: string;
  category: NoteCategory;
  tags: string[];
  pinned: boolean;
  archived: boolean;
  project_id: string | null;
  task_id: string | null;
  created_at: string;
  updated_at: string;
}

export type FocusSessionType = 'focus' | 'short_break' | 'long_break' | 'custom';

export interface FocusSession {
  id: string;
  user_id: string;
  project_id: string | null;
  task_id: string | null;
  session_type: FocusSessionType;
  duration_minutes: number;
  started_at: string;
  ended_at: string | null;
  completed: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Client {
  id: string;
  user_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type TransactionType = 'revenue' | 'expense';

export interface BusinessTransaction {
  id: string;
  user_id: string;
  type: TransactionType;
  category: string;
  description: string | null;
  amount: number;
  currency: string;
  transaction_date: string;
  project_id: string | null;
  client_id: string | null;
  created_at: string;
  updated_at: string;
}

export type AchievementCategory =
  | 'Completed Projects'
  | 'Published Research'
  | 'Completed Courses'
  | 'Certificates'
  | 'Awards'
  | 'Major Milestones'
  | 'Personal Achievements'
  | string;

export interface Achievement {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  category: AchievementCategory;
  source: 'manual' | 'auto';
  source_ref: string | null;
  earned_at: string;
  created_at: string;
  updated_at: string;
}

export type NotificationType =
  | 'task_reminder'
  | 'overdue'
  | 'upcoming_deadline'
  | 'project_milestone'
  | 'goal_reminder'
  | 'system';

export interface AppNotification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
}

export interface Profile {
  id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  professional_identity: string;
  company: string;
  academic_institution: string;
  interests: string[];
  programming_languages: string[];
  long_term_vision: string;
  daily_available_minutes: number;
  avatar_url: string | null;
  phone: string | null;
  location: string | null;
  bio: string | null;
  is_owner: boolean;
  created_at: string;
  updated_at: string;
}

export type LearningTrack = 'tech' | 'health_science' | 'agricultural_science';

export interface CodeDriveBookmark {
  id: string;
  name: string;
  drive_url?: string;
  drive_folder_id?: string;
  vscode_path?: string;
  language?: string;
  course_id?: string | null;
  project_id?: string | null;
  updated_at?: string;
}

export interface LearningFolder {
  id: string;
  name: string;
  description?: string;
  icon: string;
  color: string;
  path_ids: string[];
  course_ids: string[];
  note_ids?: string[];
  created_at?: string;
}

export interface RestDaysConfig {
  /** Recurring weekly rest days: 0=Sun .. 6=Sat (e.g. [5] for Friday) */
  weekly_days: number[];
  /** Specific one-off rest / recovery / holiday dates (YYYY-MM-DD) */
  custom_dates: string[];
  /** Optional reason per custom date (YYYY-MM-DD -> note) */
  date_notes?: Record<string, string>;
  /** Pause automatic missing-work push reminders on Rest Days */
  pause_reminders?: boolean;
  /** Keep Daily Habit Tracker streaks & consistency protected on Rest Days */
  protect_streaks?: boolean;
}

export type FocusPresetKey = 'pomodoro' | 'deep_work' | 'sprint' | 'short_break' | 'long_break' | 'custom';

export interface ActiveFocusTimerState {
  status: 'idle' | 'running' | 'paused';
  preset: FocusPresetKey;
  mode: FocusSessionType;
  total_seconds: number;
  paused_remaining_seconds: number;
  target_end_ms: number | null;
  started_at: string | null;
  project_id?: string | null;
  task_id?: string | null;
  label?: string | null;
  floating_hud?: boolean;
  updated_at?: number;
}

export interface UiPreferences {
  accent_color?: string;
  density?: 'compact' | 'comfortable' | 'spacious';
  sidebar_collapsed?: boolean;
  starred_projects?: string[];
  learning_track?: LearningTrack;
  business_logo?: string | null;
  reminder_interval_minutes?: number;
  vscode_workspace_root?: string | null;
  google_drive_client_id?: string | null;
  code_drive_bookmarks?: CodeDriveBookmark[];
  learning_folders?: LearningFolder[];
  completed_python_lessons?: string[];
  rest_days_config?: RestDaysConfig;
  active_focus_timer?: ActiveFocusTimerState | null;
}

export interface UserSettings {
  id: string;
  user_id: string;
  theme: 'light' | 'dark' | 'system';
  language: 'en' | 'so';
  timezone: string;
  notification_preferences: Record<string, boolean>;
  ui_preferences?: UiPreferences;
  daily_goal_minutes: number;
  weekly_goal_minutes: number;
  financial_modules_enabled: boolean;
  github_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface ActivityLog {
  id: string;
  user_id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: { code: string; message: string; details?: unknown } | null;
  meta?: { total: number; page: number; page_size: number; total_pages: number };
}
