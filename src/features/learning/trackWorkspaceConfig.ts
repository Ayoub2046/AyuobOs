import type { CalendarEventType, LearningTrack, NoteCategory, Priority, ProjectStatus, TaskStatus } from '../../types';

export interface TrackProjectTemplate {
  id: string;
  label: string;
  icon: string;
  color: string;
  category: string;
  priority: Priority;
  status: ProjectStatus;
  technologies: string;
  description: string;
}

export interface TrackTaskTemplate {
  id: string;
  label: string;
  icon: string;
  color: string;
  category: string;
  priority: Priority;
  status: TaskStatus;
  tags: string[];
  description: string;
}

export interface TrackResearchTemplate {
  id: string;
  label: string;
  icon: string;
  color: string;
  title: string;
  area: string;
  type: 'Research Study' | 'Research Paper' | 'Research Tool' | 'Innovation';
  methodology: string;
  keywords: string[];
  abstract: string;
}

export interface TrackNoteTemplate {
  id: string;
  label: string;
  icon: string;
  color: string;
  category: NoteCategory;
  tags: string[];
  content: string;
}

export interface TrackWorkspacePreset {
  projectCategories: string[];
  projectTemplates: TrackProjectTemplate[];
  projectTechLabel: string;
  projectTechPlaceholder: string;
  taskCategories: string[];
  taskTemplates: TrackTaskTemplate[];
  taskTitlePlaceholder: string;
  eventTitlePlaceholder: string;
  eventLocationPlaceholder: string;
  eventCategories: Array<{ label: string; value: CalendarEventType; icon: string; color: string }>;
  goalTitlePlaceholder: string;
  goalDescPlaceholder: string;
  goalFocusCategories: Array<{ label: string; icon: string }>;
  researchAreas: string[];
  researchDefaultKeywords: string[];
  researchPreviewTitle: string;
  researchTemplates: TrackResearchTemplate[];
  noteDefaultTags: string[];
  noteTitlePlaceholder: string;
  noteTemplates: TrackNoteTemplate[];
  profileSkillsLabel: string;
  profileOrgLabel: string;
}

