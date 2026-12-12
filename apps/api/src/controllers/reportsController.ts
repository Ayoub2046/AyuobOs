import type { Request, Response } from 'express';
import { allRecords } from '../services/crud.js';
import { getAdmin } from '../services/supabase.js';
import { parse } from '../utils/validate.js';
import { reportExportCreate } from '../validators/schemas.js';
import { ok, AppError } from '../utils/response.js';

type Column = { key: string; label: string };
type Row = Record<string, unknown>;

export const reportsController = {
  async generate(req: Request, res: Response) {
    const type = String(req.params.type ?? 'tasks');
    const q = req.query as Record<string, string>;
    const to = q.to ? new Date(q.to) : new Date();
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    const fromISO = from.toISOString();
    const toISO = to.toISOString();
    const within = (v: unknown) => typeof v === 'string' && v >= fromISO && v <= toISO;

    let title = 'Report';
    let columns: Column[] = [];
    let rows: Row[] = [];
    let summary: { label: string; value: string | number }[] = [];

    switch (type) {
      case 'tasks': {
        const data = await allRecords<Row>('tasks', req.userId);
        const filtered = data.filter((r) => within(r.completed_at) || (r.due_date && String(r.due_date) >= fromISO.slice(0, 10) && String(r.due_date) <= toISO.slice(0, 10)));
        title = 'Tasks report';
        columns = [{ key: 'title', label: 'Task' }, { key: 'status', label: 'Status' }, { key: 'priority', label: 'Priority' }, { key: 'due_date', label: 'Due date' }, { key: 'completed_at', label: 'Completed' }];
        rows = filtered;
        summary = [
          { label: 'Tasks in range', value: filtered.length },
          { label: 'Completed', value: filtered.filter((r) => r.status === 'Completed').length },
          { label: 'Pending', value: filtered.filter((r) => !['Completed', 'Cancelled'].includes(String(r.status))).length },
        ];
        break;
      }
      case 'projects': {
        const data = await allRecords<Row>('projects', req.userId);
        title = 'Projects report';
        columns = [{ key: 'name', label: 'Project' }, { key: 'category', label: 'Category' }, { key: 'status', label: 'Status' }, { key: 'priority', label: 'Priority' }, { key: 'progress', label: 'Progress %' }, { key: 'deadline', label: 'Deadline' }];
        rows = data;
        summary = [
          { label: 'Projects', value: data.length },
          { label: 'Active', value: data.filter((r) => !['Completed', 'Archived'].includes(String(r.status))).length },
          { label: 'Completed', value: data.filter((r) => r.status === 'Completed').length },
        ];
        break;
      }
      case 'goals': {
        const data = await allRecords<Row>('goals', req.userId);
        title = 'Goals report';
        columns = [{ key: 'title', label: 'Goal' }, { key: 'category', label: 'Category' }, { key: 'status', label: 'Status' }, { key: 'progress', label: 'Progress %' }, { key: 'target_date', label: 'Target date' }];
        rows = data;
        summary = [
          { label: 'Goals', value: data.length },
          { label: 'Completed', value: data.filter((r) => r.status === 'Completed').length },
          { label: 'In progress', value: data.filter((r) => r.status === 'In Progress').length },
        ];
        break;
      }
      case 'learning': {
        const data = (await allRecords<Row>('learning_sessions', req.userId)).filter((r) => within(`${r.session_date}T12:00:00Z`));
        title = 'Learning report';
        columns = [{ key: 'title', label: 'Session' }, { key: 'session_date', label: 'Date' }, { key: 'duration_minutes', label: 'Minutes' }, { key: 'notes', label: 'Notes' }];
        rows = data;
        summary = [
          { label: 'Sessions', value: data.length },
          { label: 'Study hours', value: (data.reduce((s, r) => s + Number(r.duration_minutes || 0), 0) / 60).toFixed(1) },
        ];
        break;
      }
      case 'focus': {
        const data = (await allRecords<Row>('focus_sessions', req.userId)).filter((r) => within(r.started_at));
        title = 'Focus report';
        columns = [{ key: 'session_type', label: 'Type' }, { key: 'duration_minutes', label: 'Minutes' }, { key: 'started_at', label: 'Started' }, { key: 'completed', label: 'Completed' }];
        rows = data;
        summary = [
          { label: 'Sessions', value: data.length },
          { label: 'Focus hours', value: (data.filter((r) => r.session_type === 'focus').reduce((s, r) => s + Number(r.duration_minutes || 0), 0) / 60).toFixed(1) },
        ];
        break;
      }
      case 'business': {
        const data = (await allRecords<Row>('business_transactions', req.userId)).filter((r) => within(`${r.transaction_date}T12:00:00Z`));
        title = req.isOwner ? 'JSOM TECH financial report (private)' : 'Business financial report (private)';
        columns = [{ key: 'transaction_date', label: 'Date' }, { key: 'type', label: 'Type' }, { key: 'category', label: 'Category' }, { key: 'description', label: 'Description' }, { key: 'amount', label: 'Amount' }, { key: 'currency', label: 'Currency' }];
        rows = data;
        const revenue = data.filter((r) => r.type === 'revenue').reduce((s, r) => s + Number(r.amount || 0), 0);
        const expense = data.filter((r) => r.type === 'expense').reduce((s, r) => s + Number(r.amount || 0), 0);
        summary = [{ label: 'Revenue', value: revenue.toFixed(2) }, { label: 'Expenses', value: expense.toFixed(2) }, { label: 'Net', value: (revenue - expense).toFixed(2) }];
        break;
      }
      case 'achievements': {
        const data = (await allRecords<Row>('achievements', req.userId)).filter((r) => within(r.earned_at));
        title = 'Achievements report';
        columns = [{ key: 'title', label: 'Achievement' }, { key: 'category', label: 'Category' }, { key: 'source', label: 'Source' }, { key: 'earned_at', label: 'Earned' }];
        rows = data;
        summary = [{ label: 'Achievements', value: data.length }];
        break;
      }
      default:
        throw new AppError('Unknown report type', 400, 'INVALID_REPORT_TYPE');
    }

    ok(res, { type, title, generated_at: new Date().toISOString(), period: { from: fromISO, to: toISO }, columns, rows, summary });
  },

  async history(req: Request, res: Response) {
    const { data, error } = await getAdmin()
      .from('activity_logs')
      .select('id, metadata, created_at')
      .eq('user_id', req.userId)
      .eq('entity_type', 'report')
      .eq('action', 'exported')
      .order('created_at', { ascending: false })
      .limit(25);
    if (error) throw new AppError(error.message, 500, 'DATABASE_ERROR');
    const items = (data ?? []).map((row) => {
      const m = (row.metadata && typeof row.metadata === 'object') ? (row.metadata as Record<string, unknown>) : {};
      return {
        id: row.id,
        name: typeof m.name === 'string' ? m.name : 'Report',
        type: typeof m.type === 'string' ? m.type : 'tasks',
        format: typeof m.format === 'string' ? m.format : 'CSV',
        rows: typeof m.rows === 'number' ? m.rows : 0,
        generated_at: row.created_at,
      };
    });
    ok(res, items);
  },

  async recordExport(req: Request, res: Response) {
    const values = parse(reportExportCreate, req.body);
    const { data, error } = await getAdmin()
      .from('activity_logs')
      .insert({
        user_id: req.userId,
        action: 'exported',
        entity_type: 'report',
        entity_id: null,
        metadata: values,
      })
      .select('id, metadata, created_at')
      .single();
    if (error) throw new AppError(error.message, 400, 'DATABASE_ERROR');
    ok(res, {
      id: data.id,
      ...values,
      generated_at: data.created_at,
    }, undefined, 201);
  },
};
