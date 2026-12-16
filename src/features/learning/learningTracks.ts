import type { LearningTrack, Profile, UserSettings } from '../../types';

export interface TrackTemplatePath {
  id: string;
  label: string;
  icon: string;
  color: string;
  title: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  duration: string;
  courses: string[];
  description: string;
}

export interface TrackTemplateCourse {
  id: string;
  label: string;
  icon: string;
  color: string;
  provider: string;
  category: string;
  hours: string;
}

export interface TrackTemplateSession {
  id: string;
  label: string;
  icon: string;
  color: string;
  duration: number;
  notes: string;
}

export interface TrackTemplateSkill {
  id: string;
  label: string;
  icon: string;
  color: string;
  name: string;
  category: string;
  level: number;
  target: number;
}

export interface TrackModuleCard {
  title: string;
  subtitle: string;
  category: string;
  icon: string;
  bg: string;
  color: string;
}

export interface TrackConfig {
  id: LearningTrack;
  label: string;
  shortLabel: string;
  badge: string;
  badgeBg: string;
  badgeColor: string;
  icon: string;
  heroGreeting: string;
  heroSubtitle: string;
  heroQuote: string;
  heroAccent: string;
  heroGradient: string;
  kpiLabels: {
    courses: string;
    completed: string;
    hours: string;
    progress: string;
  };
  sectionTitles: {
    paths: string;
    courses: string;
    skills: string;
    streak: string;
    promoTitle: string;
    promoSub: string;
    curriculumTitle: string;
    curriculumSubtitle: string;
  };
  categories: string[];
  providers: string[];
  quickModules: TrackModuleCard[];
  pathTemplates: TrackTemplatePath[];
  courseTemplates: TrackTemplateCourse[];
  sessionTemplates: TrackTemplateSession[];
  skillTemplates: TrackTemplateSkill[];
}

export function resolveLearningTrack(
  profile?: Pick<Profile, 'professional_identity' | 'is_owner'> | null,
  settings?: Pick<UserSettings, 'ui_preferences'> | null,
): LearningTrack {
  const explicit = settings?.ui_preferences?.learning_track;
  if (explicit === 'health_science' || explicit === 'agricultural_science' || explicit === 'tech') {
    return explicit;
  }
  const role = (profile?.professional_identity ?? '').toLowerCase();
  if (/health|medic|nurs|pharm|clinic|doctor|midwif|public\s*health|biomed|dent|lab\s*sci/.test(role)) {
    return 'health_science';
  }
  if (/agricult|agronom|crop|soil|livestock|veterinar|horticult|forestry|agribus|farm|irrigation/.test(role)) {
    return 'agricultural_science';
  }
  return 'tech';
}

export const LEARNING_TRACK_OPTIONS: Array<{
  id: LearningTrack;
  label: string;
  shortLabel: string;
  desc: string;
  icon: string;
  color: string;
  defaultRole: string;
}> = [
  {
    id: 'tech',
    label: 'Tech & General (Default)',
    shortLabel: 'Tech & General',
    desc: 'Software engineering, AI, data science, research & general productivity.',
    icon: 'bi-laptop',
    color: '#2563eb',
    defaultRole: 'Personal Workspace',
  },
  {
    id: 'health_science',
    label: 'Health Science Student',
    shortLabel: 'Health Science',
    desc: 'Tailored Learning Hub for Medicine, Nursing, Pharmacy, Public Health & Clinical Labs.',
    icon: 'bi-heart-pulse-fill',
    color: '#0d9488',
    defaultRole: 'Health Science Student',
  },
  {
    id: 'agricultural_science',
    label: 'Agricultural Science Student',
    shortLabel: 'Agricultural Science',
    desc: 'Tailored Learning Hub for Agronomy, Soil Science, Crop Trials, Livestock & Agribusiness.',
    icon: 'bi-tree-fill',
    color: '#16a34a',
    defaultRole: 'Agricultural Science Student',
  },
];

