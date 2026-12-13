import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { BusinessTransaction, Client, Project } from '../../types';
import { useToast } from '../../components/ui/Toast';

interface TxPreset {
  id: string;
  label: string;
  icon: string;
  color: string;
  type: 'revenue' | 'expense';
  category: string;
  description: string;
}

const PRESETS: TxPreset[] = [
  { id: 'milestone', label: 'Client Payment', icon: 'bi-cash-coin', color: '#16a34a', type: 'revenue', category: 'Development', description: 'Project milestone invoice payment received.' },
  { id: 'retainer', label: 'SaaS / Retainer', icon: 'bi-arrow-repeat', color: '#2563eb', type: 'revenue', category: 'Subscription', description: 'Monthly software license or support retainer.' },
  { id: 'consulting', label: 'Consulting Fee', icon: 'bi-briefcase-fill', color: '#0ea5e9', type: 'revenue', category: 'Consulting', description: 'Advisory, architecture review, or training invoice.' },
  { id: 'hosting', label: 'Cloud & Domain', icon: 'bi-cloud-fill', color: '#f59e0b', type: 'expense', category: 'Infrastructure', description: 'Server hosting, domain renewal, or cloud database bill.' },
  { id: 'software', label: 'Software Tool', icon: 'bi-cpu-fill', color: '#7c3aed', type: 'expense', category: 'Software', description: 'Developer tools, AI APIs, or design subscriptions.' },
  { id: 'marketing', label: 'Marketing Spend', icon: 'bi-megaphone-fill', color: '#ef4444', type: 'expense', category: 'Marketing', description: 'Campaign promotion, ads, or branding materials.' },
];

const CATEGORIES = ['Development', 'Design', 'Consulting', 'Marketing', 'Subscription', 'Infrastructure', 'Software', 'Operations', 'General'];
const CURRENCIES = ['USD', 'EUR', 'GBP', 'KES', 'SOS'];

