import type { LearningTrack } from '../../types';

export type ImportEntityKey =
  | 'projects'
  | 'tasks'
  | 'calendar'
  | 'goals'
  | 'learning_paths'
  | 'courses'
  | 'sessions'
  | 'skills'
  | 'research_projects'
  | 'papers'
  | 'notes'
  | 'clients'
  | 'transactions'
  | 'achievements'
  | 'tracker';

export type ColumnType = 'string' | 'number' | 'boolean' | 'date' | 'list' | 'enum' | 'time';

export interface ImportColumnSpec {
  key: string;
  header: string;
  aliases?: string[];
  required?: boolean;
  type: ColumnType;
  allowedValues?: string[];
  instruction: string;
  example: string;
}

export interface ImportEntitySchema {
  key: ImportEntityKey;
  label: string;
  singular: string;
  filePrefix: string;
  icon: string;
  description: string;
  columns: ImportColumnSpec[];
  sampleRows: Record<LearningTrack, Array<Record<string, string>>>;
}

const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const PROJECT_STATUSES = ['Idea', 'Planning', 'In Progress', 'On Hold', 'In Review', 'Completed', 'Archived'];
const TASK_STATUSES = ['To Do', 'In Progress', 'Review', 'Completed', 'Cancelled'];
const EVENT_TYPES = ['Personal', 'Academic', 'Business', 'Project deadline', 'Meeting', 'Learning', 'Research'];
const GOAL_CATEGORIES = ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Annual', 'Five-Year Vision'];
const GOAL_STATUSES = ['Not Started', 'In Progress', 'Completed', 'Paused', 'Cancelled'];
const LEARNING_STATUSES = ['Not Started', 'In Progress', 'Completed'];
const RESEARCH_STATUSES = ['Idea', 'Active', 'On Hold', 'Completed', 'Published'];
const PAPER_STATUSES = ['Idea', 'Drafting', 'In Progress', 'Submitted', 'Under Review', 'Published'];
const NOTE_CATEGORIES = ['Personal', 'Technical', 'Academic', 'Research', 'Business', 'Meeting', 'Ideas'];
const TX_TYPES = ['revenue', 'expense'];

