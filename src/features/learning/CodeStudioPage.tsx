import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { resolveLearningTrack } from './learningTracks';
import CodeStudio from './CodeStudio';

export default function CodeStudioPage() {
  return (
    <ProtectedRoute>
      <CodeStudioPageContent />
    </ProtectedRoute>
  );
}

function CodeStudioPageContent() {
  const { profile, settings, profileLoading } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const isTechUser = track === 'tech';

  return (
    <AppShell
      title="Code Studio"
      subtitle="Practice coding courses and sync VS Code projects with Google Drive (0 MB Supabase storage)."
      breadcrumbs={['Learning', 'Code Studio']}
      hideHeader
    >
      {profileLoading && !profile ? (
        <div className="dash-card p-5 text-center text-muted-ayuob">Loading workspace…</div>
      ) : !isTechUser ? (
        <div className="dash-card p-5 text-center mx-auto" style={{ maxWidth: 520 }}>
          <div
            className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
            style={{ width: 64, height: 64, background: 'rgba(13, 148, 136, 0.14)', color: '#0f766e', fontSize: '1.8rem' }}
          >
            <i className={`bi ${track === 'health_science' ? 'bi-heart-pulse-fill' : 'bi-tree-fill'}`} />
          </div>
          <h1 className="h4 fw-bold mb-2">Code Studio is for Tech Track Users Only</h1>
          <p className="text-muted-ayuob small mb-4">
            Your workspace is tailored for{' '}
            <strong>{track === 'health_science' ? 'Health Science' : 'Agricultural Science'}</strong>.
            The built-in programming editor is exclusively enabled for Tech / Software Engineering learners.
          </p>
          <a href="/learning" className="btn btn-accent rounded-pill px-4 fw-bold text-decoration-none">
            <i className="bi bi-arrow-left me-1" />Back to My Learning Hub
          </a>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div className="d-flex align-items-center gap-2">
              <a href="/learning" className="btn btn-sm btn-outline-secondary rounded-pill px-3 fw-semibold text-decoration-none">
                <i className="bi bi-arrow-left me-1" />Learning Hub
              </a>
              <h1 className="h5 fw-bold mb-0 d-flex align-items-center gap-2">
                <i className="bi bi-code-square text-primary" />
                Code Studio
              </h1>
              <span className="badge rounded-pill" style={{ background: '#e6fbcc', color: '#14532d', fontSize: '0.7rem' }}>
                Tech Workspace
              </span>
            </div>
            <div className="small text-muted-ayuob">
              <i className="bi bi-layout-split text-success me-1" />
              Side-by-side Video Course + Code Editor · Google Drive &amp; VS Code · 0 MB Supabase storage
            </div>
          </div>

          <CodeStudio fullPage />
        </div>
      )}
    </AppShell>
  );
}
