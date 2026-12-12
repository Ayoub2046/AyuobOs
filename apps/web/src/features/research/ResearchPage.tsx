import { useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ResourceManager, { type Field, type Column } from '../../components/ui/ResourceManager';
import { useApiList } from '../../hooks/useApi';
import type { ResearchExperiment, ResearchPaper, ResearchProject } from '../../types';

const projectFields: Field[] = [
  { key: 'title', label: 'Title', required: true },
  { key: 'status', label: 'Status', type: 'select', options: ['Idea', 'Active', 'On Hold', 'Completed', 'Published'] },
  { key: 'start_date', label: 'Start date', type: 'date' },
  { key: 'target_date', label: 'Target date', type: 'date' },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'research_questions', label: 'Research questions (one per line)', type: 'list', help: 'Enter each question on a new line.' },
  { key: 'hypothesis', label: 'Hypothesis', type: 'textarea' },
  { key: 'literature_review', label: 'Literature review', type: 'textarea' },
  { key: 'datasets', label: 'Datasets (one per line)', type: 'list' },
];
const paperFields: Field[] = [
  { key: 'title', label: 'Paper title', required: true },
  { key: 'authors', label: 'Authors' },
  { key: 'status', label: 'Publication status', type: 'select', options: ['Idea', 'Drafting', 'In Progress', 'Submitted', 'Under Review', 'Published'] },
  { key: 'journal', label: 'Journal' },
  { key: 'doi', label: 'DOI' },
  { key: 'publication_date', label: 'Publication date', type: 'date' },
  { key: 'document_url', label: 'Document URL', type: 'url' },
  { key: 'abstract', label: 'Abstract', type: 'textarea' },
];
function experimentFieldsFor(projects: ResearchProject[]): Field[] {
  return [
    { key: 'title', label: 'Experiment', required: true },
    { key: 'research_project_id', label: 'Research project', type: 'select', required: true, options: projects.map((p) => p.id), optionLabels: Object.fromEntries(projects.map((p) => [p.id, p.title])) },
    { key: 'status', label: 'Status', type: 'select', options: ['Planned', 'Running', 'Completed', 'Failed'] },
    { key: 'run_at', label: 'Run date', type: 'date' },
    { key: 'hypothesis', label: 'Hypothesis', type: 'textarea' },
    { key: 'method', label: 'Method', type: 'textarea' },
    { key: 'results', label: 'Results', type: 'textarea' },
  ];
}

const projectColumns: Column[] = [
  { key: 'title', label: 'Title', render: (r: ResearchProject) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'status', label: 'Status' },
  { key: 'target_date', label: 'Target', render: (r: ResearchProject) => r.target_date ? new Date(r.target_date).toLocaleDateString() : '—' },
  { key: 'description', label: 'Description' },
];
const paperColumns: Column[] = [
  { key: 'title', label: 'Paper', render: (r: ResearchPaper) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'status', label: 'Status' },
  { key: 'journal', label: 'Journal' },
  { key: 'doi', label: 'DOI' },
  { key: 'publication_date', label: 'Published', render: (r: ResearchPaper) => r.publication_date ? new Date(r.publication_date).toLocaleDateString() : '—' },
];
const experimentColumns: Column[] = [
  { key: 'title', label: 'Experiment', render: (r: ResearchExperiment) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'status', label: 'Status' }, { key: 'run_at', label: 'Run date' }, { key: 'results', label: 'Results' },
];

export default function ResearchPage() {
  const [tab, setTab] = useState<'projects' | 'papers' | 'experiments'>('projects');
  const researchProjects = useApiList<ResearchProject>(tab === 'experiments' ? '/api/research/projects' : null, { page_size: 200 });
  const experimentFields = useMemo(() => experimentFieldsFor(researchProjects.items), [researchProjects.items]);
  return (
    <ProtectedRoute>
      <AppShell title="Research" subtitle="Research projects, papers, experiments and publications" breadcrumbs={['Research']}>
        <ul className="nav nav-tabs border-ayuob mb-3">
          {([['projects', 'Research projects'], ['papers', 'Papers & publications'], ['experiments', 'Experiments']] as const).map(([key, label]) => (
            <li className="nav-item" key={key}><button className={`nav-link ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}>{label}</button></li>
          ))}
        </ul>
        {tab === 'projects' && <ResourceManager<ResearchProject> title="Research projects" path="/api/research/projects" fields={projectFields} columns={projectColumns} query={{ page_size: 100 }} icon="bi-flask" />}
        {tab === 'papers' && <ResourceManager<ResearchPaper> title="Research papers" path="/api/research/papers" fields={paperFields} columns={paperColumns} query={{ page_size: 100 }} icon="bi-file-earmark-text" />}
        {tab === 'experiments' && <ResourceManager<ResearchExperiment> title="Experiments" path="/api/research/experiments" fields={experimentFields} columns={experimentColumns} query={{ page_size: 100 }} icon="bi-beaker" />}
      </AppShell>
    </ProtectedRoute>
  );
}
