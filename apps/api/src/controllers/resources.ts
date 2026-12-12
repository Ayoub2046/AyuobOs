import { genericCrud } from './generic.js';
import { getAdmin } from '../services/supabase.js';
import { AppError } from '../utils/response.js';
import {
  calendarCreate, calendarUpdate, goalCreate, goalUpdate,
  learningPathCreate, courseCreate, sessionCreate, skillCreate,
  researchProjectCreate, paperCreate, experimentCreate,
  noteCreate, noteUpdate, clientCreate, transactionCreate, achievementCreate,
  patchSchema,
} from '../validators/schemas.js';

export const calendarController = genericCrud({
  table: 'calendar_events', entity: 'calendar event',
  createSchema: calendarCreate, updateSchema: calendarUpdate,
  list: {
    table: 'calendar_events',
    allowedSort: ['start_at', 'created_at', 'title'],
    defaultSort: 'start_at',
    searchColumns: ['title', 'description', 'location'],
    allowedFilters: ['type', 'project_id', 'task_id'],
    dateColumn: 'start_at',
  },
});

export const goalsController = genericCrud({
  table: 'goals', entity: 'goal', createSchema: goalCreate, updateSchema: goalUpdate,
  list: {
    table: 'goals',
    allowedSort: ['created_at', 'target_date', 'title', 'category', 'progress'],
    defaultSort: 'created_at',
    searchColumns: ['title', 'description', 'success_criteria'],
    allowedFilters: ['category', 'status'],
  },
});

export const learningPathsController = genericCrud({
  table: 'learning_paths', entity: 'learning path',
  createSchema: learningPathCreate, updateSchema: patchSchema,
  list: { table: 'learning_paths', allowedSort: ['created_at', 'title', 'progress'], defaultSort: 'created_at', allowedFilters: ['category', 'status'] },
});

export const coursesController = genericCrud({
  table: 'courses', entity: 'course',
  createSchema: courseCreate, updateSchema: patchSchema,
  list: { table: 'courses', allowedSort: ['created_at', 'title', 'progress', 'completed_at'], defaultSort: 'created_at', allowedFilters: ['learning_path_id', 'category', 'status'] },
});

export const learningSessionsController = genericCrud({
  table: 'learning_sessions', entity: 'learning session',
  createSchema: sessionCreate, updateSchema: patchSchema,
  list: { table: 'learning_sessions', allowedSort: ['session_date', 'created_at', 'duration_minutes'], defaultSort: 'session_date', dateColumn: 'session_date', allowedFilters: ['course_id', 'learning_path_id'] },
});

export const skillsController = genericCrud({
  table: 'skills', entity: 'skill',
  createSchema: skillCreate, updateSchema: patchSchema,
  list: { table: 'skills', allowedSort: ['name', 'level', 'created_at'], defaultSort: 'name', allowedFilters: ['category'], searchColumns: ['name', 'category'] },
});

export const researchProjectsController = genericCrud({
  table: 'research_projects', entity: 'research project',
  createSchema: researchProjectCreate, updateSchema: patchSchema,
  list: { table: 'research_projects', allowedSort: ['created_at', 'title', 'target_date'], defaultSort: 'created_at', allowedFilters: ['status'], searchColumns: ['title', 'description', 'hypothesis'] },
});

export const papersController = genericCrud({
  table: 'research_papers', entity: 'research paper',
  createSchema: paperCreate, updateSchema: patchSchema,
  list: { table: 'research_papers', allowedSort: ['created_at', 'publication_date', 'title'], defaultSort: 'created_at', allowedFilters: ['research_project_id', 'status'], searchColumns: ['title', 'authors', 'abstract', 'journal', 'doi'] },
});

export const experimentsController = genericCrud({
  table: 'research_experiments', entity: 'experiment',
  createSchema: experimentCreate, updateSchema: patchSchema,
  list: { table: 'research_experiments', allowedSort: ['created_at', 'run_at', 'title'], defaultSort: 'created_at', allowedFilters: ['research_project_id', 'status'] },
});

export const notesController = genericCrud({
  table: 'notes', entity: 'note', createSchema: noteCreate, updateSchema: noteUpdate,
  list: {
    table: 'notes',
    allowedSort: ['updated_at', 'created_at', 'title', 'pinned'],
    defaultSort: 'updated_at',
    searchColumns: ['title', 'content'],
    allowedFilters: ['category', 'project_id', 'task_id', 'pinned', 'archived'],
  },
  embedTags: { table: 'note_tags', column: 'note_id', field: 'tag' },
  stripFields: ['tags'],
  afterCreate: async (record, original, req) => {
    const tags = (original.tags as string[] | undefined) ?? [];
    if (!tags.length) return;
    const { error } = await getAdmin().from('note_tags').insert([...new Set(tags)].map((tag) => ({ user_id: req.userId, note_id: record.id, tag })));
    if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
  },
  afterUpdate: async (record, original, req) => {
    if (!Array.isArray(original.tags)) return;
    const db = getAdmin();
    const noteId = String(record.id);
    const { error: delError } = await db.from('note_tags').delete().eq('note_id', noteId).eq('user_id', req.userId);
    if (delError) throw new AppError(delError.message, 500, 'DATABASE_ERROR');
    const tags = [...new Set((original.tags as string[]).filter(Boolean))];
    if (tags.length) {
      const { error } = await db.from('note_tags').insert(tags.map((tag) => ({ user_id: req.userId, note_id: noteId, tag })));
      if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    }
  },
});

export const clientsController = genericCrud({
  table: 'clients', entity: 'client', createSchema: clientCreate, updateSchema: patchSchema,
  list: { table: 'clients', allowedSort: ['created_at', 'name', 'status'], defaultSort: 'name', allowedFilters: ['status'], searchColumns: ['name', 'company', 'email'] },
});

export const transactionsController = genericCrud({
  table: 'business_transactions', entity: 'transaction',
  createSchema: transactionCreate, updateSchema: patchSchema,
  list: { table: 'business_transactions', allowedSort: ['transaction_date', 'created_at', 'amount'], defaultSort: 'transaction_date', dateColumn: 'transaction_date', allowedFilters: ['type', 'category', 'project_id', 'client_id'] },
});

export const achievementsController = genericCrud({
  table: 'achievements', entity: 'achievement',
  createSchema: achievementCreate, updateSchema: patchSchema,
  list: { table: 'achievements', allowedSort: ['earned_at', 'created_at', 'title'], defaultSort: 'earned_at', allowedFilters: ['category', 'source'], searchColumns: ['title', 'description'] },
});
