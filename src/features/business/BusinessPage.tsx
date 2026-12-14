import { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ResourceManager, { type Field, type Column } from '../../components/ui/ResourceManager';
import { useApiData, useApiList } from '../../hooks/useApi';
import { useAuth } from '../../hooks/useAuth';
import { useBusinessLogoUrl } from '../../services/businessLogo';
import PastelStatCard from '../../components/ui/PastelStatCard';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import BusinessLogoManager from '../../components/business/BusinessLogoManager';
import { BarChart, DoughnutChart, MultiLineChart } from '../../components/charts';
import type { BusinessTransaction, Client, Note, Project, Task, UserSettings } from '../../types';
import { useToast } from '../../components/ui/Toast';

const clientFields: Field[] = [
  { key: 'name', label: 'Client name', required: true },
  { key: 'company', label: 'Company' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Prospect', 'Inactive'] },
  { key: 'notes', label: 'Notes', type: 'textarea' },
];
const transactionFields: Field[] = [
  { key: 'type', label: 'Type', type: 'select', options: ['revenue', 'expense'], required: true },
  { key: 'category', label: 'Category' },
  { key: 'amount', label: 'Amount', type: 'number', required: true },
  { key: 'currency', label: 'Currency', initial: 'USD' },
  { key: 'transaction_date', label: 'Date', type: 'date' },
  { key: 'description', label: 'Description', type: 'textarea' },
];
const projectFields: Field[] = [
  { key: 'name', label: 'Project', required: true },
  { key: 'category', label: 'Category', initial: 'Business' },
  { key: 'status', label: 'Status', type: 'select', options: ['Idea', 'Planning', 'In Progress', 'On Hold', 'In Review', 'Completed', 'Archived'] },
  { key: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Medium', 'High', 'Critical'] },
  { key: 'deadline', label: 'Deadline', type: 'date' },
  { key: 'description', label: 'Description', type: 'textarea' },
];
const taskFields: Field[] = [
  { key: 'title', label: 'Assignment', required: true },
  { key: 'category', label: 'Category', initial: 'Business' },
  { key: 'status', label: 'Status', type: 'select', options: ['To Do', 'In Progress', 'Review', 'Completed', 'Cancelled'] },
  { key: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Medium', 'High', 'Critical'] },
  { key: 'due_date', label: 'Due date', type: 'date' },
];
const ideaFields: Field[] = [
  { key: 'title', label: 'Idea title', required: true },
  { key: 'category', label: 'Category', initial: 'Business' },
  { key: 'tags', label: 'Tags (one per line)', type: 'list' },
  { key: 'pinned', label: 'Pinned', type: 'checkbox' },
  { key: 'content', label: 'Details (Markdown)', type: 'textarea' },
];

const clientColumns: Column[] = [
  { key: 'name', label: 'Client', render: (r: Client) => <span className="fw-semibold small">{r.name}</span> },
  { key: 'company', label: 'Company' },
  { key: 'email', label: 'Email' },
  { key: 'status', label: 'Status' },
];
const transactionColumns: Column[] = [
  { key: 'transaction_date', label: 'Date', render: (r: BusinessTransaction) => new Date(r.transaction_date).toLocaleDateString() },
  {
    key: 'type',
    label: 'Type',
    render: (r: BusinessTransaction) => (
      <span className={`badge ${r.type === 'revenue' ? 'bg-success-subtle text-success-emphasis' : 'bg-danger-subtle text-danger-emphasis'}`}>
        {r.type}
      </span>
    ),
  },
  { key: 'category', label: 'Category' },
  { key: 'description', label: 'Description' },
  { key: 'amount', label: 'Amount', render: (r: BusinessTransaction) => `${Number(r.amount).toFixed(2)} ${r.currency}` },
];
const projectColumns: Column[] = [
  { key: 'name', label: 'Project', render: (r: Project) => <a className="small fw-semibold text-decoration-none" href={`/projects/${r.id}`}>{r.name}</a> },
  { key: 'status', label: 'Status' },
  { key: 'priority', label: 'Priority' },
  { key: 'deadline', label: 'Deadline', render: (r: Project) => r.deadline ? new Date(r.deadline).toLocaleDateString() : '—' },
];
const taskColumns: Column[] = [
  { key: 'title', label: 'Assignment', render: (r: Task) => <a className="small fw-semibold text-decoration-none" href={`/tasks/${r.id}`}>{r.title}</a> },
  { key: 'status', label: 'Status' },
  { key: 'priority', label: 'Priority' },
  { key: 'due_date', label: 'Due', render: (r: Task) => r.due_date ? new Date(r.due_date).toLocaleDateString() : '—' },
];
const ideaColumns: Column[] = [
  { key: 'title', label: 'Idea', render: (r: Note) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'content', label: 'Details' },
];

const services = [
  { title: 'Web Development', icon: 'bi-code-slash', color: '#2563eb' },
  { title: 'App Development', icon: 'bi-phone-fill', color: '#2563eb' },
  { title: 'UI/UX Design', icon: 'bi-palette-fill', color: '#15803d', featured: true },
  { title: 'Digital Marketing', icon: 'bi-megaphone-fill', color: '#2563eb' },
  { title: 'AI Solutions', icon: 'bi-cpu-fill', color: '#2563eb' },
  { title: 'IT Consulting', icon: 'bi-headset', color: '#0c2444' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtMoney(amount: number): string {
  return `$${amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function fmtCompact(amount: number): string {
  if (amount >= 1000) return `$${(amount / 1000).toFixed(1)}K`;
  return fmtMoney(amount);
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diff / 60000));
  if (mins < 60) return `${mins || 1}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? '1d ago' : `${days}d ago`;
}

function WorkspaceLogo({
  brandName,
  isOwner,
  logoPath,
  onEdit,
}: {
  brandName: string;
  isOwner: boolean;
  logoPath?: string | null;
  onEdit?: () => void;
}) {
  const logoUrl = useBusinessLogoUrl(logoPath);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  const showImage = Boolean(logoUrl && !imgError);
  const initials = isOwner
    ? 'JS'
    : brandName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('') || 'MB';

  return (
    <button
      type="button"
      className={`jsom-logo-box jsom-logo-box-interactive ${showImage ? 'jsom-logo-box-has-img' : ''}`}
      onClick={onEdit}
      title="Update business logo"
      aria-label="Update business logo"
    >
      {showImage ? (
        <img
          src={logoUrl!}
          alt={`${brandName} logo`}
          className="jsom-logo-box-img"
          onError={() => setImgError(true)}
        />
      ) : (
        <>
          <svg viewBox="0 0 80 54" width="64" height="44" aria-hidden="true">
            <text x="8" y="39" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="34" fill="#0c2444">{initials}</text>
            <path d="M10 42 C 28 48, 52 40, 72 16" fill="none" stroke="#97f827" strokeWidth="5" strokeLinecap="round" />
          </svg>
          <div className="fw-bold text-truncate" style={{ fontSize: '0.68rem', color: '#0c2444', letterSpacing: '0.03em', maxWidth: 88 }}>{brandName}</div>
          <div style={{ fontSize: '0.45rem', color: '#64748b' }}>{isOwner ? 'We Build Your Digital Future' : 'Private Workspace'}</div>
        </>
      )}
      <span className="jsom-logo-edit-badge" aria-hidden="true">
        <i className="bi bi-camera-fill" />
      </span>
    </button>
  );
}

type Tab = 'overview' | 'projects' | 'clients' | 'assignments' | 'finance' | 'ideas';

export default function BusinessPage() {
  return (
    <ProtectedRoute ownerOnly>
      <BusinessPageContent />
    </ProtectedRoute>
  );
}

function BusinessPageContent() {
  const { profile, settings: authSettings, updateSettings } = useAuth();
  const isOwner = profile?.is_owner === true;
  const brandName = isOwner ? 'JSOM TECH' : (profile?.company?.trim() || 'My Business');
  const [tab, setTab] = useState<Tab>('overview');
  const [perfRange, setPerfRange] = useState<12 | 6>(12);
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const settings = useApiData<UserSettings>('/api/profile/settings');
  const bizProjects = useApiList<Project>('/api/projects', { category: 'Business', page_size: 100, sort: 'updated_at', dir: 'desc' });
  const clients = useApiList<Client>('/api/business/clients', { page_size: 100, sort: 'created_at', dir: 'desc' });
  const bizTasks = useApiList<Task>('/api/tasks', { category: 'Business', page_size: 100, sort: 'updated_at', dir: 'desc' });
  const transactions = useApiList<BusinessTransaction>('/api/business/transactions', { page_size: 300, sort: 'transaction_date', dir: 'desc' });
  const toast = useToast();
  const enabled = (authSettings?.financial_modules_enabled ?? settings.data?.financial_modules_enabled) === true;
  const businessLogoPath = authSettings?.ui_preferences?.business_logo ?? settings.data?.ui_preferences?.business_logo ?? null;

  function reloadAll() {
    void Promise.all([bizProjects.reload(), clients.reload(), bizTasks.reload(), transactions.reload()]);
  }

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

    const now = new Date();
    const thisMonthKey = now.toISOString().slice(0, 7);
    const prevDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const prevMonthKey = prevDate.toISOString().slice(0, 7);

    const monthRevenue = monthly[thisMonthKey]?.revenue ?? 0;
    const monthExpense = monthly[thisMonthKey]?.expense ?? 0;
    const prevRevenue = monthly[prevMonthKey]?.revenue ?? 0;
    const revGrowth = prevRevenue > 0 ? Math.round(((monthRevenue - prevRevenue) / prevRevenue) * 100) : monthRevenue > 0 ? 100 : 0;

    // Performance line series across perfRange months
    const rangeMonths = Array.from({ length: perfRange }, (_, idx) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (perfRange - 1 - idx), 1));
      return { key: d.toISOString().slice(0, 7), label: MONTHS[d.getUTCMonth()] };
    });
    const revSeries = rangeMonths.map((m) => Math.round(monthly[m.key]?.revenue ?? 0));
    const expSeries = rangeMonths.map((m) => Math.round(monthly[m.key]?.expense ?? 0));

    // Revenue breakdown by category
    const byCat: Record<string, number> = {};
    for (const t of transactions.items.filter((x) => x.type === 'revenue')) {
      const cat = t.category || 'Others';
      byCat[cat] = (byCat[cat] ?? 0) + Number(t.amount);
    }
    const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const topCats = sortedCats.slice(0, 3);
    const restSum = sortedCats.slice(3).reduce((s, [, v]) => s + v, 0);
    if (restSum > 0) topCats.push(['Others', restSum]);

    return {
      monthly,
      months,
      revenue,
      expense,
      net: revenue - expense,
      monthRevenue,
      monthExpense,
      revGrowth,
      rangeLabels: rangeMonths.map((m) => m.label),
      revSeries,
      expSeries,
      topCats,
    };
  }, [transactions.items, perfRange]);

  const recentFeed = useMemo(() => {
    const items: { id: string; icon: string; color: string; bg: string; title: string; subtitle: string; date: string }[] = [];
    for (const c of clients.items.slice(0, 3)) {
      items.push({
        id: `c-${c.id}`,
        icon: 'bi-person-plus-fill',
        color: '#15803d',
        bg: 'rgba(34, 197, 94, 0.14)',
        title: `Client: ${c.name}`,
        subtitle: c.company || c.status,
        date: c.created_at,
      });
    }
    for (const p of bizProjects.items.slice(0, 3)) {
      items.push({
        id: `p-${p.id}`,
        icon: 'bi-folder-fill',
        color: '#1d4ed8',
        bg: 'rgba(37, 99, 235, 0.12)',
        title: `Project updated`,
        subtitle: `${p.name} (${p.status})`,
        date: p.updated_at || p.created_at,
      });
    }
    if (enabled) {
      for (const tx of transactions.items.slice(0, 3)) {
        items.push({
          id: `tx-${tx.id}`,
          icon: tx.type === 'revenue' ? 'bi-credit-card-fill' : 'bi-receipt',
          color: tx.type === 'revenue' ? '#6d28d9' : '#b45309',
          bg: tx.type === 'revenue' ? 'rgba(124, 58, 237, 0.12)' : 'rgba(245, 158, 11, 0.14)',
          title: tx.type === 'revenue' ? 'Payment received' : 'Expense logged',
          subtitle: `${fmtMoney(Number(tx.amount))} · ${tx.category || tx.description || tx.currency}`,
          date: tx.created_at || tx.transaction_date,
        });
      }
    }
    for (const t of bizTasks.items.slice(0, 3)) {
      items.push({
        id: `t-${t.id}`,
        icon: 'bi-check-circle-fill',
        color: '#15803d',
        bg: 'rgba(34, 197, 94, 0.14)',
        title: t.status === 'Completed' ? 'Assignment completed' : 'Assignment updated',
        subtitle: t.title,
        date: t.updated_at || t.created_at,
      });
    }
    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  }, [clients.items, bizProjects.items, transactions.items, bizTasks.items, enabled]);

  const projectBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of bizProjects.items) {
      counts[p.status] = (counts[p.status] ?? 0) + 1;
    }
    return Object.entries(counts).slice(0, 4);
  }, [bizProjects.items]);

  async function enableFinance() {
    try {
      const saved = await updateSettings({ financial_modules_enabled: true });
      settings.setData(saved);
      toast.success('Private finance modules enabled');
    } catch (err) {
      toast.error('Could not enable finance modules', err instanceof Error ? err.message : undefined);
    }
  }

  const activeClients = clients.items.filter((c) => c.status === 'Active').length;
  const donutColors = ['#84e61f', '#0c2444', '#7c3aed', '#cbd5e1'];

  return (
    <AppShell title="Business" subtitle={`${brandName} workspace — private by default`} breadcrumbs={['Business']} hideHeader>
        {/* Brand Workspace Hero */}
        <div className="business-hero-card mb-3">
          <div className="row g-3 align-items-center">
            <div className="col-12 col-xl-8">
              <div className="d-flex flex-column flex-sm-row align-items-sm-center gap-3">
                <WorkspaceLogo
                  brandName={brandName}
                  isOwner={isOwner}
                  logoPath={businessLogoPath}
                  onEdit={() => setLogoModalOpen(true)}
                />
                <div className="min-w-0">
                  <span
                    className="badge rounded-pill fw-semibold mb-2 d-inline-flex align-items-center gap-1"
                    style={{ background: '#97f827', color: '#08172b', fontSize: '0.7rem' }}
                  >
                    <i className="bi bi-briefcase-fill" /> Business Workspace
                  </span>
                  <h1 className="fw-bold mb-1 d-flex align-items-center gap-2" style={{ fontSize: '1.6rem' }}>
                    {brandName}
                    {isOwner && <i className="bi bi-patch-check-fill text-primary" style={{ fontSize: '1.15rem' }} aria-label="Verified" />}
                  </h1>
                  <div className="fw-semibold small mb-1">
                    {isOwner ? '“Howshaada Ku Aamin Jiil Dhisan!”' : 'Your private clients, projects, and finances.'}
                  </div>
                  <p className="text-muted-ayuob mb-0" style={{ fontSize: '0.82rem', maxWidth: 520 }}>
                    {isOwner
                      ? "Digital Solutions & Technology Innovation company based in Baidoa, focused on building Somalia's digital future."
                      : 'Track your own business projects, client records, assignments, and private revenue/expenses.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="col-12 col-xl-4">
              <div className="d-flex flex-wrap justify-content-xl-end align-items-center gap-2 mb-2">
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm rounded-3 px-3 py-2 fw-semibold"
                  onClick={() => setLogoModalOpen(true)}
                >
                  <i className="bi bi-image me-1" />Update Logo
                </button>
                <span className="badge rounded-3 bg-body border border-ayuob text-muted-ayuob px-3 py-2 fw-semibold">
                  <i className="bi bi-calendar3 me-1" />
                  {new Date().toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                </span>
                <div className="dropdown">
                  <button
                    type="button"
                    className="btn btn-accent btn-sm rounded-3 px-3 py-2 dropdown-toggle"
                    data-bs-toggle="dropdown"
                    aria-expanded="false"
                  >
                    <i className="bi bi-plus-lg me-1" />New Business Item
                  </button>
                  <ul className="dropdown-menu dropdown-menu-end shadow border-ayuob">
                    <li><a className="dropdown-item" href="/business/projects/new"><i className="bi bi-kanban me-2" />Business Project</a></li>
                    <li><a className="dropdown-item" href="/business/clients/new"><i className="bi bi-people me-2" />New Client</a></li>
                    <li><a className="dropdown-item" href="/tasks/new?category=Business"><i className="bi bi-check2-square me-2" />New Assignment</a></li>
                    <li><a className="dropdown-item" href="/business/transactions/new"><i className="bi bi-currency-dollar me-2" />Revenue / Expense</a></li>
                    <li><a className="dropdown-item" href="/notes/new?category=Business"><i className="bi bi-lightbulb me-2" />Business Idea</a></li>
                  </ul>
                </div>
              </div>

              <div
                className="rounded-4 p-3 text-white d-flex align-items-center justify-content-between gap-2"
                style={{ background: 'linear-gradient(120deg, #071933 0%, #0f346b 65%, #1d4ed8 100%)' }}
              >
                <div>
                  <div className="fw-bold" style={{ fontSize: '0.92rem', lineHeight: 1.2 }}>
                    {isOwner ? (<>Innovating for a<br />Digital Somalia</>) : (<>Private Business<br />Command Center</>)}
                  </div>
                  <div style={{ width: 42, height: 3, background: '#97f827', borderRadius: 99, marginTop: 8 }} />
                </div>
                <i className="bi bi-laptop fs-1 opacity-75 text-info" />
              </div>
            </div>
          </div>

          {/* Section Switcher */}
          <div className="mt-3 pt-3 border-top border-ayuob d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div className="view-switcher flex-wrap" role="group" aria-label="Business sections">
              {([
                ['overview', 'Overview'],
                ['projects', 'Projects'],
                ['clients', 'Clients'],
                ['assignments', 'Assignments'],
                ['finance', 'Revenue & Expenses'],
                ['ideas', 'Business Ideas'],
              ] as [Tab, string][]).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`view-switcher-btn ${tab === key ? 'active' : ''}`}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            {!enabled && (
              <button type="button" className="btn btn-outline-secondary btn-sm rounded-pill" onClick={() => void enableFinance()}>
                <i className="bi bi-lock me-1" />Enable Private Finance
              </button>
            )}
          </div>
        </div>

        {/* 4 Pastel KPI Cards */}
        <div className="row g-3 mb-4">
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="blue"
              icon="bi-briefcase-fill"
              value={bizProjects.loading ? '…' : bizProjects.items.length}
              label="Total Projects"
              badge={brandName}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="green"
              icon="bi-people-fill"
              value={clients.loading ? '…' : clients.items.length}
              label="Clients"
              badge={`${activeClients} active`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="purple"
              icon="bi-graph-up-arrow"
              value={enabled ? fmtMoney(finance.monthRevenue) : 'Hidden'}
              label="Revenue (This Month)"
              badge={enabled ? `${finance.revGrowth >= 0 ? '↑ +' : '↓ '}${finance.revGrowth}%` : 'Private'}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="amber"
              icon="bi-wallet2"
              value={enabled ? fmtMoney(finance.monthExpense) : 'Hidden'}
              label="Expenses (This Month)"
              badge={enabled ? `Net ${fmtCompact(finance.monthRevenue - finance.monthExpense)}` : 'Private'}
            />
          </div>
        </div>

        {tab === 'overview' && (
          <>
            {/* Row 3: Business Performance + Our Services + Recent Activity */}
            <div className="row g-3 mb-3 align-items-stretch">
              <div className="col-12 col-xl-5">
                <div className="dash-card d-flex flex-column">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-bar-chart-fill text-primary" />
                      Business Performance
                    </h3>
                    <select
                      className="form-select form-select-sm w-auto rounded-pill px-3"
                      aria-label="Performance range"
                      value={perfRange}
                      onChange={(e) => setPerfRange(Number(e.target.value) as 12 | 6)}
                    >
                      <option value={12}>This Year</option>
                      <option value={6}>Last 6 Months</option>
                    </select>
                  </div>
                  {enabled ? (
                    <MultiLineChart
                      labels={finance.rangeLabels}
                      series={[
                        { label: 'Revenue', values: finance.revSeries, color: '#84e61f', fill: true },
                        { label: 'Expenses', values: finance.expSeries, color: '#0c2444', fill: true },
                      ]}
                      height={220}
                    />
                  ) : (
                    <div className="my-auto text-center py-4">
                      <i className="bi bi-shield-lock fs-2 text-muted-ayuob d-block mb-2" />
                      <div className="fw-semibold small mb-1">Private finance modules are hidden by default</div>
                      <p className="text-muted-ayuob small mb-3">Enable private finances to visualize monthly revenue vs expenses.</p>
                      <button type="button" className="btn btn-accent btn-sm rounded-3" onClick={() => void enableFinance()}>
                        Enable Finance Modules
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-4">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-grid-fill text-success" />
                      Our Services
                    </h3>
                  </div>
                  <div className="row g-2">
                    {services.map((svc) => (
                      <div className="col-4" key={svc.title}>
                        <button
                          type="button"
                          className={`service-tile-v2 w-100 ${svc.featured ? 'featured' : ''}`}
                          onClick={() => setTab('assignments')}
                        >
                          <i className={`bi ${svc.icon} fs-4`} style={{ color: svc.color }} />
                          <span className="fw-semibold" style={{ fontSize: '0.71rem', lineHeight: 1.25 }}>{svc.title}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-3">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-lightning-charge-fill text-primary" />
                      Recent Activity
                    </h3>
                    <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setTab('assignments')}>
                      View All →
                    </button>
                  </div>
                  {recentFeed.length === 0 ? (
                    <EmptyState icon="bi-clock-history" title="No business activity yet" message="Add clients, projects, or assignments to track activity." />
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      {recentFeed.map((item) => (
                        <div className="d-flex align-items-start gap-2 py-1 border-bottom border-ayuob" key={item.id}>
                          <span className="notif-ico" style={{ background: item.bg, color: item.color, width: 30, height: 30 }}>
                            <i className={`bi ${item.icon}`} />
                          </span>
                          <div className="flex-grow-1 min-w-0">
                            <div className="small fw-semibold text-truncate">{item.title}</div>
                            <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.7rem' }}>{item.subtitle}</div>
                          </div>
                          <span className="notif-time">{timeAgo(item.date)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Row 4: Business Projects + Business Statistics + Quick Actions */}
            <div className="row g-3 align-items-stretch">
              <div className="col-12 col-xl-5">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-briefcase-fill text-success" />
                      Business Projects
                    </h3>
                    <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setTab('projects')}>
                      View All →
                    </button>
                  </div>
                  {bizProjects.loading ? (
                    <LoadingSkeleton rows={4} />
                  ) : bizProjects.items.length === 0 ? (
                    <EmptyState
                      icon="bi-briefcase"
                      title="No business projects yet"
                      message="Create a project with category Business to track it here."
                      action={<a href="/business/projects/new" className="btn btn-accent btn-sm text-decoration-none">Add Business Project</a>}
                    />
                  ) : (
                    <div className="d-flex flex-column gap-3">
                      {bizProjects.items.slice(0, 3).map((p) => {
                        const pct = Math.round(Number(p.progress) || 0);
                        const pill = p.status === 'Completed' || pct >= 80
                          ? { bg: 'rgba(34,197,94,0.14)', color: '#15803d', label: p.status === 'Completed' ? 'Completed' : 'On Track' }
                          : p.status === 'In Progress'
                            ? { bg: 'rgba(37,99,235,0.12)', color: '#1d4ed8', label: 'In Progress' }
                            : { bg: 'rgba(124,58,237,0.12)', color: '#6d28d9', label: p.status };
                        return (
                          <a href={`/projects/${p.id}`} key={p.id} className="d-flex align-items-center gap-3 pb-2 border-bottom border-ayuob text-decoration-none text-reset">
                            <span
                              className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                              style={{ width: 58, height: 46, background: 'linear-gradient(135deg, #e0edff, #eff6ff)', color: '#0c2444', fontSize: '1.25rem' }}
                            >
                              <i className="bi bi-building-fill" />
                            </span>
                            <div className="flex-grow-1 min-w-0">
                              <div className="fw-bold small text-truncate">{p.name}</div>
                              <div className="text-muted-ayuob text-truncate mb-1" style={{ fontSize: '0.7rem' }}>
                                {p.description || `${brandName} project`}
                              </div>
                              <div className="d-flex align-items-center gap-2">
                                <div className="progress flex-grow-1" style={{ height: 5 }}>
                                  <div className="progress-bar" style={{ width: `${pct}%`, backgroundColor: '#0c2444' }} />
                                </div>
                                <span className="fw-semibold" style={{ fontSize: '0.68rem' }}>{pct}%</span>
                              </div>
                            </div>
                            <span className="badge rounded-pill fw-semibold flex-shrink-0" style={{ background: pill.bg, color: pill.color, fontSize: '0.66rem' }}>
                              {pill.label}
                            </span>
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-4">
                <div className="dash-card d-flex flex-column">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-pie-chart-fill text-primary" />
                      Business Statistics
                    </h3>
                    <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                      Last 6 Months
                    </span>
                  </div>

                  <div className="d-flex align-items-center gap-3 mb-3">
                    <div style={{ width: 126, flexShrink: 0 }}>
                      <DoughnutChart
                        labels={enabled && finance.topCats.length ? finance.topCats.map(([c]) => c) : projectBreakdown.length ? projectBreakdown.map(([s]) => s) : ['Projects']}
                        values={enabled && finance.topCats.length ? finance.topCats.map(([, v]) => v) : projectBreakdown.length ? projectBreakdown.map(([, c]) => c) : [1]}
                        colors={donutColors}
                        showLegend={false}
                        cutout="72%"
                        borderRadius={6}
                        centerLabel={enabled ? fmtCompact(finance.revenue) : String(bizProjects.items.length)}
                        centerSub={enabled ? 'Total Revenue' : 'Projects'}
                        height={126}
                      />
                    </div>
                    <div className="flex-grow-1 small" style={{ fontSize: '0.76rem' }}>
                      {enabled && finance.topCats.length ? (
                        finance.topCats.map(([cat, val], idx) => (
                          <div key={cat} className="d-flex justify-content-between py-1">
                            <span className="d-inline-flex align-items-center gap-2 text-truncate">
                              <span className="status-dot" style={{ background: donutColors[idx % donutColors.length] }} />
                              <span className="text-truncate">{cat}</span>
                            </span>
                            <strong>{finance.revenue ? Math.round((val / finance.revenue) * 100) : 0}%</strong>
                          </div>
                        ))
                      ) : projectBreakdown.length ? (
                        projectBreakdown.map(([st, cnt], idx) => (
                          <div key={st} className="d-flex justify-content-between py-1">
                            <span className="d-inline-flex align-items-center gap-2">
                              <span className="status-dot" style={{ background: donutColors[idx % donutColors.length] }} />
                              {st}
                            </span>
                            <strong>{cnt}</strong>
                          </div>
                        ))
                      ) : (
                        <div className="text-muted-ayuob small">Add transactions or projects to see category shares.</div>
                      )}
                    </div>
                  </div>

                  <div
                    className="mt-auto rounded-3 px-3 py-2 d-flex align-items-center justify-content-between"
                    style={{ background: 'rgba(132, 230, 31, 0.16)', color: '#14532d' }}
                  >
                    <div className="d-flex align-items-center gap-2">
                      <i className="bi bi-trophy-fill fs-5 text-success" />
                      <div>
                        <div className="fw-bold small">
                          {enabled ? `${finance.revGrowth >= 0 ? '+' : ''}${finance.revGrowth}% Revenue Growth` : `${clients.items.length} Clients · ${bizProjects.items.length} Projects`}
                        </div>
                        <div style={{ fontSize: '0.68rem', opacity: 0.85 }}>
                          {enabled ? `Net balance: ${fmtMoney(finance.net)}` : 'Compared to previous period'}
                        </div>
                      </div>
                    </div>
                    <i className="bi bi-graph-up-arrow fs-5 text-success" />
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-3 d-flex flex-column gap-3">
                <div className="dash-card">
                  <div className="dash-card-head mb-3">
                    <h3 className="dash-card-title">
                      <i className="bi bi-lightning-charge-fill text-warning" />
                      Quick Actions
                    </h3>
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <a href="/business/projects/new" className="btn btn-primary-ayuob btn-sm w-100 py-2 rounded-3 d-flex flex-column align-items-center gap-1 text-decoration-none">
                        <i className="bi bi-folder-plus fs-5" />
                        <span style={{ fontSize: '0.73rem' }}>Add Project</span>
                      </a>
                    </div>
                    <div className="col-6">
                      <a href="/business/clients/new" className="btn btn-accent btn-sm w-100 py-2 rounded-3 d-flex flex-column align-items-center gap-1 text-decoration-none">
                        <i className="bi bi-person-plus-fill fs-5" />
                        <span style={{ fontSize: '0.73rem' }}>Add Client</span>
                      </a>
                    </div>
                    <div className="col-6">
                      <a href="/business/transactions/new" className="cal-quick-tile text-decoration-none">
                        <i className="bi bi-receipt-cutoff text-primary fs-5" />
                        <span>Log Invoice</span>
                      </a>
                    </div>
                    <div className="col-6">
                      <a href="/reports" className="cal-quick-tile">
                        <i className="bi bi-bar-chart-line-fill text-primary fs-5" />
                        <span>View Reports</span>
                      </a>
                    </div>
                  </div>
                </div>

                <div className="promo-dark-card py-3 d-flex align-items-center justify-content-between gap-2">
                  <div className="d-flex align-items-center gap-2 min-w-0">
                    <i className="bi bi-rocket-takeoff-fill fs-4 text-info flex-shrink-0" />
                    <div className="min-w-0">
                      <div className="fw-bold small text-truncate">{brandName}</div>
                      <div className="promo-sub text-truncate" style={{ fontSize: '0.7rem' }}>
                        {isOwner ? 'Building the Generation That Builds Somalia!' : 'Capture & grow your private business ideas'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-accent btn-sm rounded-circle flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                    style={{ width: 32, height: 32 }}
                    aria-label="Open business ideas"
                    onClick={() => setTab('ideas')}
                  >
                    <i className="bi bi-arrow-right" />
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {tab === 'projects' && (
          <ResourceManager<Project>
            title="Business projects"
            path="/api/projects"
            fields={projectFields}
            columns={projectColumns}
            query={{ category: 'Business', page_size: 100 }}
            icon="bi-briefcase"
            createHref="/business/projects/new"
            importEntity="projects"
            initial={{ category: 'Business' }}
            onChanged={reloadAll}
          />
        )}
        {tab === 'clients' && (
          <ResourceManager<Client>
            title="Clients"
            path="/api/business/clients"
            fields={clientFields}
            columns={clientColumns}
            query={{ page_size: 100 }}
            icon="bi-people"
            createHref="/business/clients/new"
            importEntity="clients"
            onChanged={reloadAll}
          />
        )}
        {tab === 'assignments' && (
          <ResourceManager<Task>
            title="Assignments"
            path="/api/tasks"
            fields={taskFields}
            columns={taskColumns}
            query={{ category: 'Business', page_size: 100 }}
            icon="bi-check2-square"
            createHref="/tasks/new?category=Business"
            importEntity="tasks"
            initial={{ category: 'Business' }}
            onChanged={reloadAll}
          />
        )}

        {tab === 'finance' && (!enabled ? (
          <div className="dash-card">
            <div className="empty-state">
              <i className="bi bi-lock" />
              <h5>Private finance modules are off</h5>
              <p>No revenue or expense data is shown until you enable it yourself.</p>
              <button type="button" className="btn btn-accent" onClick={() => void enableFinance()}>
                Enable private finance modules
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="row g-3 mb-3">
              <div className="col-md-4"><PastelStatCard variant="green" icon="bi-arrow-up-right" value={fmtMoney(finance.revenue)} label="Total Revenue" /></div>
              <div className="col-md-4"><PastelStatCard variant="red" icon="bi-arrow-down-right" value={fmtMoney(finance.expense)} label="Total Expenses" /></div>
              <div className="col-md-4"><PastelStatCard variant="blue" icon="bi-cash-stack" value={fmtMoney(finance.net)} label="Net Balance" /></div>
            </div>
            <div className="row g-3 mb-3">
              <div className="col-lg-8">
                <div className="dash-card">
                  <div className="dash-card-head"><h3 className="dash-card-title">Monthly Revenue</h3></div>
                  <BarChart labels={finance.months} values={finance.months.map((m) => finance.monthly[m].revenue)} label="Revenue" height={220} color="#97F827" />
                </div>
              </div>
              <div className="col-lg-4">
                <div className="dash-card">
                  <div className="dash-card-head"><h3 className="dash-card-title">Monthly Expenses</h3></div>
                  <DoughnutChart labels={finance.months} values={finance.months.map((m) => finance.monthly[m].expense)} height={220} />
                </div>
              </div>
            </div>
            <ResourceManager<BusinessTransaction>
              title="Transactions"
              path="/api/business/transactions"
              fields={transactionFields}
              columns={transactionColumns}
              query={{ page_size: 200, sort: 'transaction_date', dir: 'desc' }}
              icon="bi-currency-exchange"
              createHref="/business/transactions/new"
              importEntity="transactions"
              onChanged={reloadAll}
            />
          </>
        ))}

        {tab === 'ideas' && (
          <ResourceManager<Note>
            title="Business ideas & notes"
            path="/api/notes"
            fields={ideaFields}
            columns={ideaColumns}
            query={{ category: 'Business', page_size: 100 }}
            icon="bi-lightbulb"
            createHref="/notes/new?category=Business"
            importEntity="notes"
            initial={{ category: 'Business' }}
            onChanged={reloadAll}
          />
        )}

        <Modal
          open={logoModalOpen}
          onClose={() => setLogoModalOpen(false)}
          title={`Update ${brandName} Logo`}
          size="lg"
        >
          <BusinessLogoManager
            brandName={brandName}
            onUpdated={(saved) => {
              settings.setData(saved);
            }}
          />
        </Modal>
    </AppShell>
  );
}