function TransactionNewContent() {
  const toast = useToast();
  const projects = useApiList<Project>('/api/projects', { page_size: 100 });
  const clients = useApiList<Client>('/api/business/clients', { page_size: 100 });

  const [selectedPreset, setSelectedPreset] = useState<string>('milestone');
  const [type, setType] = useState<'revenue' | 'expense'>('revenue');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [category, setCategory] = useState('Development');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [projectId, setProjectId] = useState('');
  const [clientId, setClientId] = useState('');
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedProject = projects.items.find((p) => p.id === projectId);
  const selectedClient = clients.items.find((c) => c.id === clientId);
  const numericAmount = Number(amount) || 0;

  const applyPreset = (p: TxPreset) => {
    setSelectedPreset(p.id);
    setType(p.type);
    setCategory(p.category);
    if (!description.trim()) setDescription(p.description);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || Number.isNaN(Number(amount)) || Number(amount) < 0) {
      setError('Please enter a valid non-negative amount.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await api.post<BusinessTransaction>('/api/business/transactions', {
        type,
        category,
        description: description.trim() || null,
        amount: Number(amount),
        currency,
        transaction_date: txDate,
        project_id: projectId || null,
        client_id: clientId || null,
      });

      toast.success(`${type === 'revenue' ? 'Revenue' : 'Expense'} of ${currency} ${numericAmount.toLocaleString()} logged!`);
      window.location.href = '/business';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to log transaction';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Transaction" hideHeader>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-receipt-cutoff" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>Log Revenue / Expense</h1>
            <p className="text-muted small mb-0">Record invoices, client payments, or business expenses for accurate P&amp;L analytics.</p>
          </div>
        </div>
        <a href="/business" className="new-proj-back-btn text-decoration-none">
          <i className="bi bi-arrow-left" />
          <span>Back to Business</span>
        </a>
      </div>

      {error && (
        <div className="alert alert-danger d-flex align-items-center gap-2 rounded-4 mb-4 py-2 px-3 small">
          <i className="bi bi-exclamation-triangle-fill" />
          <span>{error}</span>
          <button type="button" className="btn-close ms-auto" style={{ fontSize: 10 }} onClick={() => setError(null)} />
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="row g-4 align-items-start">
          <div className="col-12 col-xl-8">
            <div className="card border-0 p-3 p-md-4 mb-4">
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">1</span>
                <span>Transaction Type &amp; Amount</span>
              </div>

              <div className="row g-2 mb-3">
                <div className="col-6">
                  <button
                    type="button"
                    className={`creator-choice-pill w-100 ${type === 'revenue' ? 'active' : ''}`}
                    onClick={() => setType('revenue')}
                  >
                    <i className="bi bi-arrow-up-right-circle-fill" />
                    <span>Revenue / Income (+)</span>
                  </button>
                </div>
                <div className="col-6">
                  <button
                    type="button"
                    className={`creator-choice-pill w-100 ${type === 'expense' ? 'active' : ''}`}
                    style={type === 'expense' ? { background: 'linear-gradient(90deg, #fed7aa, #fb923c)', borderColor: '#f97316', color: '#431407' } : undefined}
                    onClick={() => setType('expense')}
                  >
                    <i className="bi bi-arrow-down-right-circle-fill" />
                    <span>Expense / Cost (−)</span>
                  </button>
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-md-5">
                  <label className="form-label fw-semibold small mb-1">Amount <span className="text-danger">*</span></label>
                  <div className="input-group">
                    <select className="form-select" style={{ maxWidth: 92 }} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                      {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      className="form-control fw-bold"
                      placeholder="500.00"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </div>
                </div>
                <div className="col-6 col-md-4">
                  <label className="form-label fw-semibold small mb-1">Category</label>
                  <select className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Date</label>
                  <input type="date" className="form-control" required value={txDate} onChange={(e) => setTxDate(e.target.value)} />
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              <div className="new-proj-step-head">
                <span className="new-proj-step-num">2</span>
                <span>Association &amp; Memo</span>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Linked Project (Optional)</label>
                  <select className="form-select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                    <option value="">None</option>
                    {projects.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Linked Client (Optional)</label>
                  <select className="form-select" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                    <option value="">None</option>
                    {clients.items.map((c) => <option key={c.id} value={c.id}>{c.name}{c.company ? ` (${c.company})` : ''}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label fw-semibold small mb-1">Invoice / Payment Description</label>
                <textarea
                  className="form-control"
                  rows={3}
                  maxLength={2000}
                  placeholder="e.g. Invoice #104 — Milestone 2 payment from client..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center gap-2 mb-3">
                <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                <span className="fw-bold small">Entry Preview</span>
              </div>

              <div className="new-proj-preview-stage">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 text-center">
                  <div
                    className="new-proj-preview-badge mx-auto mb-3"
                    style={type === 'expense' ? { background: 'rgba(251, 146, 60, 0.2)', borderColor: 'rgba(251, 146, 60, 0.5)', color: '#fdba74' } : undefined}
                  >
                    <i className={`bi ${type === 'revenue' ? 'bi-arrow-up-right' : 'bi-arrow-down-right'}`} />
                  </div>
                  <div className="small text-uppercase fw-bold mb-1" style={{ color: type === 'revenue' ? '#a3e635' : '#fdba74', letterSpacing: '0.08em' }}>
                    {type === 'revenue' ? 'Revenue Entry' : 'Expense Entry'}
                  </div>
                  <h3 className="fw-bold text-white mb-2">
                    {type === 'revenue' ? '+' : '−'}{currency} {numericAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </h3>
                  <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
                    <span className="new-proj-pill pill-cat">{category}</span>
                    {selectedClient && <span className="new-proj-pill pill-status">{selectedClient.name}</span>}
                  </div>
                  <div className="new-proj-preview-dates">
                    <span><i className="bi bi-calendar3 me-1" />{txDate}</span>
                    {selectedProject && (
                      <>
                        <span className="opacity-50">|</span>
                        <span className="text-truncate" style={{ maxWidth: 140 }}>{selectedProject.name}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-lightning-charge-fill text-primary" />
                  <span className="fw-bold small">Quick Presets</span>
                </div>
                <span className="small fw-semibold text-success">Click to apply</span>
              </div>
              <div className="row g-2">
                {PRESETS.map((p) => {
                  const active = selectedPreset === p.id;
                  return (
                    <div key={p.id} className="col-6 col-sm-4">
                      <button type="button" className={`new-proj-template-tile w-100 ${active ? 'active' : ''}`} onClick={() => applyPreset(p)}>
                        {active && <span className="new-proj-template-check"><i className="bi bi-check" /></span>}
                        <div className="new-proj-template-ico" style={{ color: p.color }}><i className={`bi ${p.icon}`} /></div>
                        <div className="new-proj-template-lbl">{p.label}</div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-4 pt-2">
          <a href="/business" className="new-proj-cancel-btn text-decoration-none">
            <i className="bi bi-x-lg" /><span>Cancel</span>
          </a>
          <button type="submit" className="new-proj-submit-btn" disabled={submitting}>
            {submitting ? (
              <><span className="spinner-border spinner-border-sm" /><span>Saving Entry...</span></>
            ) : (
              <><i className="bi bi-check-lg fs-5" /><span>Save Transaction</span></>
            )}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function TransactionNewPage() {
  return (
    <ProtectedRoute ownerOnly>
      <TransactionNewContent />
    </ProtectedRoute>
  );
}