export const IMPORT_SCHEMAS: Record<ImportEntityKey, ImportEntitySchema> = {
  projects: {
    key: 'projects',
    label: 'Projects',
    singular: 'Project',
    filePrefix: 'ayuob-os-projects-template',
    icon: 'bi-folder-fill',
    description: 'Bulk import projects with status, priority, dates, and tags/methods.',
    columns: [
      { key: 'name', header: 'Project Name', aliases: ['name', 'title', 'project'], required: true, type: 'string', instruction: 'Required. Clear project title (max 200 chars).', example: 'Student Portal v2' },
      { key: 'category', header: 'Category', aliases: ['type', 'domain'], type: 'string', instruction: 'e.g. Development, Research, Learning, Clinical, Agronomy, Personal.', example: 'Development' },
      { key: 'status', header: 'Status', aliases: ['state'], type: 'enum', allowedValues: PROJECT_STATUSES, instruction: `One of: ${PROJECT_STATUSES.join(', ')}. Default: Planning.`, example: 'In Progress' },
      { key: 'priority', header: 'Priority', type: 'enum', allowedValues: PRIORITIES, instruction: `One of: ${PRIORITIES.join(', ')}. Default: Medium.`, example: 'High' },
      { key: 'progress', header: 'Progress (%)', aliases: ['progress', 'percent'], type: 'number', instruction: 'Number from 0 to 100. Default: 0.', example: '35' },
      { key: 'start_date', header: 'Start Date', aliases: ['start', 'started'], type: 'date', instruction: 'YYYY-MM-DD format (or standard Excel date).', example: '2026-12-15' },
      { key: 'deadline', header: 'Deadline', aliases: ['end_date', 'due_date', 'target_date'], type: 'date', instruction: 'YYYY-MM-DD target completion date.', example: '2027-02-28' },
      { key: 'technologies', header: 'Technologies / Tags', aliases: ['technologies', 'tags', 'skills', 'methods'], type: 'list', instruction: 'Comma or semicolon separated tags (e.g. React; TypeScript).', example: 'React; TypeScript; Supabase' },
      { key: 'description', header: 'Description', aliases: ['summary', 'details'], type: 'string', instruction: 'Short overview of goals and deliverables.', example: 'Full-stack portal with analytics and mobile PWA support.' },
    ],
    sampleRows: {
      tech: [
        { name: 'AYUOB OS Mobile PWA', category: 'Development', status: 'In Progress', priority: 'High', progress: '60', start_date: '2026-12-01', deadline: '2027-01-30', technologies: 'Astro; React; Supabase', description: 'Responsive installable productivity OS for desktop and mobile.' },
        { name: 'Somali NLP Benchmark', category: 'Research', status: 'Planning', priority: 'Medium', progress: '15', start_date: '2026-12-15', deadline: '2027-03-15', technologies: 'Python; PyTorch; NLP', description: 'Curated evaluation dataset and baseline models.' },
      ],
      health_science: [
        { name: 'Community Maternal Health Audit', category: 'Public Health', status: 'In Progress', priority: 'High', progress: '50', start_date: '2026-12-01', deadline: '2027-02-15', technologies: 'Field Survey; SPSS; WHO Guidelines', description: 'Evaluating antenatal care outcomes in regional clinics.' },
        { name: 'Anatomy Lab Dissection Atlas', category: 'Laboratory', status: 'Planning', priority: 'Medium', progress: '20', start_date: '2026-12-10', deadline: '2027-01-25', technologies: 'Histology; Diagrams; OSCE Notes', description: 'Illustrated revision guide for musculoskeletal systems.' },
      ],
      agricultural_science: [
        { name: 'Drought-Tolerant Sorghum Yield Trial', category: 'Agronomy', status: 'In Progress', priority: 'High', progress: '45', start_date: '2026-12-01', deadline: '2027-03-10', technologies: 'Plot Design; Moisture Log; Germination Rate', description: 'Comparing 4 dryland sorghum varieties across trial plots.' },
        { name: 'Gravity-Fed Drip Irrigation Pilot', category: 'Soil & Water', status: 'Planning', priority: 'Medium', progress: '15', start_date: '2026-12-15', deadline: '2027-02-28', technologies: 'Soil pH; Drip Lines; Water Scheduling', description: 'Water-saving irrigation setup for campus demonstration farm.' },
      ],
    },
  },

  tasks: {
    key: 'tasks',
    label: 'Tasks & Daily Plan',
    singular: 'Task',
    filePrefix: 'ayuob-os-tasks-todo-template',
    icon: 'bi-check2-square',
    description: 'Import your daily tasks, to-do list, due times, phone reminders, subtasks checklist, and auto-sync them to Calendar & Today’s Tasks.',
    columns: [
      { key: 'title', header: 'Task Title', aliases: ['title', 'task', 'name', 'todo', 'to do'], required: true, type: 'string', instruction: 'Required. Clear actionable task title (max 300 chars).', example: 'Prepare weekly progress report' },
      { key: 'status', header: 'Status', aliases: ['state', 'done'], type: 'enum', allowedValues: TASK_STATUSES, instruction: `One of: ${TASK_STATUSES.join(', ')}. Default: To Do.`, example: 'To Do' },
      { key: 'priority', header: 'Priority', type: 'enum', allowedValues: PRIORITIES, instruction: `One of: ${PRIORITIES.join(', ')}. Default: Medium.`, example: 'High' },
      { key: 'category', header: 'Category', aliases: ['subject', 'area'], type: 'string', instruction: 'e.g. Learning, Academic, Development, Clinical, Fieldwork, Research, Personal.', example: 'Learning' },
      { key: 'due_date', header: 'Due Date', aliases: ['due', 'deadline', 'date'], type: 'date', instruction: 'YYYY-MM-DD (or Excel date). Use today’s date to appear in Today’s Tasks!', example: '2026-12-14' },
      { key: 'due_time', header: 'Due Time', aliases: ['time', 'start_time'], type: 'time', instruction: 'Optional. 24h HH:MM or 12h AM/PM (e.g. 09:00 or 2:30 PM). Syncs exact time to Calendar & Phone!', example: '09:00' },
      { key: 'reminder', header: 'Reminder', aliases: ['alarm', 'alert', 'notify'], type: 'string', instruction: 'Phone/calendar reminder: None, 15 minutes before, 30 minutes before, 1 hour before, 1 day before (or minutes like 15).', example: '1 hour before' },
      { key: 'add_to_calendar', header: 'Add to Calendar', aliases: ['calendar', 'sync_calendar'], type: 'boolean', instruction: 'TRUE or FALSE. TRUE automatically adds this task to Calendar & Phone Calendar with reminder!', example: 'TRUE' },
      { key: 'recurring', header: 'Recurring', aliases: ['repeat', 'frequency'], type: 'string', instruction: 'None, Daily, Weekly, or Monthly.', example: 'None' },
      { key: 'estimated_minutes', header: 'Estimated Minutes', aliases: ['minutes', 'duration', 'est_minutes'], type: 'number', instruction: 'Whole number of minutes (e.g. 30, 60, 90). Default: 30.', example: '60' },
      { key: 'project_name', header: 'Project Name (Optional)', aliases: ['project', 'project_name'], type: 'string', instruction: 'Optional. Exact name of an existing project to auto-link.', example: '' },
      { key: 'tags', header: 'Tags', aliases: ['labels'], type: 'list', instruction: 'Comma or semicolon separated tags (e.g. Exam; High-Yield).', example: 'Study; Priority' },
      { key: 'subtasks', header: 'Subtasks / Checklist', aliases: ['checklist', 'steps'], type: 'list', instruction: 'Optional semicolon or comma separated checklist steps auto-created under the task.', example: 'Draft outline; Review notes; Submit final' },
      { key: 'description', header: 'Description', aliases: ['notes', 'details'], type: 'string', instruction: 'Optional task notes or extra details.', example: 'Review chapters 4–5 and summarize key takeaways.' },
    ],
    sampleRows: {
      tech: [
        { title: 'Review pull requests and run typecheck', status: 'To Do', priority: 'High', category: 'Development', due_date: '__TODAY__', due_time: '09:00', reminder: '15 minutes before', add_to_calendar: 'TRUE', recurring: 'None', estimated_minutes: '45', project_name: '', tags: 'Code; Review', subtasks: 'Check TypeScript errors; Test mobile view; Merge PR', description: 'Verify TypeScript types and responsive layouts.' },
        { title: 'Study Python & Machine Learning Lecture', status: 'To Do', priority: 'Medium', category: 'Learning', due_date: '__TODAY__', due_time: '14:00', reminder: '30 minutes before', add_to_calendar: 'TRUE', recurring: 'Daily', estimated_minutes: '60', project_name: '', tags: 'AI; Python', subtasks: 'Watch lecture video; Write summary in Notes', description: 'Complete daily study block and sync video notes.' },
        { title: 'Read Attention Is All You Need paper', status: 'In Progress', priority: 'Medium', category: 'Research', due_date: '__TOMORROW__', due_time: '16:30', reminder: '1 hour before', add_to_calendar: 'TRUE', recurring: 'None', estimated_minutes: '90', project_name: '', tags: 'AI; Paper', subtasks: 'Read sections 1-3; Note key equations', description: 'Summarize self-attention equations in Notes.' },
      ],
      health_science: [
        { title: 'Review Human Anatomy Chapter 5 (Cardiovascular)', status: 'To Do', priority: 'High', category: 'Anatomy & Labs', due_date: '__TODAY__', due_time: '09:00', reminder: '15 minutes before', add_to_calendar: 'TRUE', recurring: 'None', estimated_minutes: '60', project_name: '', tags: 'Anatomy; Exam', subtasks: 'Review heart valves; Practice ECG waves; Quiz flashcards', description: 'Memorize cardiac valves, coronary circulation, and ECG waves.' },
        { title: 'Prepare Pathology Lab Report', status: 'In Progress', priority: 'Medium', category: 'Clinical', due_date: '__TODAY__', due_time: '14:30', reminder: '30 minutes before', add_to_calendar: 'TRUE', recurring: 'None', estimated_minutes: '45', project_name: '', tags: 'Lab; Pathology', subtasks: 'Organize microscopy notes; Write diagnostic summary', description: 'Attach microscopy observations and diagnostic summary.' },
        { title: 'Practice OSCE Patient History Station', status: 'To Do', priority: 'Medium', category: 'Clinical', due_date: '__TOMORROW__', due_time: '17:00', reminder: '1 hour before', add_to_calendar: 'TRUE', recurring: 'Weekly', estimated_minutes: '45', project_name: '', tags: 'OSCE; Clinical', subtasks: 'Timed 8-minute history drill; Check vitals checklist', description: 'Rehearse structured clinical interview steps.' },
      ],
      agricultural_science: [
        { title: 'Measure Soil pH & Moisture on Plot A', status: 'To Do', priority: 'High', category: 'Fieldwork', due_date: '__TODAY__', due_time: '08:00', reminder: '15 minutes before', add_to_calendar: 'TRUE', recurring: 'None', estimated_minutes: '60', project_name: '', tags: 'Soil; Fieldwork', subtasks: 'Collect 3 topsoil samples; Record pH & moisture readings', description: 'Collect 3 topsoil samples at 0–20 cm depth.' },
        { title: 'Complete Pest Scouting & IPM Worksheet', status: 'To Do', priority: 'Medium', category: 'Soil & Crop Labs', due_date: '__TODAY__', due_time: '15:00', reminder: '30 minutes before', add_to_calendar: 'TRUE', recurring: 'Weekly', estimated_minutes: '45', project_name: '', tags: 'IPM; Crops', subtasks: 'Inspect leaf symptoms; Calculate infestation rate', description: 'Document leaf symptoms and calculate infestation rate.' },
        { title: 'Review Dryland Sorghum Germination Notes', status: 'To Do', priority: 'Low', category: 'Agronomy', due_date: '__TOMORROW__', due_time: '10:00', reminder: '1 hour before', add_to_calendar: 'TRUE', recurring: 'None', estimated_minutes: '30', project_name: '', tags: 'Agronomy; Trial', subtasks: 'Compare emergence across plots; Log rainfall data', description: 'Update weekly germination trial progress.' },
      ],
    },
  },

  calendar: {
    key: 'calendar',
    label: 'Schedule & Calendar Events',
    singular: 'Event',
    filePrefix: 'ayuob-os-schedule-template',
    icon: 'bi-calendar3',
    description: 'Bulk import your class timetable, study schedule, lectures, labs, meetings, and deadlines — with phone reminders and weekly repeats.',
    columns: [
      { key: 'title', header: 'Event Title', aliases: ['title', 'event', 'name', 'subject', 'class', 'session'], required: true, type: 'string', instruction: 'Required. Event or class title (max 200 chars).', example: 'Anatomy Lecture' },
      { key: 'type', header: 'Category', aliases: ['type', 'category'], type: 'enum', allowedValues: EVENT_TYPES, instruction: `One of: ${EVENT_TYPES.join(', ')}. Default: Personal.`, example: 'Academic' },
      { key: 'start_date', header: 'Start Date', aliases: ['date', 'start'], required: true, type: 'date', instruction: 'Required. YYYY-MM-DD (or Excel date).', example: '2026-12-20' },
      { key: 'start_time', header: 'Start Time', aliases: ['time', 'from', 'starts'], type: 'time', instruction: '24h HH:MM or 12h AM/PM (e.g. 09:00 or 2:30 PM). Default: 09:00.', example: '09:00' },
      { key: 'end_date', header: 'End Date', aliases: ['end'], type: 'date', instruction: 'Optional. YYYY-MM-DD (defaults to Start Date).', example: '2026-12-20' },
      { key: 'end_time', header: 'End Time', aliases: ['to', 'ends'], type: 'time', instruction: 'Optional. HH:MM or AM/PM (defaults to +1 hour).', example: '11:00' },
      { key: 'all_day', header: 'All Day', aliases: ['allday'], type: 'boolean', instruction: 'TRUE or FALSE. Default: FALSE.', example: 'FALSE' },
      { key: 'reminder', header: 'Reminder', aliases: ['alarm', 'alert', 'notify', 'reminder_minutes'], type: 'string', instruction: 'Phone alert lead time: None, 5 minutes before, 15 minutes before, 30 minutes before, 1 hour before, 1 day before (or minutes like 15).', example: '15 minutes before' },
      { key: 'repeat', header: 'Repeat', aliases: ['recurrence', 'frequency'], type: 'string', instruction: 'Does not repeat, Daily, Weekly, or Monthly (syncs as recurring events to your phone!).', example: 'Weekly' },
      { key: 'location', header: 'Location', aliases: ['room', 'place', 'venue'], type: 'string', instruction: 'Room number, hospital ward, farm plot, or Online.', example: 'Room B-101' },
      { key: 'project_name', header: 'Project Name (Optional)', aliases: ['project', 'project_name'], type: 'string', instruction: 'Optional. Exact name of an existing project to link this event to.', example: '' },
      { key: 'description', header: 'Description', aliases: ['notes', 'details'], type: 'string', instruction: 'Optional agenda, lecturer, or study notes.', example: 'Bring lab coat and study handbook.' },
    ],
    sampleRows: {
      tech: [
        { title: 'AI Workshop & Model Review', type: 'Academic', start_date: '2026-12-20', start_time: '09:00', end_date: '2026-12-20', end_time: '11:00', all_day: 'FALSE', reminder: '15 minutes before', repeat: 'Weekly', location: 'ZUST Lab 2', project_name: '', description: 'Hands-on evaluation workshop.' },
        { title: 'Deep Focus Coding Block', type: 'Learning', start_date: '2026-12-21', start_time: '07:30', end_date: '2026-12-21', end_time: '09:30', all_day: 'FALSE', reminder: '10 minutes before', repeat: 'Daily', location: 'Desk / Home', project_name: '', description: 'Build core features without distractions.' },
        { title: 'Weekly Planning & Sprint Review', type: 'Meeting', start_date: '2026-12-22', start_time: '16:00', end_date: '2026-12-22', end_time: '17:00', all_day: 'FALSE', reminder: '30 minutes before', repeat: 'Weekly', location: 'Online', project_name: '', description: 'Review weekly goals and tasks.' },
      ],
      health_science: [
        { title: 'Human Anatomy Lecture', type: 'Academic', start_date: '2026-12-20', start_time: '09:00', end_date: '2026-12-20', end_time: '11:00', all_day: 'FALSE', reminder: '15 minutes before', repeat: 'Weekly', location: 'Room B-101', project_name: '', description: 'Cardiovascular and respiratory systems.' },
        { title: 'Clinical Lab Practicum', type: 'Learning', start_date: '2026-12-21', start_time: '14:00', end_date: '2026-12-21', end_time: '16:00', all_day: 'FALSE', reminder: '30 minutes before', repeat: 'Weekly', location: 'Health Science Lab', project_name: '', description: 'Hematology & microscopy practical.' },
        { title: 'Evening Pathology Revision', type: 'Learning', start_date: '2026-12-21', start_time: '19:30', end_date: '2026-12-21', end_time: '20:30', all_day: 'FALSE', reminder: '15 minutes before', repeat: 'Daily', location: 'Study Room', project_name: '', description: 'Review flashcards and case questions.' },
      ],
      agricultural_science: [
        { title: 'Crop Physiology Lecture', type: 'Academic', start_date: '2026-12-20', start_time: '08:30', end_date: '2026-12-20', end_time: '10:30', all_day: 'FALSE', reminder: '15 minutes before', repeat: 'Weekly', location: 'Agri Hall 3', project_name: '', description: 'Photosynthesis & drought adaptation.' },
        { title: 'Soil Testing Field Practical', type: 'Learning', start_date: '2026-12-21', start_time: '14:00', end_date: '2026-12-21', end_time: '16:30', all_day: 'FALSE', reminder: '30 minutes before', repeat: 'Weekly', location: 'Research Farm Plot A', project_name: '', description: 'Soil moisture and pH sampling.' },
        { title: 'Morning Plot Moisture Check', type: 'Research', start_date: '2026-12-22', start_time: '07:00', end_date: '2026-12-22', end_time: '08:00', all_day: 'FALSE', reminder: '15 minutes before', repeat: 'Daily', location: 'Trial Plot B', project_name: '', description: 'Log soil moisture and emergence count.' },
      ],
    },
  },

  goals: {
    key: 'goals',
    label: 'Goals',
    singular: 'Goal',
    filePrefix: 'ayuob-os-goals-template',
    icon: 'bi-bullseye',
    description: 'Import daily, weekly, monthly, quarterly, or annual goals with targets.',
    columns: [
      { key: 'title', header: 'Goal Title', aliases: ['title', 'goal', 'name'], required: true, type: 'string', instruction: 'Required. Clear goal headline (max 200 chars).', example: 'Complete Anatomy Honors Track' },
      { key: 'category', header: 'Timeframe', aliases: ['category', 'timeframe', 'period'], type: 'enum', allowedValues: GOAL_CATEGORIES, instruction: `One of: ${GOAL_CATEGORIES.join(', ')}. Default: Monthly.`, example: 'Quarterly' },
      { key: 'status', header: 'Status', type: 'enum', allowedValues: GOAL_STATUSES, instruction: `One of: ${GOAL_STATUSES.join(', ')}. Default: In Progress.`, example: 'In Progress' },
      { key: 'progress', header: 'Progress (%)', aliases: ['progress'], type: 'number', instruction: '0 to 100. Default: 0.', example: '25' },
      { key: 'target_date', header: 'Target Date', aliases: ['deadline', 'due_date'], type: 'date', instruction: 'YYYY-MM-DD deadline.', example: '2027-06-30' },
      { key: 'measurable', header: 'Measurable', type: 'boolean', instruction: 'TRUE if count-based (e.g. 20 chapters), FALSE otherwise.', example: 'TRUE' },
      { key: 'target_value', header: 'Target Value', aliases: ['target'], type: 'number', instruction: 'Numeric target when Measurable is TRUE.', example: '20' },
      { key: 'current_value', header: 'Current Value', aliases: ['current'], type: 'number', instruction: 'Current count achieved so far.', example: '5' },
      { key: 'unit', header: 'Unit', type: 'string', instruction: 'Unit label (e.g. chapters, hours, papers, plots).', example: 'chapters' },
      { key: 'description', header: 'Description', type: 'string', instruction: 'Why this goal matters and how you will reach it.', example: 'Consistent daily revision and weekly self-tests.' },
    ],
    sampleRows: {
      tech: [
        { title: 'Publish 2 AI Research Papers', category: 'Annual', status: 'In Progress', progress: '40', target_date: '2027-12-31', measurable: 'TRUE', target_value: '2', current_value: '1', unit: 'papers', description: 'Submit reproducible studies to peer-reviewed venues.' },
        { title: 'Complete 40 Hours of Deep Focus', category: 'Monthly', status: 'In Progress', progress: '50', target_date: '2026-12-31', measurable: 'TRUE', target_value: '40', current_value: '20', unit: 'hours', description: 'Daily 90-minute focus blocks.' },
      ],
      health_science: [
        { title: 'Master All 12 OSCE Clinical Stations', category: 'Quarterly', status: 'In Progress', progress: '33', target_date: '2027-03-31', measurable: 'TRUE', target_value: '12', current_value: '4', unit: 'stations', description: 'Practice timed bedside exam checklists weekly.' },
        { title: 'Complete Pharmacology Drug Cards', category: 'Monthly', status: 'In Progress', progress: '50', target_date: '2026-12-31', measurable: 'TRUE', target_value: '100', current_value: '50', unit: 'cards', description: 'Cover cardiovascular and antimicrobial drug classes.' },
      ],
      agricultural_science: [
        { title: 'Complete 15 Soil & Moisture Lab Analyses', category: 'Quarterly', status: 'In Progress', progress: '40', target_date: '2027-03-31', measurable: 'TRUE', target_value: '15', current_value: '6', unit: 'samples', description: 'Map soil fertility across campus trial plots.' },
        { title: 'Finish Dryland Agronomy Study Modules', category: 'Monthly', status: 'In Progress', progress: '60', target_date: '2026-12-31', measurable: 'TRUE', target_value: '10', current_value: '6', unit: 'modules', description: 'Master crop rotation and drip irrigation scheduling.' },
      ],
    },
  },

  learning_paths: {
    key: 'learning_paths',
    label: 'Learning Paths',
    singular: 'Learning Path',
    filePrefix: 'ayuob-os-learning-paths-template',
    icon: 'bi-signpost-split-fill',
    description: 'Import structured study tracks and curriculum roadmaps.',
    columns: [
      { key: 'title', header: 'Path Title', aliases: ['title', 'name'], required: true, type: 'string', instruction: 'Required. Name of the study track (max 200 chars).', example: 'Clinical Pharmacology Track' },
      { key: 'category', header: 'Category', aliases: ['subject', 'field'], type: 'string', instruction: 'Academic or skill category.', example: 'Pharmacology' },
      { key: 'status', header: 'Status', type: 'enum', allowedValues: LEARNING_STATUSES, instruction: `One of: ${LEARNING_STATUSES.join(', ')}.`, example: 'In Progress' },
      { key: 'progress', header: 'Progress (%)', aliases: ['progress'], type: 'number', instruction: '0 to 100.', example: '30' },
      { key: 'target_date', header: 'Target Completion', aliases: ['target_date', 'deadline'], type: 'date', instruction: 'YYYY-MM-DD.', example: '2027-04-30' },
      { key: 'description', header: 'Description', type: 'string', instruction: 'Goals and curriculum summary.', example: 'From drug mechanisms to clinical dosing safety.' },
    ],
    sampleRows: {
      tech: [
        { title: 'Deep Learning & Transformers Path', category: 'Deep Learning', status: 'In Progress', progress: '40', target_date: '2027-03-31', description: 'Master neural networks, PyTorch, and transformer models.' },
        { title: 'Full-Stack TypeScript Engineering', category: 'Full-Stack Development', status: 'In Progress', progress: '65', target_date: '2027-02-28', description: 'Astro, React, Express APIs, and PostgreSQL.' },
      ],
      health_science: [
        { title: 'Human Anatomy & Physiology Track', category: 'Anatomy & Physiology', status: 'In Progress', progress: '55', target_date: '2027-03-31', description: 'Complete organ system modules and histology labs.' },
        { title: 'Clinical Rotations & OSCE Prep', category: 'Clinical Rotations & OSCE', status: 'Not Started', progress: '0', target_date: '2027-06-30', description: 'History taking, vitals, and bedside exam mastery.' },
      ],
      agricultural_science: [
        { title: 'Dryland Crop Science & Agronomy', category: 'Crop Science & Agronomy', status: 'In Progress', progress: '50', target_date: '2027-03-31', description: 'Seed physiology, crop rotation, and field yield trials.' },
        { title: 'Soil Fertility & Drip Irrigation', category: 'Soil Science & Fertility', status: 'Not Started', progress: '0', target_date: '2027-05-30', description: 'Soil chemistry, organic compost, and water management.' },
      ],
    },
  },

  courses: {
    key: 'courses',
    label: 'Courses',
    singular: 'Course',
    filePrefix: 'ayuob-os-courses-template',
    icon: 'bi-mortarboard-fill',
    description: 'Import semester courses, online classes, credit hours, and completion progress.',
    columns: [
      { key: 'title', header: 'Course Title', aliases: ['title', 'course', 'name'], required: true, type: 'string', instruction: 'Required. Course name (max 200 chars).', example: 'Human Anatomy I' },
      { key: 'provider', header: 'Provider / Faculty', aliases: ['provider', 'university', 'platform'], type: 'string', instruction: 'University faculty, Coursera, WHO OpenWHO, FAO, etc.', example: 'Faculty of Health Sciences' },
      { key: 'category', header: 'Category', aliases: ['subject'], type: 'string', instruction: 'Subject category.', example: 'Anatomy & Physiology' },
      { key: 'learning_path_title', header: 'Learning Path (Optional)', aliases: ['learning_path', 'path'], type: 'string', instruction: 'Optional. Exact title of existing Learning Path to auto-link.', example: '' },
      { key: 'status', header: 'Status', type: 'enum', allowedValues: LEARNING_STATUSES, instruction: `One of: ${LEARNING_STATUSES.join(', ')}.`, example: 'In Progress' },
      { key: 'progress', header: 'Progress (%)', aliases: ['progress'], type: 'number', instruction: '0 to 100.', example: '45' },
      { key: 'hours_total', header: 'Total Hours', aliases: ['hours'], type: 'number', instruction: 'Estimated total study hours.', example: '40' },
      { key: 'hours_completed', header: 'Completed Hours', aliases: ['done_hours'], type: 'number', instruction: 'Hours studied so far.', example: '18' },
      { key: 'url', header: 'Course URL', aliases: ['link'], type: 'string', instruction: 'Optional course link.', example: '' },
      { key: 'description', header: 'Description', type: 'string', instruction: 'Syllabus summary.', example: 'Core systems, dissection labs, and midterms.' },
    ],
    sampleRows: {
      tech: [
        { title: 'Deep Learning Specialization', provider: 'DeepLearning.AI', category: 'Deep Learning', learning_path_title: '', status: 'In Progress', progress: '60', hours_total: '40', hours_completed: '24', url: '', description: 'Neural networks, CNNs, and sequence models.' },
        { title: 'PostgreSQL Performance & RLS', provider: 'Supabase Docs', category: 'Data Science', learning_path_title: '', status: 'Completed', progress: '100', hours_total: '12', hours_completed: '12', url: '', description: 'Indexing, row-level security, and query tuning.' },
      ],
      health_science: [
        { title: 'Human Anatomy & Physiology I', provider: 'Faculty of Health Sciences', category: 'Anatomy & Physiology', learning_path_title: '', status: 'In Progress', progress: '70', hours_total: '45', hours_completed: '32', url: '', description: 'Skeletal, muscular, and cardiovascular systems.' },
        { title: 'Clinical Pharmacology Essentials', provider: 'Osmosis', category: 'Pharmacology', learning_path_title: '', status: 'In Progress', progress: '40', hours_total: '36', hours_completed: '14', url: '', description: 'Drug mechanisms, dosing safety, and interactions.' },
      ],
      agricultural_science: [
        { title: 'Principles of Crop Production', provider: 'Faculty of Agriculture', category: 'Crop Science & Agronomy', learning_path_title: '', status: 'In Progress', progress: '65', hours_total: '40', hours_completed: '26', url: '', description: 'Cereal & legume agronomy for semi-arid regions.' },
        { title: 'Soil Chemistry & Fertility Lab', provider: 'University Research Farm', category: 'Soil Science & Fertility', learning_path_title: '', status: 'In Progress', progress: '45', hours_total: '30', hours_completed: '14', url: '', description: 'Soil pH, organic matter, and NPK management.' },
      ],
    },
  },

  sessions: {
    key: 'sessions',
    label: 'Study Sessions',
    singular: 'Study Session',
    filePrefix: 'ayuob-os-study-sessions-template',
    icon: 'bi-clock-history',
    description: 'Bulk import logged study sessions, clinical ward hours, or fieldwork logs.',
    columns: [
      { key: 'title', header: 'Session Title', aliases: ['title', 'topic', 'session'], required: true, type: 'string', instruction: 'Required. What you studied or practiced.', example: 'Cardiovascular Ward Round' },
      { key: 'session_date', header: 'Session Date', aliases: ['date'], required: true, type: 'date', instruction: 'YYYY-MM-DD format.', example: '2026-12-13' },
      { key: 'duration_minutes', header: 'Duration (Minutes)', aliases: ['minutes', 'duration'], required: true, type: 'number', instruction: 'Positive whole number (1 to 1440).', example: '60' },
      { key: 'course_title', header: 'Course Title (Optional)', aliases: ['course'], type: 'string', instruction: 'Optional. Exact title of an existing course to link.', example: '' },
      { key: 'notes', header: 'Notes', aliases: ['summary'], type: 'string', instruction: 'Key takeaways or lab observations.', example: 'Reviewed ECG intervals and heart sounds.' },
      { key: 'resource_url', header: 'Resource URL', aliases: ['url', 'link'], type: 'string', instruction: 'Optional reference link.', example: '' },
    ],
    sampleRows: {
      tech: [
        { title: 'PyTorch Training Loop Lab', session_date: '2026-12-12', duration_minutes: '90', course_title: '', notes: 'Implemented mixed-precision training and checkpointing.', resource_url: '' },
        { title: 'System Design Case Review', session_date: '2026-12-13', duration_minutes: '45', course_title: '', notes: 'Studied caching and rate limiting patterns.', resource_url: '' },
      ],
      health_science: [
        { title: 'Cardiovascular Anatomy Dissection Lab', session_date: '2026-12-12', duration_minutes: '90', course_title: '', notes: 'Identified coronary arteries and heart valves.', resource_url: '' },
        { title: 'OSCE Patient History Practice', session_date: '2026-12-13', duration_minutes: '45', course_title: '', notes: 'Practiced respiratory complaint history taking.', resource_url: '' },
      ],
      agricultural_science: [
        { title: 'Soil pH & Texture Practical Lab', session_date: '2026-12-12', duration_minutes: '90', course_title: '', notes: 'Analyzed clay-loam samples from Plot B.', resource_url: '' },
        { title: 'Sorghum Germination Scouting', session_date: '2026-12-13', duration_minutes: '60', course_title: '', notes: 'Recorded 88% emergence rate across treated rows.', resource_url: '' },
      ],
    },
  },

  skills: {
    key: 'skills',
    label: 'Skills & Competencies',
    singular: 'Skill',
    filePrefix: 'ayuob-os-skills-template',
    icon: 'bi-bar-chart-steps',
    description: 'Import skills or clinical/field competencies with current and target levels.',
    columns: [
      { key: 'name', header: 'Skill Name', aliases: ['name', 'skill', 'title'], required: true, type: 'string', instruction: 'Required. Skill or competency name (max 100 chars).', example: 'Patient History Taking' },
      { key: 'category', header: 'Category', type: 'string', instruction: 'Subject or domain.', example: 'Clinical Rotations & OSCE' },
      { key: 'level', header: 'Current Level (0-100)', aliases: ['level', 'current'], type: 'number', instruction: 'Whole number from 0 to 100.', example: '65' },
      { key: 'target_level', header: 'Target Level (0-100)', aliases: ['target', 'goal'], type: 'number', instruction: 'Whole number from 0 to 100. Default: 100.', example: '95' },
      { key: 'last_assessed_at', header: 'Last Assessed', aliases: ['date'], type: 'date', instruction: 'Optional YYYY-MM-DD.', example: '2026-12-13' },
      { key: 'notes', header: 'Notes', type: 'string', instruction: 'Next steps to master this competency.', example: 'Practice under timed OSCE conditions.' },
    ],
    sampleRows: {
      tech: [
        { name: 'TypeScript & React', category: 'Full-Stack Development', level: '80', target_level: '95', last_assessed_at: '2026-12-13', notes: 'Building production full-stack apps.' },
        { name: 'PyTorch & Transformers', category: 'Deep Learning', level: '65', target_level: '90', last_assessed_at: '2026-12-13', notes: 'Fine-tuning domain datasets.' },
      ],
      health_science: [
        { name: 'Vital Signs & Triage Assessment', category: 'Nursing & Patient Care', level: '75', target_level: '98', last_assessed_at: '2026-12-13', notes: 'Verified during clinic rotation.' },
        { name: 'Pharmacology Dosage Calculations', category: 'Pharmacology', level: '60', target_level: '95', last_assessed_at: '2026-12-13', notes: 'Weekly pediatric dosing practice.' },
      ],
      agricultural_science: [
        { name: 'Soil pH & NPK Testing', category: 'Soil Science & Fertility', level: '70', target_level: '95', last_assessed_at: '2026-12-13', notes: 'Campus soil lab assessment.' },
        { name: 'Drip Irrigation Scheduling', category: 'Irrigation & Water Management', level: '55', target_level: '90', last_assessed_at: '2026-12-13', notes: 'Calculate crop water requirements.' },
      ],
    },
  },

  research_projects: {
    key: 'research_projects',
    label: 'Research Projects',
    singular: 'Research Project',
    filePrefix: 'ayuob-os-research-projects-template',
    icon: 'bi-eyedropper',
    description: 'Import research studies with hypotheses, datasets, questions, and timelines.',
    columns: [
      { key: 'title', header: 'Research Title', aliases: ['title', 'name', 'project'], required: true, type: 'string', instruction: 'Required. Research project title (max 300 chars).', example: 'Drought Risk Forecasting' },
      { key: 'status', header: 'Status', type: 'enum', allowedValues: RESEARCH_STATUSES, instruction: `One of: ${RESEARCH_STATUSES.join(', ')}. Default: Idea.`, example: 'Active' },
      { key: 'start_date', header: 'Start Date', aliases: ['start'], type: 'date', instruction: 'YYYY-MM-DD.', example: '2026-12-15' },
      { key: 'target_date', header: 'Target Date', aliases: ['deadline', 'end_date'], type: 'date', instruction: 'YYYY-MM-DD.', example: '2027-06-15' },
      { key: 'description', header: 'Abstract / Description', aliases: ['abstract', 'summary'], type: 'string', instruction: 'Overview and expected outcomes.', example: 'Investigating resilient methods for field deployment.' },
      { key: 'hypothesis', header: 'Hypothesis / Methodology', aliases: ['methodology'], type: 'string', instruction: 'Testable hypothesis or methodology summary.', example: 'Targeted intervention improves outcome by >15%.' },
      { key: 'research_questions', header: 'Research Questions', aliases: ['questions'], type: 'list', instruction: 'Semicolon separated questions.', example: 'What drives seasonal variance?; Which method scales best?' },
      { key: 'datasets', header: 'Datasets / Keywords', aliases: ['keywords', 'tags'], type: 'list', instruction: 'Comma or semicolon separated datasets or keywords.', example: 'Regional Survey 2026; Satellite Rainfall' },
    ],
    sampleRows: {
      tech: [
        { title: 'AI Climate Risk Prediction for Somalia', status: 'Active', start_date: '2026-12-15', target_date: '2027-06-15', description: 'AI forecasting for drought early warning.', hypothesis: 'Multi-modal satellite + station models reduce error by 20%.', research_questions: 'Which indicators predict drought 60 days ahead?', datasets: 'CHIRPS Rainfall; NDVI Satellite' },
      ],
      health_science: [
        { title: 'Maternal Antenatal Care Outcomes Study', status: 'Active', start_date: '2026-12-15', target_date: '2027-05-30', description: 'Cross-sectional study of antenatal visits and birth outcomes.', hypothesis: 'Early community health visits reduce complications by 25%.', research_questions: 'What barriers delay first-trimester visits?', datasets: 'Regional Clinic Cohort 2026' },
      ],
      agricultural_science: [
        { title: 'Biochar & Compost Soil Moisture Study', status: 'Active', start_date: '2026-12-15', target_date: '2027-06-01', description: 'Randomized field block study on soil water retention.', hypothesis: 'Biochar-compost blend retains 30% more soil moisture.', research_questions: 'How does amendment rate affect sorghum grain yield?', datasets: 'Campus Farm Trial Plots A–D' },
      ],
    },
  },

  papers: {
    key: 'papers',
    label: 'Research Papers',
    singular: 'Research Paper',
    filePrefix: 'ayuob-os-research-papers-template',
    icon: 'bi-file-earmark-richtext-fill',
    description: 'Import literature reading lists, references, and your manuscript pipeline.',
    columns: [
      { key: 'title', header: 'Paper Title', aliases: ['title', 'name'], required: true, type: 'string', instruction: 'Required. Manuscript or paper title (max 300 chars).', example: 'Advances in Clinical Triage' },
      { key: 'authors', header: 'Authors', type: 'string', instruction: 'Comma-separated author names.', example: 'A. Abdi, H. Mohamed' },
      { key: 'journal', header: 'Journal / Venue', aliases: ['venue', 'conference'], type: 'string', instruction: 'Journal, conference, or preprint server.', example: 'East African Medical Journal' },
      { key: 'status', header: 'Status', type: 'enum', allowedValues: PAPER_STATUSES, instruction: `One of: ${PAPER_STATUSES.join(', ')}. Default: Idea.`, example: 'Drafting' },
      { key: 'publication_date', header: 'Publication Date', aliases: ['date', 'pub_date'], type: 'date', instruction: 'YYYY-MM-DD.', example: '2027-03-01' },
      { key: 'doi', header: 'DOI', type: 'string', instruction: 'Optional DOI identifier.', example: '10.1000/xyz123' },
      { key: 'document_url', header: 'Document URL', aliases: ['url', 'pdf', 'link'], type: 'string', instruction: 'Link to PDF, arXiv, PubMed, or Overleaf.', example: '' },
      { key: 'research_project_title', header: 'Research Project (Optional)', aliases: ['project'], type: 'string', instruction: 'Optional. Exact title of existing Research Project to link.', example: '' },
      { key: 'abstract', header: 'Abstract', aliases: ['summary'], type: 'string', instruction: 'Brief abstract or reading notes.', example: 'Key findings and methodology overview.' },
    ],
    sampleRows: {
      tech: [
        { title: 'Efficient Transformers for Low-Resource NLP', authors: 'A. Adan Abdi', journal: 'arXiv Preprint', status: 'Drafting', publication_date: '2027-04-01', doi: '', document_url: '', research_project_title: '', abstract: 'Parameter-efficient fine-tuning for Somali text tasks.' },
      ],
      health_science: [
        { title: 'Community Health Workers in Maternal Prevention', authors: 'A. Hassan, M. Ali', journal: 'East African Health Review', status: 'In Progress', publication_date: '2027-05-01', doi: '', document_url: '', research_project_title: '', abstract: 'Systematic evaluation of community prenatal outreach.' },
      ],
      agricultural_science: [
        { title: 'Dryland Sorghum Resilience Under Deficit Irrigation', authors: 'F. Nur, A. Omar', journal: 'Journal of Arid Agronomy', status: 'Drafting', publication_date: '2027-06-01', doi: '', document_url: '', research_project_title: '', abstract: 'Field comparison of yield stability under reduced rainfall.' },
      ],
    },
  },

  notes: {
    key: 'notes',
    label: 'Notes',
    singular: 'Note',
    filePrefix: 'ayuob-os-notes-template',
    icon: 'bi-journal-text',
    description: 'Bulk import lecture summaries, study sheets, research notes, and ideas.',
    columns: [
      { key: 'title', header: 'Note Title', aliases: ['title', 'name', 'subject'], required: true, type: 'string', instruction: 'Required. Note heading (max 300 chars).', example: 'Cardiovascular Physiology Notes' },
      { key: 'category', header: 'Category', type: 'enum', allowedValues: NOTE_CATEGORIES, instruction: `One of: ${NOTE_CATEGORIES.join(', ')}. Default: Personal.`, example: 'Academic' },
      { key: 'content', header: 'Content', aliases: ['body', 'text', 'notes'], type: 'string', instruction: 'Plain text or Markdown content.', example: '## Key Points\n- Stroke volume & preload\n- Frank-Starling law' },
      { key: 'tags', header: 'Tags', aliases: ['labels'], type: 'list', instruction: 'Comma or semicolon separated tags.', example: 'Anatomy; Exam' },
      { key: 'pinned', header: 'Pinned', aliases: ['favorite', 'starred'], type: 'boolean', instruction: 'TRUE or FALSE. Default: FALSE.', example: 'FALSE' },
    ],
    sampleRows: {
      tech: [
        { title: 'REST API Security Checklist', category: 'Technical', content: '## Checklist\n- Validate payloads with Zod\n- Enforce RLS and user_id scoping', tags: 'Security; API', pinned: 'TRUE' },
      ],
      health_science: [
        { title: 'Pharmacology Beta-Blockers Summary', category: 'Academic', content: '## Mechanism\n- Blocks beta-adrenergic receptors\n- Reduces heart rate & BP', tags: 'Pharmacology; Cardio', pinned: 'TRUE' },
      ],
      agricultural_science: [
        { title: 'NPK Deficiency Leaf Symptoms', category: 'Academic', content: '## Visual Guide\n- Nitrogen: yellowing older leaves\n- Phosphorus: purplish tint', tags: 'Soil; Agronomy', pinned: 'TRUE' },
      ],
    },
  },

  clients: {
    key: 'clients',
    label: 'Business Clients',
    singular: 'Client',
    filePrefix: 'ayuob-os-clients-template',
    icon: 'bi-people-fill',
    description: 'Import business client contacts, organizations, and statuses (Super Admin).',
    columns: [
      { key: 'name', header: 'Client Name', aliases: ['name', 'full_name', 'contact'], required: true, type: 'string', instruction: 'Required. Full name of client contact.', example: 'Dr. Ahmed Mohamed' },
      { key: 'company', header: 'Company / Organization', aliases: ['company', 'org', 'organization'], type: 'string', instruction: 'Organization or company name.', example: 'Baidoa University' },
      { key: 'email', header: 'Email', type: 'string', instruction: 'Valid email address (optional).', example: 'contact@example.com' },
      { key: 'phone', header: 'Phone', aliases: ['mobile', 'whatsapp'], type: 'string', instruction: 'Phone number with country code.', example: '+252 61 000 0000' },
      { key: 'status', header: 'Status', type: 'string', instruction: 'e.g. Active, Lead, VIP, Completed. Default: Active.', example: 'Active' },
      { key: 'notes', header: 'Notes', type: 'string', instruction: 'Project scope or engagement details.', example: 'School SaaS deployment client.' },
    ],
    sampleRows: {
      tech: [
        { name: 'Baidoa University IT Office', company: 'Baidoa University', email: 'it@university.edu.so', phone: '+252 61 500 0001', status: 'Active', notes: 'Campus web portal and student management.' },
      ],
      health_science: [
        { name: 'Regional Clinic Partner', company: 'Regional Health Center', email: 'clinic@example.com', phone: '+252 61 500 0002', status: 'Active', notes: 'Partner facility.' },
      ],
      agricultural_science: [
        { name: 'Farmers Cooperative', company: 'Bay Agri Coop', email: 'coop@example.com', phone: '+252 61 500 0003', status: 'Active', notes: 'Regional agricultural partner.' },
      ],
    },
  },

  transactions: {
    key: 'transactions',
    label: 'Business Transactions',
    singular: 'Transaction',
    filePrefix: 'ayuob-os-transactions-template',
    icon: 'bi-receipt-cutoff',
    description: 'Bulk import business revenue invoices and expense ledger records (Super Admin).',
    columns: [
      { key: 'type', header: 'Type', required: true, type: 'enum', allowedValues: TX_TYPES, instruction: 'Required. Must be "revenue" or "expense".', example: 'revenue' },
      { key: 'amount', header: 'Amount', aliases: ['total', 'price'], required: true, type: 'number', instruction: 'Required. Non-negative numeric amount.', example: '500' },
      { key: 'currency', header: 'Currency', type: 'string', instruction: '3-letter ISO code (USD, EUR, GBP, KES, SOS). Default: USD.', example: 'USD' },
      { key: 'category', header: 'Category', type: 'string', instruction: 'e.g. Development, Design, Consulting, Hosting, Marketing.', example: 'Development' },
      { key: 'transaction_date', header: 'Date', aliases: ['date'], required: true, type: 'date', instruction: 'YYYY-MM-DD.', example: '2026-12-13' },
      { key: 'description', header: 'Description', aliases: ['memo', 'notes'], type: 'string', instruction: 'Invoice number or payment description.', example: 'Milestone 2 website payment' },
    ],
    sampleRows: {
      tech: [
        { type: 'revenue', amount: '750', currency: 'USD', category: 'Development', transaction_date: '2026-12-10', description: 'E-MADAARIS milestone invoice #102' },
        { type: 'expense', amount: '45', currency: 'USD', category: 'Infrastructure', transaction_date: '2026-12-12', description: 'Cloud hosting & domain renewal' },
      ],
      health_science: [
        { type: 'revenue', amount: '300', currency: 'USD', category: 'Consulting', transaction_date: '2026-12-10', description: 'Health workshop honorarium' },
      ],
      agricultural_science: [
        { type: 'revenue', amount: '400', currency: 'USD', category: 'Consulting', transaction_date: '2026-12-10', description: 'Soil survey advisory' },
      ],
    },
  },

  achievements: {
    key: 'achievements',
    label: 'Achievements',
    singular: 'Achievement',
    filePrefix: 'ayuob-os-achievements-template',
    icon: 'bi-trophy-fill',
    description: 'Import awards, certificates, honors, and personal milestones.',
    columns: [
      { key: 'title', header: 'Achievement Title', aliases: ['title', 'name', 'award'], required: true, type: 'string', instruction: 'Required. Milestone or award title (max 200 chars).', example: 'Dean’s Honor List' },
      { key: 'category', header: 'Category', type: 'string', instruction: 'Completed Projects, Published Research, Completed Courses, Certificates, Awards, Major Milestones, Personal Achievements.', example: 'Awards' },
      { key: 'earned_at', header: 'Date Earned', aliases: ['date', 'earned'], type: 'date', instruction: 'YYYY-MM-DD.', example: '2026-12-01' },
      { key: 'description', header: 'Description', aliases: ['details', 'story'], type: 'string', instruction: 'Short story or impact of this milestone.', example: 'Recognized for top semester academic performance.' },
    ],
    sampleRows: {
      tech: [
        { title: 'Launched AYUOB OS Unified PWA', category: 'Completed Projects', earned_at: '2026-12-13', description: 'Built and deployed full-stack personal OS with Supabase & Vercel.' },
      ],
      health_science: [
        { title: 'Top Clinical OSCE Score', category: 'Awards', earned_at: '2026-12-05', description: 'Achieved 96% across all clinical examination stations.' },
      ],
      agricultural_science: [
        { title: 'Best Campus Agronomy Research Poster', category: 'Awards', earned_at: '2026-12-05', description: 'Recognized for dryland soil moisture trial findings.' },
      ],
    },
  },

  tracker: {
    key: 'tracker',
    label: 'Daily Tracker Schedule',
    singular: 'Tracker Row',
    filePrefix: 'ayuob-os-daily-tracker-template',
    icon: 'bi-calendar2-check-fill',
    description: 'Bulk import projects, lessons, or daily habits with assigned days of the week and monthly targets.',
    columns: [
      { key: 'title', header: 'Tracker Title', aliases: ['title', 'name', 'project', 'lesson', 'habit'], required: true, type: 'string', instruction: 'Required. Name of the project, lesson, or habit to track daily.', example: 'Learn Python in 60 Minutes' },
      { key: 'item_type', header: 'Type', aliases: ['type', 'category'], type: 'enum', allowedValues: ['project', 'lesson', 'habit'], instruction: 'One of: project, lesson, habit. Default: project.', example: 'lesson' },
      { key: 'assigned_days_text', header: 'Assigned Days', aliases: ['days', 'schedule', 'weekdays'], type: 'string', instruction: 'Comma-separated days (Sun, Mon, Tue, Wed, Thu, Fri, Sat) or "Every day" / "Weekdays". Default: Every day.', example: 'Mon, Tue, Wed, Thu, Fri' },
      { key: 'monthly_target', header: 'Monthly Target (Days)', aliases: ['target', 'goal_days'], type: 'number', instruction: 'Number from 1 to 31 (days to complete per month). Default: 20.', example: '20' },
      { key: 'only_month', header: 'Only Month (Optional)', aliases: ['month'], type: 'string', instruction: 'Optional YYYY-MM (e.g. 2026-12) to limit this tracker to one month only. Leave blank for all months.', example: '' },
      { key: 'color', header: 'Color Hex (Optional)', aliases: ['colour'], type: 'string', instruction: 'Optional hex color like #22c55e, #2563eb, #7c3aed, #f59e0b.', example: '#22c55e' },
    ],
    sampleRows: {
      tech: [
        { title: 'AYUOB OS Development', item_type: 'project', assigned_days_text: 'Mon, Tue, Wed, Thu, Fri', monthly_target: '22', only_month: '', color: '#22c55e' },
        { title: 'Python & AI Study Lessons', item_type: 'lesson', assigned_days_text: 'Every day', monthly_target: '25', only_month: '', color: '#2563eb' },
      ],
      health_science: [
        { title: 'Human Anatomy Revision', item_type: 'lesson', assigned_days_text: 'Every day', monthly_target: '26', only_month: '', color: '#ef4444' },
        { title: 'OSCE Clinical Skills Practice', item_type: 'project', assigned_days_text: 'Sun, Tue, Thu', monthly_target: '14', only_month: '', color: '#14b8a6' },
      ],
      agricultural_science: [
        { title: 'Agronomy Field & Soil Log', item_type: 'project', assigned_days_text: 'Mon, Wed, Fri, Sat', monthly_target: '18', only_month: '', color: '#22c55e' },
        { title: 'Crop Science Daily Study', item_type: 'lesson', assigned_days_text: 'Every day', monthly_target: '24', only_month: '', color: '#0ea5e9' },
      ],
    },
  },
};
