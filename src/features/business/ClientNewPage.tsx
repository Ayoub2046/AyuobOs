import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { api } from '../../services/api';
import type { Client } from '../../types';
import { useToast } from '../../components/ui/Toast';

type ClientStatus = 'Lead' | 'Active' | 'VIP' | 'Paused' | 'Completed';

interface ClientTemplate {
  id: string;
  label: string;
  icon: string;
  color: string;
  status: ClientStatus;
  notes: string;
}

const TEMPLATES: ClientTemplate[] = [
  { id: 'enterprise', label: 'Enterprise Client', icon: 'bi-buildings-fill', color: '#0c2444', status: 'VIP', notes: 'Enterprise software & consulting retainer with quarterly SLA reviews.' },
  { id: 'university', label: 'University / NGO', icon: 'bi-mortarboard-fill', color: '#2563eb', status: 'Active', notes: 'Institutional digital portal, training, and ongoing support contract.' },
  { id: 'startup', label: 'Startup Partner', icon: 'bi-rocket-takeoff-fill', color: '#7c3aed', status: 'Active', notes: 'MVP web/mobile build with agile weekly sprint deliveries.' },
  { id: 'sme', label: 'Local Business', icon: 'bi-shop', color: '#16a34a', status: 'Active', notes: 'Business website, branding, and digital marketing package.' },
  { id: 'lead', label: 'Inbound Lead', icon: 'bi-person-lines-fill', color: '#f59e0b', status: 'Lead', notes: 'Initial discovery call scheduled — prepare proposal & estimate.' },
  { id: 'retainer', label: 'Monthly Retainer', icon: 'bi-arrow-repeat', color: '#0ea5e9', status: 'VIP', notes: 'Recurring monthly maintenance, hosting, and priority support.' },
];

const STATUSES: ClientStatus[] = ['Lead', 'Active', 'VIP', 'Paused', 'Completed'];

function ClientNewContent() {
  const toast = useToast();
  const [selectedTpl, setSelectedTpl] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<ClientStatus>('Active');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initials = (name.trim() || company.trim() || 'CL')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const applyTemplate = (tpl: ClientTemplate) => {
    setSelectedTpl(tpl.id);
    setStatus(tpl.status);
    if (!notes.trim()) setNotes(tpl.notes);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter the client name.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const created = await api.post<Client>('/api/business/clients', {
        name: name.trim(),
        company: company.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        status,
        notes: notes.trim() || null,
      });

      toast.success(`Client "${created.name}" added!`);
      window.location.href = '/business';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create client';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Client" hideHeader>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-person-plus-fill" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>Add New Client</h1>
            <p className="text-muted small mb-0">Register a client or partner to track projects, communications, and invoices.</p>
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
                <span>Client Identity &amp; Contact</span>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Full Name <span className="text-danger">*</span></label>
                  <input className="form-control" required maxLength={200} placeholder="e.g. Dr. Ahmed Mohamed" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Company / Organization</label>
                  <input className="form-control" maxLength={200} placeholder="e.g. Baidoa University" value={company} onChange={(e) => setCompany(e.target.value)} />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Email Address</label>
                  <input type="email" className="form-control" placeholder="client@organization.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label fw-semibold small mb-1">Phone / WhatsApp</label>
                  <input className="form-control" maxLength={50} placeholder="+252 61 ..." value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              <div className="new-proj-step-head">
                <span className="new-proj-step-num">2</span>
                <span>Relationship Status &amp; Notes</span>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-2">Client Status</label>
                <div className="d-flex flex-wrap gap-2">
                  {STATUSES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`creator-choice-pill ${status === s ? 'active' : ''}`}
                      style={{ padding: '7px 16px', fontSize: 12.5 }}
                      onClick={() => setStatus(s)}
                    >
                      <span>{s}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="form-label fw-semibold small mb-1">Engagement Notes &amp; Requirements</label>
                <textarea
                  className="form-control"
                  rows={4}
                  maxLength={5000}
                  placeholder="Record project goals, preferred communication channel, billing terms, or follow-up notes..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            <div className="card border-0 p-3 creator-preview-light">
              <div className="d-flex align-items-center gap-2 mb-3">
                <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                <span className="fw-bold small">Client Profile Preview</span>
              </div>
              <div className="creator-preview-inner">
                <div className="d-flex align-items-center gap-3 mb-3">
                  <div className="creator-preview-circle-ico fw-bold" style={{ background: '#0c2444', color: '#97f827', fontSize: 18 }}>
                    {initials}
                  </div>
                  <div className="min-w-0 flex-grow-1">
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <div className="fw-bold text-truncate">{name.trim() || 'Client Name'}</div>
                      <span className="badge rounded-pill" style={{ background: '#e7f8cf', color: '#14532d' }}>{status}</span>
                    </div>
                    <div className="small text-muted text-truncate">{company.trim() || 'Organization / Company'}</div>
                  </div>
                </div>
                <div className="d-flex flex-column gap-2 small">
                  <div className="d-flex align-items-center gap-2 text-muted">
                    <i className="bi bi-envelope-fill text-primary" />
                    <span className="text-truncate">{email.trim() || 'No email provided'}</span>
                  </div>
                  <div className="d-flex align-items-center gap-2 text-muted">
                    <i className="bi bi-telephone-fill text-success" />
                    <span>{phone.trim() || 'No phone provided'}</span>
                  </div>
                </div>
                {notes.trim() && (
                  <div className="mt-3 p-2 rounded-3 small" style={{ background: 'rgba(132,204,22,0.12)' }}>
                    {notes.trim().slice(0, 140)}
                  </div>
                )}
              </div>
            </div>

            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-people-fill text-primary" />
                  <span className="fw-bold small">Client Profiles</span>
                </div>
                <span className="small fw-semibold text-success">Click to apply</span>
              </div>
              <div className="row g-2">
                {TEMPLATES.map((tpl) => {
                  const active = selectedTpl === tpl.id;
                  return (
                    <div key={tpl.id} className="col-6 col-sm-4">
                      <button type="button" className={`new-proj-template-tile w-100 ${active ? 'active' : ''}`} onClick={() => applyTemplate(tpl)}>
                        {active && <span className="new-proj-template-check"><i className="bi bi-check" /></span>}
                        <div className="new-proj-template-ico" style={{ color: tpl.color }}><i className={`bi ${tpl.icon}`} /></div>
                        <div className="new-proj-template-lbl">{tpl.label}</div>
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
              <><span className="spinner-border spinner-border-sm" /><span>Saving Client...</span></>
            ) : (
              <><i className="bi bi-check-lg fs-5" /><span>Add Client</span></>
            )}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function ClientNewPage() {
  return (
    <ProtectedRoute ownerOnly>
      <ClientNewContent />
    </ProtectedRoute>
  );
}