export const TRACK_CONFIGS: Record<LearningTrack, TrackConfig> = {
  tech: {
    id: 'tech',
    label: 'Tech & General',
    shortLabel: 'Tech & General',
    badge: 'Tech & General Track',
    badgeBg: 'rgba(56, 189, 248, 0.16)',
    badgeColor: '#38bdf8',
    icon: 'bi-mortarboard-fill',
    heroGreeting: 'Keep Learning,',
    heroSubtitle: 'Invest in your skills today, build a greater future tomorrow.',
    heroQuote: '“Knowledge is the key to innovation.”',
    heroAccent: '#97f827',
    heroGradient: '',
    kpiLabels: {
      courses: 'Total Courses',
      completed: 'Completed',
      hours: 'Study Hours',
      progress: 'Learning Progress',
    },
    sectionTitles: {
      paths: 'My Learning Paths',
      courses: 'Current Courses',
      skills: 'Skills Progress',
      streak: 'My Streak',
      promoTitle: 'Achieve More with AYUOB OS',
      promoSub: 'Learn. Build. Innovate.',
      curriculumTitle: '',
      curriculumSubtitle: '',
    },
    categories: [
      'Python',
      'Data Science',
      'Mathematics',
      'Artificial Intelligence',
      'Machine Learning',
      'Deep Learning',
      'Full-Stack Development',
      'Software Engineering',
      'Python',
      'Natural Language Processing',
      'Research Methodology',
      'Graphic and UI/UX Design',
      'Entrepreneurship',
    ],
    providers: ['Coursera', 'MIT OpenCourseWare', 'Stanford Online', 'DeepLearning.AI', 'Udemy', 'University / ZUST', 'YouTube / Self-Study'],
    quickModules: [],
    pathTemplates: [
      { id: 'ai-ml', label: 'AI & Machine Learning', icon: 'bi-robot', color: '#2563eb', title: 'AI & Machine Learning Path', category: 'Machine Learning', difficulty: 'Beginner', duration: '8–12 weeks', courses: ['Python Programming', 'Machine Learning', 'Data Science Basics'], description: 'A comprehensive learning path to master AI and Machine Learning from basics to advanced concepts.' },
      { id: 'web-dev', label: 'Web Development', icon: 'bi-laptop', color: '#1d4ed8', title: 'Full-Stack Web Engineering Path', category: 'Full-Stack Development', difficulty: 'Intermediate', duration: '8–12 weeks', courses: ['TypeScript Mastery', 'React & Astro UI', 'PostgreSQL & APIs'], description: 'Build production full-stack web apps with modern frontend architecture, APIs, and cloud deployment.' },
      { id: 'data-science', label: 'Data Science', icon: 'bi-bar-chart-line-fill', color: '#0284c7', title: 'Applied Data Science Path', category: 'Data Science', difficulty: 'Beginner', duration: '6–8 weeks', courses: ['Statistics & Probability', 'Pandas & SQL', 'Data Visualization'], description: 'Analyze real-world datasets, uncover insights, and build predictive analytics pipelines.' },
      { id: 'cloud', label: 'Cloud Computing', icon: 'bi-cloud-fill', color: '#0ea5e9', title: 'Cloud & DevOps Foundations', category: 'Software Engineering', difficulty: 'Intermediate', duration: '6–8 weeks', courses: ['Linux & Networking', 'Docker & Containers', 'Serverless Architecture'], description: 'Design, deploy, and scale resilient cloud-native systems with CI/CD automation.' },
      { id: 'cyber', label: 'Cyber Security', icon: 'bi-shield-lock-fill', color: '#1e40af', title: 'Cyber Security Essentials', category: 'Software Engineering', difficulty: 'Intermediate', duration: '8–12 weeks', courses: ['Network Security', 'Web App Security', 'Threat Modeling'], description: 'Learn defensive security fundamentals, vulnerability testing, and secure architecture.' },
      { id: 'ui-ux', label: 'UI/UX Design', icon: 'bi-palette-fill', color: '#2563eb', title: 'Product & UI/UX Design Path', category: 'Graphic and UI/UX Design', difficulty: 'Beginner', duration: '4–6 weeks', courses: ['Design Systems', 'Figma Prototyping', 'Usability Testing'], description: 'Craft intuitive, accessible interfaces and end-to-end digital product experiences.' },
    ],
    courseTemplates: [
      { id: 'dl', label: 'Deep Learning', icon: 'bi-cpu-fill', color: '#2563eb', provider: 'DeepLearning.AI', category: 'Deep Learning', hours: '35' },
      { id: 'web', label: 'Full-Stack Web', icon: 'bi-laptop', color: '#0ea5e9', provider: 'Coursera', category: 'Full-Stack Development', hours: '40' },
      { id: 'py', label: 'Python Mastery', icon: 'bi-code-slash', color: '#16a34a', provider: 'MIT OpenCourseWare', category: 'Python', hours: '25' },
      { id: 'ds', label: 'Data Science', icon: 'bi-bar-chart-fill', color: '#7c3aed', provider: 'Coursera', category: 'Data Science', hours: '30' },
      { id: 'nlp', label: 'NLP & LLMs', icon: 'bi-chat-square-text-fill', color: '#0c2444', provider: 'Stanford Online', category: 'Natural Language Processing', hours: '28' },
      { id: 'ux', label: 'UI/UX Systems', icon: 'bi-palette-fill', color: '#f59e0b', provider: 'Udemy', category: 'Graphic and UI/UX Design', hours: '18' },
    ],
    sessionTemplates: [
      { id: 'lecture', label: 'Video Lecture', icon: 'bi-play-btn-fill', color: '#2563eb', duration: 45, notes: 'Key lecture takeaways:\n- \nQuestions to review:\n- ' },
      { id: 'coding', label: 'Coding Lab', icon: 'bi-terminal-fill', color: '#16a34a', duration: 90, notes: 'Built / practiced:\n- \nBugs solved:\n- ' },
      { id: 'reading', label: 'Paper Reading', icon: 'bi-journal-text', color: '#7c3aed', duration: 60, notes: 'Paper summary:\n- Main idea:\n- Methodology:\n- Critique:' },
      { id: 'exam', label: 'Exam Prep', icon: 'bi-pencil-square', color: '#f59e0b', duration: 60, notes: 'Practice problems solved:\n- \nWeak areas to revisit:\n- ' },
      { id: 'project', label: 'Project Build', icon: 'bi-rocket-takeoff-fill', color: '#0ea5e9', duration: 120, notes: 'Milestone shipped:\n- \nNext step:\n- ' },
      { id: 'review', label: 'Quick Review', icon: 'bi-lightning-charge-fill', color: '#0c2444', duration: 25, notes: 'Spaced repetition review & flashcards completed.' },
    ],
    skillTemplates: [
      { id: 'py', label: 'Python', icon: 'bi-filetype-py', color: '#2563eb', name: 'Python & NumPy', category: 'Python', level: 65, target: 95 },
      { id: 'pytorch', label: 'PyTorch / AI', icon: 'bi-cpu-fill', color: '#7c3aed', name: 'PyTorch & Deep Learning', category: 'Deep Learning', level: 45, target: 90 },
      { id: 'ts', label: 'TypeScript', icon: 'bi-code-square', color: '#0284c7', name: 'TypeScript & React', category: 'Full-Stack Development', level: 70, target: 95 },
      { id: 'sql', label: 'SQL & Data', icon: 'bi-database-fill', color: '#16a34a', name: 'PostgreSQL & Analytics', category: 'Data Science', level: 60, target: 90 },
      { id: 'design', label: 'UI/UX Design', icon: 'bi-palette-fill', color: '#f59e0b', name: 'Design Systems & Figma', category: 'Graphic and UI/UX Design', level: 55, target: 90 },
      { id: 'writing', label: 'Research Writing', icon: 'bi-journal-richtext', color: '#0c2444', name: 'Academic Paper Writing', category: 'Research Methodology', level: 50, target: 95 },
    ],
  },

  health_science: {
    id: 'health_science',
    label: 'Health Science Student',
    shortLabel: 'Health Science',
    badge: 'Health Science Track',
    badgeBg: 'rgba(45, 212, 191, 0.2)',
    badgeColor: '#5eead4',
    icon: 'bi-heart-pulse-fill',
    heroGreeting: 'Heal & Master Medicine,',
    heroSubtitle: 'Track medical courses, clinical rotations, lab practicals, OSCE prep, and patient-care skills.',
    heroQuote: '“Wherever the art of medicine is loved, there is also a love of humanity.”',
    heroAccent: '#5eead4',
    heroGradient: 'linear-gradient(125deg, #062135 0%, #0a3c4a 55%, #0f5f63 100%)',
    kpiLabels: {
      courses: 'Medical Courses',
      completed: 'Modules Passed',
      hours: 'Clinical & Study Hrs',
      progress: 'Clinical Mastery',
    },
    sectionTitles: {
      paths: 'Clinical & Study Tracks',
      courses: 'Current Medical Courses',
      skills: 'Clinical Competencies',
      streak: 'Study & Ward Streak',
      promoTitle: 'Excel in Health Sciences',
      promoSub: 'Study. Practice. Save Lives.',
      curriculumTitle: 'Health Science Study Modules',
      curriculumSubtitle: 'Jump straight into core medical subjects, clinical logs, and OSCE competencies.',
    },
    categories: [
      'Anatomy & Physiology',
      'Pharmacology',
      'Clinical Pathology',
      'Public Health & Epidemiology',
      'Nursing & Patient Care',
      'Medical Microbiology',
      'Biochemistry',
      'Clinical Rotations & OSCE',
      'Community Health',
      'Nutrition & Dietetics',
    ],
    providers: ['Faculty of Health Sciences', 'Teaching Hospital Rotation', 'WHO OpenWHO', 'Osmosis', 'Lecturio', 'AMBOSS', 'Coursera Health'],
    quickModules: [
      { title: 'Anatomy & Physiology', subtitle: 'Body systems, histology & dissection labs', category: 'Anatomy & Physiology', icon: 'bi-heart-pulse-fill', bg: 'rgba(239, 68, 68, 0.12)', color: '#dc2626' },
      { title: 'Pharmacology', subtitle: 'Drug mechanisms, dosing & safety protocols', category: 'Pharmacology', icon: 'bi-capsule-pill', bg: 'rgba(14, 165, 233, 0.14)', color: '#0284c7' },
      { title: 'Clinical Rotations', subtitle: 'Ward rounds, case logs & OSCE checklists', category: 'Clinical Rotations & OSCE', icon: 'bi-hospital-fill', bg: 'rgba(13, 148, 136, 0.14)', color: '#0f766e' },
      { title: 'Public Health', subtitle: 'Epidemiology, biostatistics & prevention', category: 'Public Health & Epidemiology', icon: 'bi-globe2', bg: 'rgba(34, 197, 94, 0.14)', color: '#15803d' },
      { title: 'Nursing & Patient Care', subtitle: 'Vitals, triage, IV care & bedside notes', category: 'Nursing & Patient Care', icon: 'bi-bandaid-fill', bg: 'rgba(124, 58, 237, 0.12)', color: '#6d28d9' },
      { title: 'Lab Diagnostics', subtitle: 'Microbiology, hematology & pathology labs', category: 'Medical Microbiology', icon: 'bi-eyedropper', bg: 'rgba(245, 158, 11, 0.15)', color: '#b45309' },
    ],
    pathTemplates: [
      { id: 'anatomy', label: 'Anatomy & Phys.', icon: 'bi-heart-pulse-fill', color: '#dc2626', title: 'Human Anatomy & Physiology Track', category: 'Anatomy & Physiology', difficulty: 'Beginner', duration: '8–12 weeks', courses: ['Cardiovascular & Respiratory', 'Neuroanatomy Essentials', 'Musculoskeletal Lab'], description: 'Master human organ systems, physiological regulation, and anatomical lab identification.' },
      { id: 'pharma', label: 'Pharmacology', icon: 'bi-capsule-pill', color: '#0284c7', title: 'Clinical Pharmacology Mastery', category: 'Pharmacology', difficulty: 'Intermediate', duration: '8–12 weeks', courses: ['Autonomic & Cardiovascular Drugs', 'Antimicrobials & Antibiotics', 'Dosage Calculations & Safety'], description: 'Understand pharmacokinetics, pharmacodynamics, therapeutic regimens, and adverse reactions.' },
      { id: 'osce', label: 'Clinical & OSCE', icon: 'bi-hospital-fill', color: '#0f766e', title: 'Clinical Rotations & OSCE Prep', category: 'Clinical Rotations & OSCE', difficulty: 'Advanced', duration: '3–6 months', courses: ['Patient History Taking', 'Physical Examination Stations', 'Differential Diagnosis Cases'], description: 'Structured clinical rotation guide for bedside examination, ward presentations, and OSCE exams.' },
      { id: 'public-health', label: 'Public Health', icon: 'bi-globe-americas', color: '#16a34a', title: 'Public Health & Epidemiology', category: 'Public Health & Epidemiology', difficulty: 'Beginner', duration: '6–8 weeks', courses: ['Epidemiological Study Design', 'Biostatistics Foundations', 'Maternal & Community Health'], description: 'Analyze disease surveillance, outbreak response, and community health interventions.' },
      { id: 'nursing', label: 'Nursing Care', icon: 'bi-bandaid-fill', color: '#7c3aed', title: 'Nursing & Patient Care Track', category: 'Nursing & Patient Care', difficulty: 'Intermediate', duration: '8–12 weeks', courses: ['Clinical Triage & Vitals', 'Emergency & ICU Basics', 'Infection Control Protocols'], description: 'Develop compassionate, evidence-based bedside nursing skills and clinical care plans.' },
      { id: 'micro', label: 'Microbiology Lab', icon: 'bi-eyedropper', color: '#f59e0b', title: 'Medical Microbiology & Lab', category: 'Medical Microbiology', difficulty: 'Intermediate', duration: '6–8 weeks', courses: ['Bacteriology & Gram Staining', 'Virology & Parasitology', 'Clinical Lab Diagnostics'], description: 'Identify infectious pathogens, interpret lab cultures, and apply biosafety protocols.' },
    ],
    courseTemplates: [
      { id: 'anat', label: 'Human Anatomy', icon: 'bi-heart-pulse-fill', color: '#dc2626', provider: 'Faculty of Health Sciences', category: 'Anatomy & Physiology', hours: '45' },
      { id: 'pharm', label: 'Pharmacology I', icon: 'bi-capsule-pill', color: '#0284c7', provider: 'Osmosis', category: 'Pharmacology', hours: '36' },
      { id: 'epi', label: 'Epidemiology', icon: 'bi-globe2', color: '#16a34a', provider: 'WHO OpenWHO', category: 'Public Health & Epidemiology', hours: '24' },
      { id: 'path', label: 'Pathology', icon: 'bi-eyedropper', color: '#7c3aed', provider: 'Lecturio', category: 'Clinical Pathology', hours: '40' },
      { id: 'nurs', label: 'Clinical Nursing', icon: 'bi-hospital-fill', color: '#0f766e', provider: 'Teaching Hospital Rotation', category: 'Nursing & Patient Care', hours: '50' },
      { id: 'nutr', label: 'Clinical Nutrition', icon: 'bi-apple', color: '#f59e0b', provider: 'Coursera Health', category: 'Nutrition & Dietetics', hours: '20' },
    ],
    sessionTemplates: [
      { id: 'ward', label: 'Ward Round Log', icon: 'bi-hospital-fill', color: '#0f766e', duration: 90, notes: 'Department / Ward:\n- Cases observed:\n- Key clinical takeaways:\n- Follow-up reading:' },
      { id: 'anatomy-lab', label: 'Anatomy Lab', icon: 'bi-heart-pulse-fill', color: '#dc2626', duration: 60, notes: 'Structures reviewed:\n- Clinical correlations:\n- Diagrams to revisit:' },
      { id: 'osce', label: 'OSCE Practice', icon: 'bi-clipboard2-pulse-fill', color: '#2563eb', duration: 45, notes: 'Station practiced:\n- Checklist items mastered:\n- Areas to sharpen:' },
      { id: 'pharma', label: 'Drug Flashcards', icon: 'bi-capsule-pill', color: '#0284c7', duration: 30, notes: 'Drug class reviewed:\n- Mechanism of action:\n- Key side effects & contraindications:' },
      { id: 'case', label: 'Case Study', icon: 'bi-file-medical-fill', color: '#7c3aed', duration: 60, notes: 'Chief complaint:\n- Differential diagnoses:\n- Lab/imaging findings & management plan:' },
      { id: 'exam', label: 'Medical Exam Prep', icon: 'bi-journal-check', color: '#f59e0b', duration: 90, notes: 'Practice MCQs completed:\n- Score / weak topics:\n- High-yield summary:' },
    ],
    skillTemplates: [
      { id: 'vitals', label: 'Vitals & Triage', icon: 'bi-activity', color: '#dc2626', name: 'Vital Signs & Triage Assessment', category: 'Nursing & Patient Care', level: 70, target: 98 },
      { id: 'history', label: 'Patient History', icon: 'bi-chat-heart-fill', color: '#0f766e', name: 'Clinical History Taking (OSCE)', category: 'Clinical Rotations & OSCE', level: 60, target: 95 },
      { id: 'dosing', label: 'Drug Dosing', icon: 'bi-capsule-pill', color: '#0284c7', name: 'Pharmacology & Dosage Safety', category: 'Pharmacology', level: 55, target: 95 },
      { id: 'lab', label: 'Lab Reading', icon: 'bi-eyedropper', color: '#7c3aed', name: 'CBC, Chemistry & Lab Interpretation', category: 'Clinical Pathology', level: 50, target: 90 },
      { id: 'epi', label: 'Biostatistics', icon: 'bi-bar-chart-fill', color: '#16a34a', name: 'Epidemiology & Public Health Stats', category: 'Public Health & Epidemiology', level: 55, target: 90 },
      { id: 'firstaid', label: 'Emergency Care', icon: 'bi-plus-square-fill', color: '#f59e0b', name: 'BLS & Emergency Stabilization', category: 'Clinical Rotations & OSCE', level: 65, target: 98 },
    ],
  },

  agricultural_science: {
    id: 'agricultural_science',
    label: 'Agricultural Science Student',
    shortLabel: 'Agricultural Science',
    badge: 'Agricultural Science Track',
    badgeBg: 'rgba(163, 230, 53, 0.22)',
    badgeColor: '#bef264',
    icon: 'bi-tree-fill',
    heroGreeting: 'Cultivate Knowledge,',
    heroSubtitle: 'Manage agronomy courses, soil & water labs, crop yield trials, livestock studies, and fieldwork.',
    heroQuote: '“Agriculture is the foundation of civilization and sustainable food security.”',
    heroAccent: '#a3e635',
    heroGradient: 'linear-gradient(125deg, #07241a 0%, #0f3f2c 55%, #165b33 100%)',
    kpiLabels: {
      courses: 'Agri Courses',
      completed: 'Modules Passed',
      hours: 'Field & Lab Hours',
      progress: 'Agronomy Mastery',
    },
    sectionTitles: {
      paths: 'Agricultural Study Tracks',
      courses: 'Current Agri Courses',
      skills: 'Field & Lab Competencies',
      streak: 'Study & Field Streak',
      promoTitle: 'Grow Agricultural Impact',
      promoSub: 'Plant. Research. Sustain.',
      curriculumTitle: 'Agricultural Science Study Modules',
      curriculumSubtitle: 'Explore core agronomy, soil labs, livestock, and climate-smart farming disciplines.',
    },
    categories: [
      'Crop Science & Agronomy',
      'Soil Science & Fertility',
      'Irrigation & Water Management',
      'Plant Pathology & Pest Control',
      'Animal Science & Livestock',
      'Climate-Smart Agriculture',
      'Agribusiness & Farm Economics',
      'Horticulture & Seed Tech',
      'Food Security & Nutrition',
      'Agricultural Extension',
    ],
    providers: ['Faculty of Agriculture', 'University Research Farm', 'FAO eLearning Academy', 'CGIAR / ICRISAT', 'Coursera Agriculture', 'Extension Field Station'],
    quickModules: [
      { title: 'Crop Science & Agronomy', subtitle: 'Sorghum, maize, seed vigor & crop rotation', category: 'Crop Science & Agronomy', icon: 'bi-tree-fill', bg: 'rgba(34, 197, 94, 0.14)', color: '#15803d' },
      { title: 'Soil & Water Lab', subtitle: 'Soil pH, NPK nutrients & drip irrigation', category: 'Soil Science & Fertility', icon: 'bi-droplet-fill', bg: 'rgba(14, 165, 233, 0.14)', color: '#0284c7' },
      { title: 'Plant Pathology & IPM', subtitle: 'Pest scouting, fungal diseases & biocontrol', category: 'Plant Pathology & Pest Control', icon: 'bi-bug-fill', bg: 'rgba(239, 68, 68, 0.12)', color: '#dc2626' },
      { title: 'Animal & Livestock', subtitle: 'Ruminant nutrition, dairy & herd health', category: 'Animal Science & Livestock', icon: 'bi-shield-plus', bg: 'rgba(245, 158, 11, 0.15)', color: '#b45309' },
      { title: 'Climate-Smart Farming', subtitle: 'Drought resilience, mulching & dryland crops', category: 'Climate-Smart Agriculture', icon: 'bi-sun-fill', bg: 'rgba(132, 204, 22, 0.18)', color: '#4d7c0f' },
      { title: 'Agribusiness & Markets', subtitle: 'Farm budgeting, cooperatives & value chains', category: 'Agribusiness & Farm Economics', icon: 'bi-graph-up-arrow', bg: 'rgba(124, 58, 237, 0.12)', color: '#6d28d9' },
    ],
    pathTemplates: [
      { id: 'agronomy', label: 'Crop Agronomy', icon: 'bi-tree-fill', color: '#16a34a', title: 'Dryland Crop Science & Agronomy', category: 'Crop Science & Agronomy', difficulty: 'Beginner', duration: '8–12 weeks', courses: ['Seed Germination & Physiology', 'Cereal & Legume Crop Systems', 'Yield Measurement & Trials'], description: 'Master crop production principles, planting calendars, and resilient dryland agronomy.' },
      { id: 'soil-water', label: 'Soil & Irrigation', icon: 'bi-droplet-fill', color: '#0284c7', title: 'Soil Fertility & Drip Irrigation', category: 'Soil Science & Fertility', difficulty: 'Intermediate', duration: '8–12 weeks', courses: ['Soil Chemistry & pH Analysis', 'Organic Compost & NPK Balance', 'Efficient Drip Irrigation Design'], description: 'Evaluate soil profiles, restore fertility, and design water-saving irrigation systems.' },
      { id: 'pathology', label: 'Plant Protection', icon: 'bi-bug-fill', color: '#dc2626', title: 'Plant Pathology & Integrated Pest Mgmt', category: 'Plant Pathology & Pest Control', difficulty: 'Intermediate', duration: '6–8 weeks', courses: ['Field Pest Identification', 'Plant Fungal & Viral Diseases', 'Biological & Safe Pest Control'], description: 'Diagnose crop diseases early and build sustainable IPM strategies for smallholder farms.' },
      { id: 'livestock', label: 'Animal Science', icon: 'bi-heart-fill', color: '#f59e0b', title: 'Livestock Production & Herd Health', category: 'Animal Science & Livestock', difficulty: 'Beginner', duration: '8–12 weeks', courses: ['Animal Nutrition & Forage', 'Dairy & Poultry Management', 'Preventive Veterinary Hygiene'], description: 'Improve livestock productivity, pasture management, and herd disease prevention.' },
      { id: 'climate', label: 'Climate-Smart Ag', icon: 'bi-sun-fill', color: '#65a30d', title: 'Climate-Smart & Regenerative Farming', category: 'Climate-Smart Agriculture', difficulty: 'Advanced', duration: '3–6 months', courses: ['Drought-Tolerant Varieties', 'Water Harvesting & Conservation', 'Agroforestry Systems'], description: 'Build resilient agricultural systems adapted to arid climates and variable rainfall.' },
      { id: 'agribiz', label: 'Agribusiness', icon: 'bi-briefcase-fill', color: '#7c3aed', title: 'Agribusiness & Food Value Chains', category: 'Agribusiness & Farm Economics', difficulty: 'Intermediate', duration: '6–8 weeks', courses: ['Farm Cost & Margin Analysis', 'Post-Harvest Storage & Loss Reduction', 'Agricultural Cooperatives & Marketing'], description: 'Turn agricultural production into profitable, scalable agribusiness enterprises.' },
    ],
    courseTemplates: [
      { id: 'crop', label: 'Crop Production', icon: 'bi-tree-fill', color: '#16a34a', provider: 'Faculty of Agriculture', category: 'Crop Science & Agronomy', hours: '40' },
      { id: 'soil', label: 'Soil Science Lab', icon: 'bi-droplet-fill', color: '#0284c7', provider: 'University Research Farm', category: 'Soil Science & Fertility', hours: '32' },
      { id: 'ipm', label: 'Pest Management', icon: 'bi-bug-fill', color: '#dc2626', provider: 'FAO eLearning Academy', category: 'Plant Pathology & Pest Control', hours: '24' },
      { id: 'live', label: 'Animal Husbandry', icon: 'bi-shield-plus', color: '#f59e0b', provider: 'Faculty of Agriculture', category: 'Animal Science & Livestock', hours: '35' },
      { id: 'csa', label: 'Climate-Smart Ag', icon: 'bi-sun-fill', color: '#65a30d', provider: 'FAO eLearning Academy', category: 'Climate-Smart Agriculture', hours: '28' },
      { id: 'econ', label: 'Farm Economics', icon: 'bi-graph-up-arrow', color: '#7c3aed', provider: 'Coursera Agriculture', category: 'Agribusiness & Farm Economics', hours: '22' },
    ],
    sessionTemplates: [
      { id: 'field', label: 'Field Practical', icon: 'bi-tree-fill', color: '#16a34a', duration: 90, notes: 'Plot / Crop observed:\n- Growth stage & vigor:\n- Moisture / soil notes:\n- Next action:' },
      { id: 'soil-lab', label: 'Soil & Water Lab', icon: 'bi-droplet-fill', color: '#0284c7', duration: 60, notes: 'Sample location:\n- Soil pH / texture / EC:\n- Nutrient recommendation:' },
      { id: 'scouting', label: 'Pest Scouting', icon: 'bi-bug-fill', color: '#dc2626', duration: 45, notes: 'Symptoms observed:\n- Suspected pest / pathogen:\n- Recommended IPM control:' },
      { id: 'livestock', label: 'Livestock Lab', icon: 'bi-shield-plus', color: '#f59e0b', duration: 60, notes: 'Herd / Species:\n- Feed ration & water check:\n- Health observations:' },
      { id: 'lecture', label: 'Agronomy Lecture', icon: 'bi-book-half', color: '#7c3aed', duration: 45, notes: 'Key agronomic principles:\n- Calculations / formulas:\n- Exam review notes:' },
      { id: 'harvest', label: 'Yield Analysis', icon: 'bi-bar-chart-fill', color: '#0c2444', duration: 60, notes: 'Trial plot yield (kg/ha):\n- Comparison vs control:\n- Post-harvest lessons:' },
    ],
    skillTemplates: [
      { id: 'soil', label: 'Soil Testing', icon: 'bi-droplet-fill', color: '#0284c7', name: 'Soil pH, Texture & NPK Analysis', category: 'Soil Science & Fertility', level: 60, target: 95 },
      { id: 'irrig', label: 'Irrigation Design', icon: 'bi-water', color: '#0ea5e9', name: 'Drip Irrigation & Water Scheduling', category: 'Irrigation & Water Management', level: 50, target: 90 },
      { id: 'ipm', label: 'Pest & Disease ID', icon: 'bi-bug-fill', color: '#dc2626', name: 'Crop Disease Diagnosis & IPM', category: 'Plant Pathology & Pest Control', level: 55, target: 95 },
      { id: 'crop', label: 'Crop Rotation', icon: 'bi-tree-fill', color: '#16a34a', name: 'Dryland Crop Planning & Rotation', category: 'Crop Science & Agronomy', level: 65, target: 95 },
      { id: 'feed', label: 'Livestock Care', icon: 'bi-shield-plus', color: '#f59e0b', name: 'Animal Nutrition & Herd Health', category: 'Animal Science & Livestock', level: 50, target: 90 },
      { id: 'econ', label: 'Farm Budgeting', icon: 'bi-graph-up-arrow', color: '#7c3aed', name: 'Agribusiness Cost & Yield Modeling', category: 'Agribusiness & Farm Economics', level: 55, target: 90 },
    ],
  },
};
