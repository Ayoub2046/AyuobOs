import { useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ResourceManager, { type Field, type Column } from '../../components/ui/ResourceManager';
import { useApiData, useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import StatCard from '../../components/ui/StatCard';
import { BarChart, DoughnutChart } from '../../components/charts';
import type { BusinessTransaction, Client, Note, Project, Task, UserSettings } from '../../types';
import { useToast } from '../../components/ui/Toast';

const clientFields: Field[] = [
  { key: 'name', label: 'Client name', required: true },
  { key: 'company', label: 'Company' }, { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' },
  { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Prospect', 'Inactive'] },
  { key: 'notes', label: 'Notes', type: 'textarea' },
];
const transactionFields: Field[] = [
  { key: 'type', label: 'Type', type: 'select', options: ['revenue', 'expense'], required: true },
  { key: 'category', label: 'Category' }, { key: 'amount', label: 'Amount', type: 'number', required: true },
  { key: 'currency', label: 'Currency', initial: 'USD' },
  { key: 'transaction_date', label: 'Date', type: 'date' },
  { key: 'description', label: 'Description', type: 'textarea' },
];
const projectFields: Field[] = [
  { key: 'name', label: 'Project', required: true }, { key: 'category', label: 'Category', initial: 'Business' },
  { key: 'status', label: 'Status', type: 'select', options: ['Idea', 'Planning', 'In Progress', 'On Hold', 'In Review', 'Completed', 'Archived'] },
  { key: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Medium', 'High', 'Critical'] },
  { key: 'deadline', label: 'Deadline', type: 'date' }, { key: 'description', label: 'Description', type: 'textarea' },
];
const taskFields: Field[] = [
  { key: 'title', label: 'Assignment', required: true }, { key: 'category', label: 'Category', initial: 'Business' },
  { key: 'status', label: 'Status', type: 'select', options: ['To Do', 'In Progress', 'Review', 'Completed', 'Cancelled'] },
  { key: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Medium', 'High', 'Critical'] },
  { key: 'due_date', label: 'Due date', type: 'date' },
];
const ideaFields: Field[] = [
  { key: 'title', label: 'Idea title', required: true }, { key: 'category', label: 'Category', initial: 'Business' },
  { key: 'tags', label: 'Tags (one per line)', type: 'list' },
  { key: 'pinned', label: 'Pinned', type: 'checkbox' },
  { key: 'content', label: 'Details (Markdown)', type: 'textarea' },
];

const clientColumns: Column[] = [{ key: 'name', label: 'Client', render: (r: Client) => <span className="fw-semibold small">{r.name}</span> }, { key: 'company', label: 'Company' }, { key: 'email', label: 'Email' }, { key: 'status', label: 'Status' }];
const transactionColumns: Column[] = [
  { key: 'transaction_date', label: 'Date', render: (r: BusinessTransaction) => new Date(r.transaction_date).toLocaleDateString() },
  { key: 'type', label: 'Type', render: (r: BusinessTransaction) => <span className={`badge ${r.type === 'revenue' ? 'bg-success-subtle text-success-emphasis' : 'bg-danger-subtle text-danger-emphasis'}`}>{r.type}</span> },
  { key: 'category', label: 'Category' }, { key: 'description', label: 'Description' },
  { key: 'amount', label: 'Amount', render: (r: BusinessTransaction) => `${Number(r.amount).toFixed(2)} ${r.currency}` },
];
const projectColumns: Column[] = [{ key: 'name', label: 'Project', render: (r: Project) => <a className="small fw-semibold" href={`/projects/${r.id}`}>{r.name}</a> }, { key: 'status', label: 'Status' }, { key: 'priority', label: 'Priority' }, { key: 'deadline', label: 'Deadline', render: (r: Project) => r.deadline ? new Date(r.deadline).toLocaleDateString() : '—' }];
const taskColumns: Column[] = [{ key: 'title', label: 'Assignment', render: (r: Task) => <a className="small fw-semibold" href={`/tasks/${r.id}`}>{r.title}</a> }, { key: 'status', label: 'Status' }, { key: 'priority', label: 'Priority' }, { key: 'due_date', label: 'Due', render: (r: Task) => r.due_date ? new Date(r.due_date).toLocaleDateString() : '—' }];
const ideaColumns: Column[] = [{ key: 'title', label: 'Idea', render: (r: Note) => <span className="fw-semibold small">{r.title}</span> }, { key: 'content', label: 'Details' }];

export default function BusinessPage() {
  const [tab, setTab] = useState<'overview' | 'projects' | 'clients' | 'assignments' | 'finance' | 'ideas'>('overview');
  const settings = useApiData<UserSettings>('/api/profile/settings');
  const transactions = useApiList<BusinessTransaction>('/api/business/transactions', { page_size: 300 });
  const toast = useToast();
  const enabled = settings.data?.financial_modules_enabled === true;

  const finance = useMemo(() => {
    const monthly: Record<string, { revenue: number; expense: number }> = {};
    for (const t of transactions.items) {
      const key = t.transaction_date.slice(0, 7);
      monthly[key] ??= { revenue: 0, expense: 0 };
      monthly[key][t.type] += Number(t.amount);
    }
    const months = Object.keys(monthly).sort().slice(-6);
    const revenue = transactions.items.filter((t) => t.type === 'revenue').reduce((s, t) => s + Number(t.amount), 0);
    const expense = transactions.items.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
    return { monthly, months, revenue, expense, net: revenue - expense };
  }, [transactions.items]);

  async function enableFinance() {
    try { await api.patch('/api/profile/settings', { financial_modules_enabled: true }); await settings.reload(); toast.success('Private finance modules enabled'); }
    catch (err) { toast.error('Could not enable finance modules', err instanceof Error ? err.message : undefined); }
  }

  return (
    <ProtectedRoute>
      <AppShell title="Business" subtitle="JSOM TECH workspace — private by default" breadcrumbs={['Business']}>
        <ul className="nav nav-tabs border-ayuob mb-3">
          {([['overview', 'Overview'], ['projects', 'Business projects'], ['clients', 'Clients'], ['assignments', 'Assignments'], ['finance', 'Revenue & expenses'], ['ideas', 'Business ideas']] as const).map(([key, label]) => (
            <li className="nav-item" key={key}><button className={`nav-link ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}>{label}</button></li>
          ))}
        </ul>

        {tab === 'overview' && (
          <>
            <div className="row g-3 mb-3">
              <div className="col-6 col-lg-3"><StatCard label="Business projects" value="—" icon="bi-briefcase" hint="See Business projects tab" /></div>
              <div className="col-6 col-lg-3"><StatCard label="Clients" value="—" icon="bi-people" hint="See Clients tab" /></div>
              <div className="col-6 col-lg-3"><StatCard label="Revenue (private)" value={enabled ? finance.revenue.toFixed(2) : 'Hidden'} icon="bi-graph-up-arrow" hint={enabled ? 'All recorded revenue' : 'Enable finance modules'} /></div>
              <div className="col-6 col-lg-3"><StatCard label="Net (private)" value={enabled ? finance.net.toFixed(2) : 'Hidden'} icon="bi-cash-coin" hint="Revenue minus expenses" /></div>
            </div>
            <div className="card-ayuob"><div className="card-header">Workspace sections</div><div className="card-body">
              <div className="row g-3">
                {[['projects', 'bi-kanban', 'Business projects'], ['clients', 'bi-people', 'Client records'], ['assignments', 'bi-check2-square', 'Assignments & services'], ['finance', 'bi-currency-dollar', 'Finance (optional)'], ['ideas', 'bi-lightbulb', 'Business ideas']].map(([key, icon, label]) => (
                  <div className="col-6 col-lg-4" key={key}><button className="card-ayuob p-3 w-100 h-100 text-start border-0" onClick={() => setTab(key as typeof tab)}><i className={`bi ${icon} fs-4 d-block mb-2`} style={{ color: '#002244' }} /><span className="small fw-semibold">{label}</span></button></div>
                ))}
              </div>
              <div className="alert alert-info small mt-4 mb-0">Business finances are stored separately from personal data and remain hidden until you explicitly enable them in Settings.</div>
            </div></div>
          </>
        )}

        {tab === 'projects' && <ResourceManager<Project> title="Business projects" path="/api/projects" fields={projectFields} columns={projectColumns} query={{ category: 'Business', page_size: 100 }} icon="bi-briefcase" initial={{ category: 'Business' }} />}
        {tab === 'clients' && <ResourceManager<Client> title="Clients" path="/api/business/clients" fields={clientFields} columns={clientColumns} query={{ page_size: 100 }} icon="bi-people" />}
        {tab === 'assignments' && <ResourceManager<Task> title="Assignments" path="/api/tasks" fields={taskFields} columns={taskColumns} query={{ category: 'Business', page_size: 100 }} icon="bi-check2-square" initial={{ category: 'Business' }} />}

        {tab === 'finance' && (!enabled ? (
          <div className="card-ayuob"><div className="card-body"><div className="empty-state"><i className="bi bi-lock" /><h5>Private finance modules are off</h5><p>No revenue or expense data is shown until you enable it yourself.</p><button className="btn btn-accent" onClick={() => void enableFinance()}>Enable private finance modules</button></div></div></div>
        ) : (
          <>
            <div className="row g-3 mb-3">
              <div className="col-md-4"><StatCard label="Total revenue" value={finance.revenue.toFixed(2)} icon="bi-arrow-up-right" /></div>
              <div className="col-md-4"><StatCard label="Total expenses" value={finance.expense.toFixed(2)} icon="bi-arrow-down-right" /></div>
              <div className="col-md-4"><StatCard label="Net" value={finance.net.toFixed(2)} icon="bi-cash-stack" /></div>
            </div>
            <div className="row g-3 mb-3">
              <div className="col-lg-8"><div className="card-ayuob"><div className="card-header">Monthly revenue</div><div className="card-body"><BarChart labels={finance.months} values={finance.months.map((m) => finance.monthly[m].revenue)} label="Revenue" height={220} color="#97F827" /></div></div></div>
              <div className="col-lg-4"><div className="card-ayuob"><div className="card-header">Monthly expenses</div><div className="card-body"><DoughnutChart labels={finance.months} values={finance.months.map((m) => finance.monthly[m].expense)} height={220} /></div></div></div>
            </div>
            <ResourceManager<BusinessTransaction> title="Transactions" path="/api/business/transactions" fields={transactionFields} columns={transactionColumns} query={{ page_size: 200, sort: 'transaction_date', dir: 'desc' }} icon="bi-currency-exchange" />
          </>
        ))}

        {tab === 'ideas' && <ResourceManager<Note> title="Business ideas & notes" path="/api/notes" fields={ideaFields} columns={ideaColumns} query={{ category: 'Business', page_size: 100 }} icon="bi-lightbulb" initial={{ category: 'Business' }} />}
      </AppShell>
    </ProtectedRoute>
  );
}