export const TRACK_WORKSPACE: Record<LearningTrack, TrackWorkspacePreset> = {
  tech: {
    projectCategories: ['Development', 'Research', 'Learning', 'Business', 'AI / ML', 'Personal'],
    projectTechLabel: 'Technologies',
    projectTechPlaceholder: 'React, TypeScript, Node.js, Supabase',
    projectTemplates: [
      { id: 'web-app', label: 'Web App Development', icon: 'bi-laptop', color: '#2563eb', category: 'Development', priority: 'Medium', status: 'Planning', technologies: 'React, TypeScript, Node.js, Supabase', description: 'Modern full-stack web application with clean UI and scalable API.' },
      { id: 'research', label: 'Research Project', icon: 'bi-eyedropper', color: '#7c3aed', category: 'Research', priority: 'High', status: 'Planning', technologies: 'Python, PyTorch, LaTeX, Data Analysis', description: 'Structured research study covering literature review, experiments, and publication.' },
      { id: 'learning', label: 'Learning Plan', icon: 'bi-mortarboard-fill', color: '#16a34a', category: 'Learning', priority: 'Medium', status: 'In Progress', technologies: 'Coursework, Practice Projects, Notes', description: 'Focused skill-building roadmap with hands-on milestones and weekly reviews.' },
      { id: 'business', label: 'Business Project', icon: 'bi-briefcase-fill', color: '#0c2444', category: 'Business', priority: 'High', status: 'Planning', technologies: 'Strategy, Client Delivery, Analytics', description: 'Client deliverable or venture initiative with clear goals, budget, and timeline.' },
      { id: 'ai-ml', label: 'AI / ML System', icon: 'bi-cpu-fill', color: '#0ea5e9', category: 'AI / ML', priority: 'High', status: 'Idea', technologies: 'Python, Transformers, FastAPI, Evaluation', description: 'End-to-end machine learning pipeline from dataset curation to deployment.' },
      { id: 'mobile', label: 'Mobile / PWA App', icon: 'bi-phone-fill', color: '#f59e0b', category: 'Development', priority: 'Medium', status: 'Planning', technologies: 'PWA, TypeScript, Responsive UI', description: 'Mobile-first responsive application optimized for iOS and Android devices.' },
    ],
    taskCategories: ['Learning', 'Development', 'Research', 'Business', 'Personal', 'Academic', 'General'],
    taskTitlePlaceholder: 'Enter task title...',
    taskTemplates: [
      { id: 'study', label: 'Study Task', icon: 'bi-mortarboard-fill', color: '#0c2444', category: 'Learning', priority: 'Medium', status: 'To Do', tags: ['Study', 'Learning'], description: 'Review key concepts, take structured notes, and complete practice exercises.' },
      { id: 'research', label: 'Research Task', icon: 'bi-eyedropper', color: '#2563eb', category: 'Research', priority: 'High', status: 'To Do', tags: ['AI', 'Research', 'Paper'], description: 'Read papers, analyze findings, and document methodology updates.' },
      { id: 'work', label: 'Work Task', icon: 'bi-briefcase-fill', color: '#0284c7', category: 'Business', priority: 'High', status: 'In Progress', tags: ['Work', 'Deliverable'], description: 'Complete client deliverable and verify acceptance criteria.' },
      { id: 'project', label: 'Project Task', icon: 'bi-folder-fill', color: '#1d4ed8', category: 'Development', priority: 'Medium', status: 'To Do', tags: ['Code', 'Feature'], description: 'Implement feature milestone, test edge cases, and push clean updates.' },
      { id: 'personal', label: 'Personal Task', icon: 'bi-person-fill', color: '#3b82f6', category: 'Personal', priority: 'Low', status: 'To Do', tags: ['Personal', 'Daily'], description: 'Personal life erranding, habit, or daily routine item.' },
      { id: 'meeting', label: 'Meeting Task', icon: 'bi-people-fill', color: '#2563eb', category: 'Business', priority: 'Medium', status: 'To Do', tags: ['Meeting', 'Agenda'], description: 'Prepare talking points, review updates, and record action items.' },
    ],
    eventTitlePlaceholder: 'e.g. AI Workshop at ZUST',
    eventLocationPlaceholder: 'e.g. ZUST Baidoa or Online',
    eventCategories: [
      { label: 'Academic', value: 'Academic', icon: 'bi-mortarboard-fill', color: '#16a34a' },
      { label: 'Project', value: 'Project deadline', icon: 'bi-folder-fill', color: '#2563eb' },
      { label: 'Meeting', value: 'Meeting', icon: 'bi-people-fill', color: '#1d4ed8' },
      { label: 'Research', value: 'Research', icon: 'bi-eyedropper', color: '#7c3aed' },
      { label: 'Business', value: 'Business', icon: 'bi-briefcase-fill', color: '#0c2444' },
      { label: 'Personal', value: 'Personal', icon: 'bi-person-fill', color: '#3b82f6' },
      { label: 'Learning', value: 'Learning', icon: 'bi-book-fill', color: '#0ea5e9' },
    ],
    goalTitlePlaceholder: 'Become an AI Researcher',
    goalDescPlaceholder: 'Learn advanced AI, machine learning, and deep learning to contribute to Somalia’s tech future.',
    goalFocusCategories: [
      { label: 'Learning', icon: 'bi-mortarboard-fill' },
      { label: 'Research', icon: 'bi-eyedropper' },
      { label: 'Career', icon: 'bi-briefcase-fill' },
      { label: 'Business', icon: 'bi-graph-up-arrow' },
      { label: 'Personal', icon: 'bi-person-heart' },
      { label: 'Health & Fitness', icon: 'bi-heart-pulse-fill' },
      { label: 'Finance', icon: 'bi-wallet2' },
    ],
    researchAreas: ['Artificial Intelligence', 'Climate & Environment', 'Data Science', 'Natural Language Processing', 'Healthcare & Medicine', 'Education Technology', 'Social Impact', 'Systems Engineering'],
    researchDefaultKeywords: ['AI', 'Climate', 'Somalia'],
    researchPreviewTitle: 'AI Climate Risk Prediction for Somalia',
    researchTemplates: [
      { id: 'ai', label: 'AI Research', icon: 'bi-cpu-fill', color: '#6366f1', title: 'Applied Deep Learning Systems', area: 'Artificial Intelligence', type: 'Research Study', methodology: 'Machine Learning Modeling', keywords: ['AI', 'Deep Learning', 'Benchmarks'], abstract: 'Investigating efficient neural architectures and evaluation frameworks for low-resource real-world deployment.' },
      { id: 'climate', label: 'Climate Research', icon: 'bi-leaf-fill', color: '#16a34a', title: 'AI Climate Risk Prediction for Somalia', area: 'Climate & Environment', type: 'Research Study', methodology: 'Simulation & Forecasting', keywords: ['AI', 'Climate', 'Somalia'], abstract: 'Research on AI-driven climate risk prediction for drought and extreme weather in Somalia.' },
      { id: 'data-science', label: 'Data Science', icon: 'bi-bar-chart-fill', color: '#2563eb', title: 'Predictive Socioeconomic Analytics', area: 'Data Science', type: 'Research Tool', methodology: 'Experimental / Empirical', keywords: ['Data', 'Analytics', 'Forecasting'], abstract: 'Building reproducible data pipelines and statistical models to analyze regional growth trends.' },
      { id: 'nlp', label: 'NLP Research', icon: 'bi-chat-square-text-fill', color: '#0284c7', title: 'Somali Natural Language Understanding', area: 'Natural Language Processing', type: 'Research Paper', methodology: 'Machine Learning Modeling', keywords: ['NLP', 'Somali', 'LLM'], abstract: 'Developing high-quality datasets, tokenizers, and language models tailored for Somali NLP benchmarks.' },
      { id: 'health', label: 'Health Research', icon: 'bi-heart-fill', color: '#ec4899', title: 'Digital Public Health Early Warning', area: 'Healthcare & Medicine', type: 'Innovation', methodology: 'Mixed Methods', keywords: ['Health', 'Diagnostics', 'Epidemiology'], abstract: 'Designing mobile-first diagnostic triage and early disease surveillance tools for community clinics.' },
      { id: 'social', label: 'Social Impact', icon: 'bi-globe-americas', color: '#0ea5e9', title: 'Digital Literacy & EdTech Access', area: 'Social Impact', type: 'Research Study', methodology: 'Qualitative Study', keywords: ['Education', 'Access', 'Community'], abstract: 'Measuring the impact of offline-capable learning tools on university and secondary student outcomes.' },
    ],
    noteDefaultTags: ['Knowledge'],
    noteTitlePlaceholder: 'e.g. Transformer Attention Mechanisms — Key Takeaways',
    noteTemplates: [
      { id: 'meeting', label: 'Meeting Notes', icon: 'bi-people-fill', color: '#0ea5e9', category: 'Meeting', tags: ['Meeting', 'Action-Items'], content: '## Agenda\n- Key topic 1\n- Key topic 2\n\n## Decisions\n- Agreed milestone date\n\n## Action Items\n- [ ] Follow up with team' },
      { id: 'research', label: 'Research Note', icon: 'bi-eyedropper', color: '#2563eb', category: 'Research', tags: ['Research', 'Paper'], content: '## Core Question\nWhat problem does this study solve?\n\n## Key Findings\n- Finding 1\n- Finding 2\n\n## References\n- Author et al. (2026)' },
      { id: 'tech', label: 'Tech Spec', icon: 'bi-code-square', color: '#0c2444', category: 'Technical', tags: ['Architecture', 'Engineering'], content: '## Overview\nSystem architecture and goals.\n\n## API / Data Model\n```ts\n// Key interfaces\n```\n\n## Edge Cases\n- Security & validation rules' },
      { id: 'biz-idea', label: 'Business Idea', icon: 'bi-lightbulb-fill', color: '#16a34a', category: 'Business', tags: ['Business', 'Strategy'], content: '## Problem & Opportunity\nWho faces this pain point?\n\n## Solution\nCore product value proposition.\n\n## Revenue Model\n- Pricing tiers & go-to-market' },
      { id: 'study', label: 'Study Summary', icon: 'bi-mortarboard-fill', color: '#7c3aed', category: 'Academic', tags: ['Study', 'Summary'], content: '## Key Concepts\n- Concept A\n- Concept B\n\n## Examples\nApply theory to a real case.\n\n## Review Questions\n- Question 1?' },
      { id: 'journal', label: 'Daily Journal', icon: 'bi-journal-check', color: '#f59e0b', category: 'Personal', tags: ['Reflection', 'Daily'], content: '## Top Wins Today\n- \n\n## Lessons Learned\n- \n\n## Tomorrow’s Top Priority\n- ' },
    ],
    profileSkillsLabel: 'Programming languages',
    profileOrgLabel: 'Company',
  },

  health_science: {
    projectCategories: ['Clinical', 'Public Health', 'Laboratory', 'Academic', 'Research', 'Community'],
    projectTechLabel: 'Clinical Tools & Methods',
    projectTechPlaceholder: 'SPSS, OSCE Checklists, Lab Assays, Field Surveys',
    projectTemplates: [
      { id: 'case-study', label: 'Clinical Case Study', icon: 'bi-hospital-fill', color: '#0d9488', category: 'Clinical', priority: 'High', status: 'In Progress', technologies: 'History Taking, Lab Findings, Differential Diagnosis', description: 'Structured clinical case report analyzing presentation, diagnostics, treatment plan, and prognosis.' },
      { id: 'public-health', label: 'Public Health Campaign', icon: 'bi-globe2', color: '#16a34a', category: 'Public Health', priority: 'High', status: 'Planning', technologies: 'Community Outreach, Health Education, Survey Data', description: 'Community disease prevention, vaccination awareness, or maternal health outreach initiative.' },
      { id: 'lab-report', label: 'Lab Practicum Project', icon: 'bi-eyedropper', color: '#7c3aed', category: 'Laboratory', priority: 'Medium', status: 'Planning', technologies: 'Microscopy, Hematology, Microbiology Cultures', description: 'Laboratory investigation with sample protocols, measurements, and diagnostic interpretation.' },
      { id: 'seminar', label: 'Medical Seminar', icon: 'bi-mortarboard-fill', color: '#2563eb', category: 'Academic', priority: 'Medium', status: 'Planning', technologies: 'PubMed Review, Clinical Guidelines, Slides', description: 'Academic seminar presentation covering current clinical evidence and pathophysiology.' },
      { id: 'epidemiology', label: 'Epidemiology Audit', icon: 'bi-bar-chart-fill', color: '#0284c7', category: 'Research', priority: 'High', status: 'Idea', technologies: 'Biostatistics, WHO Indicators, Cohort Tracking', description: 'Population-level assessment of disease prevalence, risk factors, and intervention efficacy.' },
      { id: 'care-plan', label: 'Patient Care Plan', icon: 'bi-heart-pulse-fill', color: '#dc2626', category: 'Clinical', priority: 'Medium', status: 'In Progress', technologies: 'Nursing Process, Vitals Monitoring, Medication Safety', description: 'Evidence-based nursing and patient follow-up plan for ward rotation competency.' },
    ],
    taskCategories: ['Clinical', 'Anatomy & Labs', 'Pharmacology', 'Public Health', 'Academic', 'Exam Prep', 'Personal'],
    taskTitlePlaceholder: 'e.g. Review Human Anatomy (Chapter 5)',
    taskTemplates: [
      { id: 'anatomy', label: 'Anatomy Review', icon: 'bi-heart-pulse-fill', color: '#dc2626', category: 'Anatomy & Labs', priority: 'High', status: 'To Do', tags: ['Anatomy', 'Exam'], description: 'Review organ system structures, clinical correlations, and label practice diagrams.' },
      { id: 'lab-rep', label: 'Lab Report', icon: 'bi-eyedropper', color: '#7c3aed', category: 'Anatomy & Labs', priority: 'Medium', status: 'To Do', tags: ['Lab', 'Pathology'], description: 'Compile observations, microscopy sketches, results table, and clinical discussion.' },
      { id: 'pharma', label: 'Pharmacology Drill', icon: 'bi-capsule-pill', color: '#0284c7', category: 'Pharmacology', priority: 'High', status: 'To Do', tags: ['Pharmacology', 'Drugs'], description: 'Memorize mechanisms of action, therapeutic indications, dosages, and adverse effects.' },
      { id: 'osce', label: 'OSCE Practice', icon: 'bi-hospital-fill', color: '#0d9488', category: 'Clinical', priority: 'High', status: 'In Progress', tags: ['OSCE', 'Clinical'], description: 'Practice timed clinical station checklist with peer feedback and communication cues.' },
      { id: 'epi', label: 'Epidemiology Study', icon: 'bi-globe2', color: '#16a34a', category: 'Public Health', priority: 'Medium', status: 'To Do', tags: ['Public-Health', 'Stats'], description: 'Solve incidence/prevalence problems and review outbreak investigation steps.' },
      { id: 'group', label: 'Study Group', icon: 'bi-people-fill', color: '#2563eb', category: 'Academic', priority: 'Low', status: 'To Do', tags: ['Group', 'Revision'], description: 'Discuss past exam questions and clarify difficult physiological pathways together.' },
    ],
    eventTitlePlaceholder: 'e.g. Anatomy Lecture or Clinical Ward Rotation',
    eventLocationPlaceholder: 'e.g. Room B-101, Health Science Lab, or Teaching Hospital',
    eventCategories: [
      { label: 'Lecture / Class', value: 'Academic', icon: 'bi-mortarboard-fill', color: '#16a34a' },
      { label: 'Lab / Clinical', value: 'Learning', icon: 'bi-hospital-fill', color: '#0d9488' },
      { label: 'Research', value: 'Research', icon: 'bi-eyedropper', color: '#7c3aed' },
      { label: 'Exam / Deadline', value: 'Project deadline', icon: 'bi-calendar2-check-fill', color: '#dc2626' },
      { label: 'Study Group', value: 'Meeting', icon: 'bi-people-fill', color: '#2563eb' },
      { label: 'Personal', value: 'Personal', icon: 'bi-person-fill', color: '#3b82f6' },
    ],
    goalTitlePlaceholder: 'Excel in Human Anatomy & Clinical OSCE',
    goalDescPlaceholder: 'Master core medical sciences, complete clinical rotations, and graduate at the top of Health Sciences.',
    goalFocusCategories: [
      { label: 'Clinical Mastery', icon: 'bi-hospital-fill' },
      { label: 'Medical Exams', icon: 'bi-mortarboard-fill' },
      { label: 'Public Health', icon: 'bi-globe2' },
      { label: 'Lab Skills', icon: 'bi-eyedropper' },
      { label: 'Research', icon: 'bi-journal-medical' },
      { label: 'Personal Wellness', icon: 'bi-heart-pulse-fill' },
    ],
    researchAreas: ['Clinical Medicine', 'Public Health & Epidemiology', 'Pharmacology & Toxicology', 'Microbiology & Infectious Disease', 'Maternal & Child Health', 'Nutrition & Food Safety', 'Nursing & Patient Safety', 'Medical Diagnostics'],
    researchDefaultKeywords: ['Health', 'Epidemiology', 'Clinical'],
    researchPreviewTitle: 'Community Maternal Health & Preventive Care Study',
    researchTemplates: [
      { id: 'clinical', label: 'Clinical Study', icon: 'bi-hospital-fill', color: '#0d9488', title: 'Clinical Outcomes & Triage Assessment', area: 'Clinical Medicine', type: 'Research Study', methodology: 'Experimental / Empirical', keywords: ['Clinical', 'Patients', 'Outcomes'], abstract: 'Observational study evaluating early triage accuracy and patient recovery metrics in community clinics.' },
      { id: 'epi', label: 'Epidemiology', icon: 'bi-globe2', color: '#16a34a', title: 'Infectious Disease Prevalence Survey', area: 'Public Health & Epidemiology', type: 'Research Study', methodology: 'Mixed Methods', keywords: ['Epidemiology', 'Public-Health', 'Survey'], abstract: 'Cross-sectional study assessing disease incidence, seasonal drivers, and community prevention practices.' },
      { id: 'pharma', label: 'Pharmacology', icon: 'bi-capsule-pill', color: '#0284c7', title: 'Antibiotic Stewardship & Resistance Review', area: 'Pharmacology & Toxicology', type: 'Research Paper', methodology: 'Systematic Literature Review', keywords: ['Pharmacology', 'AMR', 'Safety'], abstract: 'Evaluating rational antimicrobial prescribing practices and resistance patterns in regional healthcare.' },
      { id: 'maternal', label: 'Maternal Health', icon: 'bi-heart-pulse-fill', color: '#ec4899', title: 'Antenatal Care Access & Outcomes', area: 'Maternal & Child Health', type: 'Research Study', methodology: 'Qualitative Study', keywords: ['Maternal', 'Nutrition', 'Community'], abstract: 'Investigating barriers and educational interventions improving maternal and neonatal health indicators.' },
      { id: 'micro', label: 'Lab Diagnostics', icon: 'bi-eyedropper', color: '#7c3aed', title: 'Rapid Diagnostic Sensitivity Audit', area: 'Microbiology & Infectious Disease', type: 'Research Study', methodology: 'Experimental / Empirical', keywords: ['Microbiology', 'Lab', 'Diagnostics'], abstract: 'Comparing rapid point-of-care tests against gold-standard laboratory microscopy.' },
      { id: 'nutrition', label: 'Nutrition Study', icon: 'bi-apple', color: '#f59e0b', title: 'Community Micronutrient & Diet Study', area: 'Nutrition & Food Safety', type: 'Research Paper', methodology: 'Mixed Methods', keywords: ['Nutrition', 'Food-Safety', 'Health'], abstract: 'Analyzing dietary diversity and nutrition interventions for child growth and immunity.' },
    ],
    noteDefaultTags: ['Health-Science'],
    noteTitlePlaceholder: 'e.g. Cardiovascular Physiology & ECG Interpretation Notes',
    noteTemplates: [
      { id: 'clinical-case', label: 'Clinical Case', icon: 'bi-hospital-fill', color: '#0d9488', category: 'Academic', tags: ['Clinical', 'Case-Study'], content: '## Patient Summary\nAge / Presentation / Chief Complaint\n\n## Examination & Vitals\n- BP / HR / Temp / SpO2\n\n## Differential Diagnosis\n- Primary diagnosis\n- Differential 2\n\n## Management Plan\n- Investigations & treatment' },
      { id: 'anatomy', label: 'Anatomy Note', icon: 'bi-heart-pulse-fill', color: '#dc2626', category: 'Academic', tags: ['Anatomy', 'Physiology'], content: '## Organ / System\nLocation, blood supply, and innervation.\n\n## Key Physiological Mechanism\n- Step 1\n- Step 2\n\n## Clinical Correlation\n- Common pathology & signs' },
      { id: 'pharma', label: 'Drug Sheet', icon: 'bi-capsule-pill', color: '#0284c7', category: 'Academic', tags: ['Pharmacology', 'Drugs'], content: '## Drug Class\nPrototype examples\n\n## Mechanism of Action\n- Target receptor / pathway\n\n## Indications & Adverse Effects\n- Key clinical cautions & interactions' },
      { id: 'lab', label: 'Lab Practicum', icon: 'bi-eyedropper', color: '#7c3aed', category: 'Research', tags: ['Lab', 'Pathology'], content: '## Objective & Sample\nLab procedure overview.\n\n## Observations & Measurements\n- Finding 1\n- Finding 2\n\n## Clinical Interpretation\n- Conclusion' },
      { id: 'osce', label: 'OSCE Checklist', icon: 'bi-clipboard2-check-fill', color: '#16a34a', category: 'Academic', tags: ['OSCE', 'Checklist'], content: '## Station Prep\n- [ ] Wash hands & introduce yourself\n- [ ] Confirm patient identity & consent\n- [ ] Focused history & red flags\n- [ ] Systematic examination\n- [ ] Clear summary & safety netting' },
      { id: 'study', label: 'Lecture Summary', icon: 'bi-journal-bookmark-fill', color: '#f59e0b', category: 'Personal', tags: ['Lecture', 'Revision'], content: '## High-Yield Concepts\n- \n\n## Exam Practice Questions\n- \n\n## Topics to Review\n- ' },
    ],
    profileSkillsLabel: 'Clinical & lab competencies',
    profileOrgLabel: 'Hospital / Clinic / Faculty',
  },

  agricultural_science: {
    projectCategories: ['Agronomy', 'Soil & Water', 'Livestock', 'Field Trial', 'Research', 'Extension'],
    projectTechLabel: 'Field Methods & Tools',
    projectTechPlaceholder: 'Soil pH Kit, Drip Irrigation, Crop Trials, Yield Sampling',
    projectTemplates: [
      { id: 'crop-trial', label: 'Crop Yield Trial', icon: 'bi-tree-fill', color: '#16a34a', category: 'Agronomy', priority: 'High', status: 'In Progress', technologies: 'Plot Design, Germination Rate, Biomass & Yield Sampling', description: 'Controlled field trial comparing drought-tolerant seed varieties and spacing regimes.' },
      { id: 'soil-water', label: 'Soil & Irrigation Plan', icon: 'bi-droplet-fill', color: '#0284c7', category: 'Soil & Water', priority: 'High', status: 'Planning', technologies: 'Soil pH & NPK Testing, Drip Scheduling, Mulching', description: 'Soil fertility restoration and water-efficient irrigation project for dryland farms.' },
      { id: 'ipm', label: 'Pest Management (IPM)', icon: 'bi-bug-fill', color: '#dc2626', category: 'Field Trial', priority: 'Medium', status: 'Planning', technologies: 'Field Scouting, Biocontrol, Safe Spray Thresholds', description: 'Integrated pest and disease scouting protocol minimizing crop loss sustainably.' },
      { id: 'livestock', label: 'Livestock Care Project', icon: 'bi-shield-plus', color: '#f59e0b', category: 'Livestock', priority: 'Medium', status: 'Planning', technologies: 'Forage Balancing, Herd Hygiene, Vaccination Schedule', description: 'Improving dairy, goat, or poultry nutrition and preventive herd health practices.' },
      { id: 'extension', label: 'Farmer Extension Pilot', icon: 'bi-people-fill', color: '#0d9488', category: 'Extension', priority: 'Medium', status: 'Planning', technologies: 'Demo Plots, Field Day Training, Seasonal Calendar', description: 'Community demonstration plot sharing climate-smart practices with local farmers.' },
      { id: 'agribiz', label: 'Agribusiness Plan', icon: 'bi-graph-up-arrow', color: '#7c3aed', category: 'Research', priority: 'Medium', status: 'Idea', technologies: 'Input Costing, Post-Harvest Storage, Market Value Chain', description: 'Feasibility and farm economics model reducing post-harvest loss and boosting margins.' },
    ],
    taskCategories: ['Fieldwork', 'Soil & Crop Labs', 'Agronomy', 'Livestock', 'Academic', 'Exam Prep', 'Personal'],
    taskTitlePlaceholder: 'e.g. Measure Soil Moisture & Plot Germination',
    taskTemplates: [
      { id: 'field', label: 'Field Inspection', icon: 'bi-tree-fill', color: '#16a34a', category: 'Fieldwork', priority: 'High', status: 'To Do', tags: ['Fieldwork', 'Crops'], description: 'Inspect trial plots, measure plant height/germination, and log moisture observations.' },
      { id: 'soil-lab', label: 'Soil Lab Report', icon: 'bi-droplet-fill', color: '#0284c7', category: 'Soil & Crop Labs', priority: 'Medium', status: 'To Do', tags: ['Soil', 'Lab'], description: 'Analyze soil pH, electrical conductivity, organic matter, and NPK test findings.' },
      { id: 'scouting', label: 'Pest Scouting', icon: 'bi-bug-fill', color: '#dc2626', category: 'Fieldwork', priority: 'High', status: 'To Do', tags: ['IPM', 'Pathology'], description: 'Check leaf symptoms, record pest counts per plot, and recommend organic/IPM action.' },
      { id: 'irrig', label: 'Irrigation Check', icon: 'bi-water', color: '#0ea5e9', category: 'Agronomy', priority: 'Medium', status: 'In Progress', tags: ['Irrigation', 'Water'], description: 'Verify drip lines, schedule watering interval, and log evapotranspiration data.' },
      { id: 'agronomy', label: 'Agronomy Study', icon: 'bi-mortarboard-fill', color: '#7c3aed', category: 'Academic', priority: 'Medium', status: 'To Do', tags: ['Agronomy', 'Exam'], description: 'Review crop physiology chapters, fertilizer calculations, and lecture notes.' },
      { id: 'livestock', label: 'Livestock Check', icon: 'bi-shield-plus', color: '#f59e0b', category: 'Livestock', priority: 'Medium', status: 'To Do', tags: ['Livestock', 'Feed'], description: 'Record feed rations, water availability, and herd health observations.' },
    ],
    eventTitlePlaceholder: 'e.g. Soil Science Lab or Demonstration Farm Visit',
    eventLocationPlaceholder: 'e.g. Research Farm Plot A, Soil Lab, or Lecture Hall',
    eventCategories: [
      { label: 'Lecture / Class', value: 'Academic', icon: 'bi-mortarboard-fill', color: '#16a34a' },
      { label: 'Field / Soil Lab', value: 'Learning', icon: 'bi-tree-fill', color: '#15803d' },
      { label: 'Research Trial', value: 'Research', icon: 'bi-eyedropper', color: '#7c3aed' },
      { label: 'Exam / Harvest Due', value: 'Project deadline', icon: 'bi-calendar2-check-fill', color: '#f59e0b' },
      { label: 'Field Group', value: 'Meeting', icon: 'bi-people-fill', color: '#2563eb' },
      { label: 'Personal', value: 'Personal', icon: 'bi-person-fill', color: '#3b82f6' },
    ],
    goalTitlePlaceholder: 'Master Dryland Crop & Soil Management',
    goalDescPlaceholder: 'Develop practical agronomy, irrigation, and climate-smart farming expertise to strengthen food security.',
    goalFocusCategories: [
      { label: 'Agronomy Mastery', icon: 'bi-tree-fill' },
      { label: 'Soil & Irrigation', icon: 'bi-droplet-fill' },
      { label: 'Field Trials', icon: 'bi-sun-fill' },
      { label: 'Livestock Care', icon: 'bi-shield-plus' },
      { label: 'Research', icon: 'bi-eyedropper' },
      { label: 'Exams & Academic', icon: 'bi-mortarboard-fill' },
    ],
    researchAreas: ['Crop Science & Agronomy', 'Soil Science & Fertility', 'Irrigation & Water Conservation', 'Plant Pathology & IPM', 'Climate-Smart Agriculture', 'Animal Science & Livestock', 'Post-Harvest & Food Security', 'Agribusiness & Extension'],
    researchDefaultKeywords: ['Agronomy', 'Soil', 'Drought-Resilience'],
    researchPreviewTitle: 'Drought-Tolerant Sorghum & Soil Moisture Study',
    researchTemplates: [
      { id: 'crop', label: 'Crop Yield Study', icon: 'bi-tree-fill', color: '#16a34a', title: 'Drought-Tolerant Crop Yield Trial', area: 'Crop Science & Agronomy', type: 'Research Study', methodology: 'Experimental / Empirical', keywords: ['Sorghum', 'Yield', 'Dryland'], abstract: 'Randomized block trial evaluating germination, biomass, and grain yield across dryland varieties.' },
      { id: 'soil', label: 'Soil Fertility', icon: 'bi-droplet-fill', color: '#0284c7', title: 'Organic Compost & Soil Moisture Retention', area: 'Soil Science & Fertility', type: 'Research Study', methodology: 'Experimental / Empirical', keywords: ['Soil', 'Compost', 'NPK'], abstract: 'Assessing how biochar and compost amendments improve soil water holding capacity and nutrient availability.' },
      { id: 'pest', label: 'Plant Pathology', icon: 'bi-bug-fill', color: '#dc2626', title: 'Integrated Pest Control for Cereal Crops', area: 'Plant Pathology & IPM', type: 'Research Paper', methodology: 'Mixed Methods', keywords: ['IPM', 'Pathology', 'Biocontrol'], abstract: 'Field comparison of botanical pesticides and trap cropping against major cereal pests.' },
      { id: 'irrig', label: 'Drip Irrigation', icon: 'bi-water', color: '#0ea5e9', title: 'Low-Cost Drip Irrigation Water Efficiency', area: 'Irrigation & Water Conservation', type: 'Innovation', methodology: 'Design Science & Prototyping', keywords: ['Irrigation', 'Water', 'Smallholder'], abstract: 'Measuring water savings and yield gains of gravity-fed drip systems in semi-arid horticulture.' },
      { id: 'livestock', label: 'Livestock Study', icon: 'bi-shield-plus', color: '#f59e0b', title: 'Dry-Season Forage & Herd Nutrition Study', area: 'Animal Science & Livestock', type: 'Research Study', methodology: 'Experimental / Empirical', keywords: ['Livestock', 'Forage', 'Dairy'], abstract: 'Evaluating locally available fodder supplementation on milk yield and herd resilience.' },
      { id: 'food', label: 'Food Security', icon: 'bi-sun-fill', color: '#65a30d', title: 'Post-Harvest Storage & Grain Loss Audit', area: 'Post-Harvest & Food Security', type: 'Research Paper', methodology: 'Qualitative Study', keywords: ['Storage', 'Food-Security', 'Farmers'], abstract: 'Evaluating hermetic storage bags in reducing post-harvest insect losses for smallholder farmers.' },
    ],
    noteDefaultTags: ['Agriculture'],
    noteTitlePlaceholder: 'e.g. Soil pH Lab Results & Nitrogen Fertilization Notes',
    noteTemplates: [
      { id: 'field-log', label: 'Field Log', icon: 'bi-tree-fill', color: '#16a34a', category: 'Research', tags: ['Fieldwork', 'Crops'], content: '## Plot & Crop Info\nVariety, planting date, and growth stage.\n\n## Field Observations\n- Plant vigor & height\n- Soil moisture & weeds\n\n## Action Needed\n- Irrigation / fertilizing / scouting' },
      { id: 'soil-lab', label: 'Soil Lab Note', icon: 'bi-droplet-fill', color: '#0284c7', category: 'Academic', tags: ['Soil', 'Lab'], content: '## Sample Location & Depth\nTopsoil 0–20 cm\n\n## Measured Parameters\n- pH / EC / Texture\n- Organic matter & NPK\n\n## Fertility Recommendation\n- Compost / amendment rate' },
      { id: 'pest', label: 'Pest Scouting', icon: 'bi-bug-fill', color: '#dc2626', category: 'Research', tags: ['IPM', 'Pathology'], content: '## Symptoms Observed\nLeaf spots, wilting, or insect damage.\n\n## Suspected Cause\n- Pest / fungal / nutrient deficiency\n\n## IPM Control Plan\n- Cultural & biological steps' },
      { id: 'livestock', label: 'Livestock Log', icon: 'bi-shield-plus', color: '#f59e0b', category: 'Personal', tags: ['Livestock', 'Herd'], content: '## Herd / Group\nFeed & water summary.\n\n## Health Observations\n- Vaccinations & hygiene checks' },
      { id: 'lecture', label: 'Agronomy Note', icon: 'bi-mortarboard-fill', color: '#7c3aed', category: 'Academic', tags: ['Agronomy', 'Lecture'], content: '## Core Principles\n- \n\n## Key Formulas & Rates\n- Seeding rate / fertilizer dose\n\n## Exam Review\n- ' },
      { id: 'harvest', label: 'Harvest Review', icon: 'bi-bar-chart-fill', color: '#0c2444', category: 'Research', tags: ['Harvest', 'Yield'], content: '## Yield Summary\nkg/ha across treatments.\n\n## Storage & Lessons\n- What worked best this season?' },
    ],
    profileSkillsLabel: 'Field & lab competencies',
    profileOrgLabel: 'Research Farm / Faculty',
  },
};
