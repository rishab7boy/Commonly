import { getApiUrl } from '../lib/apiBase';
import type {
  AppRoute,
  ProblemFinderResponse,
  SearchMode,
  ValidToolId,
} from '../types/commonly';

export interface ToolDirectoryEntry {
  id: Exclude<ValidToolId, 'none'>;
  title: string;
  category: string;
  mode: Exclude<SearchMode, 'auto'>;
  route: AppRoute;
  tab?: string;
  buttonLabel: string;
  description: string;
  keywords: string[];
}

export const TOOL_DIRECTORY: ToolDirectoryEntry[] = [
  {
    id: 'form-scholarship',
    title: 'Scholarship application letter',
    category: 'Forms & Scholarships',
    mode: 'form',
    route: '/forms',
    tab: 'scholarship',
    buttonLabel: 'Open Scholarship Application Letter',
    description: 'Guided 10-step builder with validation, live preview, and A4 PDF export.',
    keywords: ['scholarship', 'stipend', 'fellowship', 'tuition', 'fee waiver', 'nsp', 'grant'],
  },
  {
    id: 'form-autofill-assistant',
    title: 'Form Auto-Fill Assistant',
    category: 'Smart Form Assistant',
    mode: 'form',
    route: '/forms',
    tab: 'assistant',
    buttonLabel: 'Open Form Auto-Fill Assistant',
    description: 'Fill forms on your behalf from a saved non-sensitive browser profile while keeping passwords, OTPs, and IDs blank.',
    keywords: ['auto fill', 'autofill', 'fill on my behalf', 'fill form for me', 'form assistant', 'saved profile', 'fill application', 'auto-fill'],
  },
  {
    id: 'form-pdf-upload',
    title: 'Upload & fill a blank PDF form',
    category: 'Smart Form Assistant',
    mode: 'form',
    route: '/forms',
    tab: 'upload',
    buttonLabel: 'Open Upload Blank PDF',
    description: 'Inspect fillable PDF fields in your browser with plain-language help.',
    keywords: ['blank pdf', 'fillable', 'acroform', 'pdf form', 'explain form', 'fill form', 'simple language'],
  },
  {
    id: 'calc-target',
    title: 'Target CGPA planner',
    category: 'Student Calculators',
    mode: 'calculator',
    route: '/calculators',
    tab: 'target',
    buttonLabel: 'Open Target CGPA Planner',
    description: 'Find the SGPA needed in remaining semesters to reach your target CGPA, with a live what-if slider.',
    keywords: ['target cgpa', '9 cgpa', '8 cgpa', '8.5 cgpa', '9.5 cgpa', 'required sgpa', 'how much sgpa', 'remaining semester'],
  },
  {
    id: 'calc-sgpa',
    title: 'SGPA calculator',
    category: 'Student Calculators',
    mode: 'calculator',
    route: '/calculators',
    tab: 'sgpa',
    buttonLabel: 'Open SGPA Calculator',
    description: 'Calculate semester GPA from grades or marks with an editable 10-point grade scale.',
    keywords: ['sgpa', 'semester gpa', 'gpa calculator', 'subject credits', 'grade point', 'marks to grade'],
  },
  {
    id: 'calc-cgpa',
    title: 'CGPA calculator',
    category: 'Student Calculators',
    mode: 'calculator',
    route: '/calculators',
    tab: 'cgpa',
    buttonLabel: 'Open CGPA Calculator',
    description: 'Combine up to 10 semesters with weighted or equal credits and an SGPA trend chart.',
    keywords: ['cgpa', 'cumulative gpa', 'gpa', 'semester', 'overall cgpa'],
  },
  {
    id: 'calc-percentage',
    title: 'CGPA to percentage converter',
    category: 'Student Calculators',
    mode: 'calculator',
    route: '/calculators',
    tab: 'percentage',
    buttonLabel: 'Open CGPA to % Converter',
    description: 'Convert CGPA to percentage using an editable university multiplier (default 9.5).',
    keywords: ['cgpa to percentage', 'percentage', 'percent', 'multiplier', '9.5'],
  },
  {
    id: 'calc-attendance',
    title: 'Attendance calculator (75%)',
    category: 'Student Calculators',
    mode: 'calculator',
    route: '/calculators',
    tab: 'attendance',
    buttonLabel: 'Open Attendance Calculator',
    description: 'Check your current attendance % and how many classes to attend or can safely miss.',
    keywords: ['attendance', '75%', 'classes needed', 'bunk', 'present', 'absent', 'shortage'],
  },
  {
    id: 'calc-study',
    title: 'Exam countdown & study planner',
    category: 'Student Calculators',
    mode: 'calculator',
    route: '/calculators',
    tab: 'study',
    buttonLabel: 'Open Exam Countdown & Planner',
    description: 'Track upcoming exam dates and organize daily study tasks right in your browser.',
    keywords: ['exam countdown', 'countdown', 'study planner', 'study plan', 'revision', 'timetable', 'exam date'],
  },
  {
    id: 'calc-grade-converter',
    title: 'GPA / percentage to grade converter',
    category: 'Student Calculators',
    mode: 'calculator',
    route: '/calculators',
    tab: 'grade-converter',
    buttonLabel: 'Open Grade Converter',
    description: 'Convert marks, percentage, or GPA into letter grades and classification labels.',
    keywords: ['grade converter', 'grade', 'marks', 'letter grade', 'gpa to grade', 'percentage to grade'],
  },
  {
    id: 'calc-unit-age-date',
    title: 'Unit, age & date calculators',
    category: 'Practical Calculators',
    mode: 'calculator',
    route: '/calculators',
    tab: 'unit-age-date',
    buttonLabel: 'Open Unit, Age & Date Tools',
    description: 'Convert units (length, weight, temp, data), calculate exact age, or measure days between dates.',
    keywords: ['unit converter', 'age calculator', 'date calculator', 'days between', 'convert cm', 'kg to lb', 'temperature'],
  },
  {
    id: 'calc-word-counter',
    title: 'Text word counter',
    category: 'Practical Tools',
    mode: 'tool',
    route: '/calculators',
    tab: 'word-counter',
    buttonLabel: 'Open Word Counter',
    description: 'Count words, characters, sentences, paragraphs, and estimated reading time.',
    keywords: ['word counter', 'character count', 'count words', 'reading time', 'essay length'],
  },
  {
    id: 'calc-checklist',
    title: 'Document checklist builder',
    category: 'Forms & Scholarships',
    mode: 'form',
    route: '/calculators',
    tab: 'checklist',
    buttonLabel: 'Open Document Checklist',
    description: 'Interactive scholarship & college admission checklist with custom items and copy support.',
    keywords: ['checklist', 'documents needed', 'document checklist', 'admission checklist', 'scholarship documents'],
  },
  {
    id: 'tool-image-to-pdf',
    title: 'Image to PDF',
    category: 'Browser File Tools',
    mode: 'tool',
    route: '/tools',
    tab: 'image-to-pdf',
    buttonLabel: 'Open Image to PDF',
    description: 'Combine JPG or PNG images into a clean PDF completely in your browser.',
    keywords: ['image to pdf', 'photo to pdf', 'jpg to pdf', 'png to pdf', 'picture to pdf', 'scan to pdf'],
  },
  {
    id: 'tool-pdf-merge',
    title: 'Merge PDFs',
    category: 'Browser File Tools',
    mode: 'tool',
    route: '/tools',
    tab: 'pdf-merge',
    buttonLabel: 'Open PDF Merge',
    description: 'Reorder and join multiple PDF files locally with zero uploads.',
    keywords: ['merge pdf', 'combine pdf', 'join pdf', 'merge'],
  },
  {
    id: 'tool-pdf-compress',
    title: 'Compress PDF',
    category: 'Browser File Tools',
    mode: 'tool',
    route: '/tools',
    tab: 'pdf-compress',
    buttonLabel: 'Open PDF Compress',
    description: 'Re-pack PDF object streams locally in your browser to reduce redundant overhead.',
    keywords: ['compress pdf', 'reduce pdf', 'shrink pdf', 'pdf size', 'smaller pdf'],
  },
  {
    id: 'tool-image-resize',
    title: 'Image Resize',
    category: 'Browser File Tools',
    mode: 'tool',
    route: '/tools',
    tab: 'image-resize',
    buttonLabel: 'Open Image Resize',
    description: 'Resize JPG or PNG dimensions and JPEG quality locally for portal limits.',
    keywords: ['image resize', 'resize photo', 'resize image', 'photo kb', 'reduce image size', 'dimensions'],
  },
  {
    id: 'tool-scam-check',
    title: 'ScamCheck',
    category: 'Browser Safety Tools',
    mode: 'tool',
    route: '/scam-check',
    buttonLabel: 'Open ScamCheck',
    description: 'Check suspicious SMS or WhatsApp messages privately inside your browser for common warning signs.',
    keywords: [
      'scamcheck',
      'scam check',
      'scam',
      'fraud',
      'phishing',
      'suspicious message',
      'sms scam',
      'whatsapp scam',
      'yeh message fraud hai kya',
      'dhoka',
      'thagi',
      'farzi',
      'स्कैम',
      'धोखा',
      'फर्जी',
      '1930',
    ],
  },
  {
    id: 'doc-application-letter',
    title: 'Application letter builder',
    category: 'Documents',
    mode: 'document',
    route: '/documents',
    tab: 'application',
    buttonLabel: 'Open Application Letter Builder',
    description: 'Write a formal application, leave, or bonafide request letter and export A4 PDF.',
    keywords: ['application letter', 'leave letter', 'bonafide', 'permission letter', 'request letter', 'formal letter'],
  },
  {
    id: 'doc-cover-letter',
    title: 'Cover letter builder',
    category: 'Documents',
    mode: 'document',
    route: '/documents',
    tab: 'cover',
    buttonLabel: 'Open Cover Letter Builder',
    description: 'Draft a clear cover letter for jobs or internships and download as A4 PDF.',
    keywords: ['cover letter', 'job letter', 'internship letter'],
  },
  {
    id: 'doc-resume',
    title: 'Resume builder',
    category: 'Documents',
    mode: 'document',
    route: '/documents',
    tab: 'resume',
    buttonLabel: 'Open Resume Builder',
    description: 'Editable monochrome resume builder with live preview and multi-page A4 PDF export.',
    keywords: ['resume', 'cv', 'biodata', 'curriculum vitae', 'internship resume'],
  },
  {
    id: 'help-complaint-letter',
    title: 'Complaint, refund & warranty drafts',
    category: 'Everyday Help',
    mode: 'document',
    route: '/everyday-help',
    tab: 'complaint',
    buttonLabel: 'Open Complaint & Refund Drafts',
    description: 'Structured refund request, warranty claim, or consumer complaint letter drafts.',
    keywords: ['complaint', 'refund', 'warranty', 'defective', 'damaged', 'return', 'dispute', 'consumer'],
  },
  {
    id: 'help-bill-explainer',
    title: 'Bill & notice explainer',
    category: 'Everyday Help',
    mode: 'tool',
    route: '/everyday-help',
    tab: 'bill',
    buttonLabel: 'Open Bill & Notice Explainer',
    description: 'Paste a bill or fee notice for a plain-language breakdown of charges and dates.',
    keywords: ['bill', 'invoice', 'electricity', 'water bill', 'receipt', 'fee notice', 'challan', 'explain bill'],
  },
  {
    id: 'biz-invoice',
    title: 'Client Invoice Builder',
    category: 'Business & Software Teams',
    mode: 'document',
    route: '/workspace',
    tab: 'invoice',
    buttonLabel: 'Open Invoice Builder',
    description: 'Create multi-currency client invoices with line items, GST/tax, discounts, live preview, and A4 PDF export.',
    keywords: ['client invoice', 'gst invoice', 'tax invoice', 'billing', 'freelance invoice', 'software invoice', 'invoice generator'],
  },
  {
    id: 'biz-proposal',
    title: 'Proposal & SOW Generator',
    category: 'Business & Software Teams',
    mode: 'document',
    route: '/workspace',
    tab: 'proposal',
    buttonLabel: 'Open Proposal & SOW Generator',
    description: 'Turn a client brief into an editable project proposal and Statement of Work with A4 PDF export.',
    keywords: ['proposal', 'sow', 'statement of work', 'project quote', 'scope of work', 'client pitch', 'quotation'],
  },
  {
    id: 'biz-bug-report',
    title: 'QA Bug Report & Incident Postmortem',
    category: 'Business & Software Teams',
    mode: 'document',
    route: '/workspace',
    tab: 'bug-report',
    buttonLabel: 'Open Bug & Postmortem Builder',
    description: 'Draft structured Markdown bug tickets and incident postmortems with copy and A4 PDF download.',
    keywords: ['bug report', 'postmortem', 'incident report', 'qa ticket', 'jira ticket', 'outage report', 'root cause'],
  },
  {
    id: 'biz-meeting-notes',
    title: 'Meeting Notes → Action Items',
    category: 'Business & Software Teams',
    mode: 'tool',
    route: '/workspace',
    tab: 'meeting-notes',
    buttonLabel: 'Open Meeting Notes Extractor',
    description: 'Convert raw standup or client notes into summaries, decisions, action items, and open questions.',
    keywords: ['meeting notes', 'action items', 'standup notes', 'minutes of meeting', 'mom', 'meeting summary'],
  },
  {
    id: 'biz-nda-explainer',
    title: 'NDA & Contract Clause Explainer',
    category: 'Business & Software Teams',
    mode: 'tool',
    route: '/workspace',
    tab: 'nda-explainer',
    buttonLabel: 'Open NDA & Contract Explainer',
    description: 'Get a plain-language breakdown of confidentiality, IP, SLA, or freelance agreement clauses.',
    keywords: ['nda', 'contract', 'agreement', 'sla', 'clause', 'non-disclosure', 'ip ownership', 'terms review'],
  },
  {
    id: 'biz-release-checklist',
    title: 'Software Release & Launch Checklist',
    category: 'Business & Software Teams',
    mode: 'tool',
    route: '/workspace',
    tab: 'release-checklist',
    buttonLabel: 'Open Release Checklist',
    description: 'Interactive pre-launch checklist saved locally in your browser with Markdown copy support.',
    keywords: ['release checklist', 'launch checklist', 'deployment checklist', 'go live', 'qa checklist', 'production deploy'],
  },
  {
    id: 'biz-prd',
    title: 'PRD & API Spec Brief',
    category: 'Business & Software Teams',
    mode: 'document',
    route: '/workspace',
    tab: 'prd',
    buttonLabel: 'Open PRD & Spec Builder',
    description: 'Turn feature notes into a structured PRD with user stories, API notes, edge cases, and acceptance criteria.',
    keywords: ['prd', 'product spec', 'api spec', 'requirements doc', 'feature spec', 'user stories', 'technical spec'],
  },
  {
    id: 'biz-support-reply',
    title: 'Support & Escalation Reply',
    category: 'Business & Software Teams',
    mode: 'document',
    route: '/workspace',
    tab: 'support-reply',
    buttonLabel: 'Open Support Reply Builder',
    description: 'Draft calm customer replies for delays, outages, billing disputes, or escalated complaints.',
    keywords: ['support reply', 'customer escalation', 'outage update', 'angry customer', 'sla breach', 'billing dispute', 'apology email'],
  },
  {
    id: 'biz-hr-docs',
    title: 'Hiring & HR Document Pack',
    category: 'Business & Software Teams',
    mode: 'document',
    route: '/workspace',
    tab: 'hr-docs',
    buttonLabel: 'Open HR Document Pack',
    description: 'Create job descriptions, offer letters, internship certificates, and experience letters as A4 PDF.',
    keywords: ['job description', 'offer letter', 'hiring', 'experience letter', 'internship certificate', 'relieving letter', 'hr'],
  },
  {
    id: 'biz-sop',
    title: 'SOP & Process Builder',
    category: 'Business & Software Teams',
    mode: 'document',
    route: '/workspace',
    tab: 'sop',
    buttonLabel: 'Open SOP Builder',
    description: 'Document repeatable workflows with owner, numbered steps, quality checks, and escalation path.',
    keywords: ['sop', 'standard operating procedure', 'runbook', 'playbook', 'process doc', 'workflow', 'onboarding guide'],
  },
  {
    id: 'biz-security-policy',
    title: 'Security & Privacy Policy Kit',
    category: 'Business & Software Teams',
    mode: 'document',
    route: '/workspace',
    tab: 'security-policy',
    buttonLabel: 'Open Security & Privacy Kit',
    description: 'Baseline incident response plan, acceptable use note, or plain-language privacy summary (guidance only).',
    keywords: ['security policy', 'incident response', 'acceptable use', 'privacy summary', 'data protection', 'compliance', 'security plan'],
  },
  {
    id: 'biz-vendor-eval',
    title: 'Vendor & Cost Comparison Matrix',
    category: 'Business & Software Teams',
    mode: 'calculator',
    route: '/workspace',
    tab: 'vendor-eval',
    buttonLabel: 'Open Vendor Comparison',
    description: 'Compare SaaS tools, cloud hosts, or suppliers side-by-side with weighted scores and PDF summary.',
    keywords: ['vendor comparison', 'compare saas', 'supplier comparison', 'procurement', 'decision matrix', 'evaluate tools', 'build vs buy'],
  },
];

export function getToolEntry(id: ValidToolId): ToolDirectoryEntry | null {
  if (id === 'none') return null;
  return TOOL_DIRECTORY.find((item) => item.id === id) ?? null;
}

export function getLiveSuggestions(query: string, mode: SearchMode = 'auto'): ToolDirectoryEntry[] {
  const pool =
    mode === 'auto' ? TOOL_DIRECTORY : TOOL_DIRECTORY.filter((item) => item.mode === mode);
  const q = query.trim().toLowerCase();
  if (!q) {
    return pool.slice(0, 6);
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  const scored = pool
    .map((entry) => {
      const hay = `${entry.title} ${entry.category} ${entry.description} ${entry.keywords.join(' ')}`.toLowerCase();
      let score = 0;
      if (entry.title.toLowerCase().includes(q)) score += 6;
      if (entry.keywords.some((kw) => kw.includes(q) || q.includes(kw))) score += 5;
      for (const tok of tokens) {
        if (tok.length >= 2 && hay.includes(tok)) score += 2;
      }
      return { entry, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((item) => item.entry);

  return scored;
}

/**
 * 100% browser-side deterministic keyword router.
 * Always returns a clear, visible result with no backend or API key required.
 */
export function localRouteProblem(
  rawQuery: string,
  searchMode: SearchMode = 'auto'
): ProblemFinderResponse {
  const q = rawQuery.trim().toLowerCase();

  // Check if user wants a Target CGPA calculation (e.g., "9 cgpa", "i want 9 cgpa", "target 8.5")
  const wantsTarget =
    /\b(target|goal|reach|want|need|how much sgpa|required sgpa|remaining)\b/.test(q) &&
    /\b(cgpa|sgpa|gpa|grade)\b/.test(q);
  const explicitTargetNum = /\b(10|[6-9](?:\.\d+)?)\s*(cgpa|gpa)\b/.test(q);

  if (wantsTarget || explicitTargetNum) {
    const match = q.match(/\b(10|[6-9](?:\.\d+)?)\s*(?:cgpa|gpa)?\b/);
    return {
      category: 'Student Calculators',
      tool: 'calc-target',
      title: 'Target CGPA planner',
      summary:
        'Enter your completed semesters and target CGPA to calculate the exact average SGPA needed in the remaining semesters, with a live what-if slider.',
      followUps: [
        {
          id: 'targetCgpa',
          question: 'What target CGPA are you aiming for?',
          placeholder: match ? match[1] : 'e.g. 9',
          type: 'text',
        },
        {
          id: 'totalSemesters',
          question: 'How many total semesters are in your program?',
          placeholder: 'e.g. 8',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'local',
    };
  }

  // Student Calculators & Practical Tools
  if (/\b(attendance|bunk|75%|classes needed|shortage|present|absent)\b/.test(q)) {
    return {
      category: 'Student Calculators',
      tool: 'calc-attendance',
      title: 'Attendance calculator (75%)',
      summary:
        'Check your current attendance percentage and see how many classes you must attend to reach your target (default 75%) or how many you can miss safely.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(countdown|exam date|study planner|study plan|revision|timetable)\b/.test(q)) {
    return {
      category: 'Student Calculators',
      tool: 'calc-study',
      title: 'Exam countdown & study planner',
      summary: 'Track upcoming exam dates with live day counts and manage your daily study checklist locally.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(checklist|documents needed|document list|required documents)\b/.test(q)) {
    return {
      category: 'Forms & Scholarships',
      tool: 'calc-checklist',
      title: 'Document checklist builder',
      summary: 'Organize scholarship or college admission documents with checkboxes, custom entries, and copy support.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(word count|word counter|character count|count words|reading time)\b/.test(q)) {
    return {
      category: 'Practical Tools',
      tool: 'calc-word-counter',
      title: 'Text word counter',
      summary: 'Count words, characters, sentences, paragraphs, and reading time directly in your browser.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(unit converter|age calculator|date calculator|days between|calculate age|celsius|fahrenheit|km to mile|kg to lb)\b/.test(q)) {
    return {
      category: 'Practical Calculators',
      tool: 'calc-unit-age-date',
      title: 'Unit, age & date calculators',
      summary: 'Convert everyday units, calculate exact age from date of birth, or count days between two dates.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(sgpa)\b/.test(q) || (/\b(marks)\b/.test(q) && /\b(grade|credit|semester)\b/.test(q))) {
    return {
      category: 'Student Calculators',
      tool: 'calc-sgpa',
      title: 'SGPA calculator',
      summary:
        'Add subjects with credits and grades (or marks) using an editable 10-point grade scale to compute your semester SGPA.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(percentage|percent|9\.5|multiplier)\b/.test(q) && (/\b(cgpa|gpa|convert)\b/.test(q) || searchMode === 'calculator')) {
    return {
      category: 'Student Calculators',
      tool: 'calc-percentage',
      title: 'CGPA to percentage converter',
      summary: 'Convert CGPA to percentage with an editable multiplier (default 9.5) and clear university-rule notes.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(grade converter|gpa to grade|percentage to grade|letter grade)\b/.test(q) || (/\b(grade|marks)\b/.test(q) && !/\b(sgpa|cgpa)\b/.test(q))) {
    return {
      category: 'Student Calculators',
      tool: 'calc-grade-converter',
      title: 'GPA / percentage to grade converter',
      summary: 'Convert GPA or percentage scores to letter grades using customizable university thresholds.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(cgpa|gpa|semester)\b/.test(q)) {
    return {
      category: 'Student Calculators',
      tool: 'calc-cgpa',
      title: 'CGPA calculator',
      summary:
        'Enter SGPA and optional credits for up to 10 semesters to calculate cumulative CGPA and view your trend chart.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(scholarship|stipend|fellowship|tuition aid|fee waiver|nsp)\b/.test(q)) {
    return {
      category: 'Scholarship',
      tool: 'form-scholarship',
      title: 'Scholarship application letter',
      summary:
        'A guided 10-step builder that collects your academic details, validates them, and creates a ready-to-download A4 PDF letter.',
      followUps: [
        {
          id: 'scholarshipName',
          question: 'Which scholarship are you applying for?',
          placeholder: 'e.g. Post Matric Scholarship 2026',
          type: 'text',
        },
        {
          id: 'institution',
          question: 'What is the name of your school, college, or university?',
          placeholder: 'e.g. Government Science College',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'local',
    };
  }

  if (
    /\b(auto[- ]?fill|fill.*behalf|fill.*for me|fill out.*for me|saved profile|autofill)\b/.test(q)
  ) {
    return {
      category: 'Smart Form Assistant',
      tool: 'form-autofill-assistant',
      title: 'Form Auto-Fill Assistant',
      summary:
        'Use a saved non-sensitive browser profile to pre-fill form fields or fillable PDFs on your behalf. Passwords, OTPs, PINs, cards, and ID numbers are always flagged and left blank.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (
    /\b(explain.*form|blank pdf|fill.*pdf|fillable|acroform|pdf form|explain.*field|simple language)\b/.test(q) ||
    (q.includes('pdf') && /\b(fill|form|explain|understand)\b/.test(q))
  ) {
    return {
      category: 'Smart Form Assistant',
      tool: 'form-pdf-upload',
      title: 'Upload & fill a blank PDF form',
      summary:
        'Upload a fillable PDF in your browser. Commonly reads the fields, explains each one in simple language, and generates a filled copy.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(image to pdf|photo to pdf|jpg to pdf|png to pdf|convert.*image.*pdf|picture.*pdf)\b/.test(q) || (q.includes('image') && q.includes('pdf')) || (q.includes('photo') && q.includes('pdf'))) {
    return {
      category: 'Browser File Tools',
      tool: 'tool-image-to-pdf',
      title: 'Image to PDF',
      summary: 'Combine one or more JPG or PNG images into a clean PDF directly inside your browser without uploading files.',
      followUps: [
        {
          id: 'pageSize',
          question: 'Which page format do you prefer?',
          placeholder: 'Select page format',
          type: 'select',
          options: ['A4 standard', 'Fit to image size'],
        },
      ],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(merge|combine|join)\b/.test(q) && q.includes('pdf')) {
    return {
      category: 'Browser File Tools',
      tool: 'tool-pdf-merge',
      title: 'Merge PDFs',
      summary: 'Combine two or more PDF files in the exact order you choose, processed completely in your browser.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(compress|reduce|smaller|shrink|size)\b/.test(q) && q.includes('pdf')) {
    return {
      category: 'Browser File Tools',
      tool: 'tool-pdf-compress',
      title: 'Compress PDF',
      summary: 'Optimize PDF structure locally in your browser to reduce file size where redundant objects exist.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (
    /\b(scam\s*check|scam|scammer|fraud|fraudulent|phishing|dhoka|dhokha|thagi|farzi)\b|\b(spam|fake|suspicious|nakli)\s+(sms|msg|message|whatsapp|link|kyc|otp)\b|\b(check|verify)\s+(this\s+)?(sms|whatsapp|suspicious)\s*(message|msg)?\b|फर्जी|धोखा|ठगी|स्कैम/i.test(
      q
    )
  ) {
    return {
      category: 'Browser Safety Tools',
      tool: 'tool-scam-check',
      title: 'ScamCheck',
      summary:
        'Open ScamCheck to paste the suspicious SMS or WhatsApp message and check it privately on your device.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(resize|dimension|shrink|crop|scale|kb|mb)\b/.test(q) && /\b(image|photo|picture|jpg|png)\b/.test(q)) {
    return {
      category: 'Browser File Tools',
      tool: 'tool-image-resize',
      title: 'Image Resize',
      summary: 'Resize JPG or PNG dimensions and adjust export quality locally in your browser.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(resume|cv|biodata|curriculum vitae|internship resume)\b/.test(q)) {
    return {
      category: 'Documents',
      tool: 'doc-resume',
      title: 'Resume Builder',
      summary: 'Build a clean, monochrome one- or two-page resume with live preview and instant A4 PDF export.',
      followUps: [
        {
          id: 'targetRole',
          question: 'What internship or role are you targeting?',
          placeholder: 'e.g. Software Engineering Intern',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(cover letter|job letter|internship letter)\b/.test(q)) {
    return {
      category: 'Documents',
      tool: 'doc-cover-letter',
      title: 'Cover Letter Builder',
      summary: 'Draft a clear, structured cover letter tailored to a role and download it as an A4 PDF.',
      followUps: [
        {
          id: 'roleTitle',
          question: 'Which role or internship are you applying to?',
          placeholder: 'e.g. Operations Associate',
          type: 'text',
        },
        {
          id: 'companyName',
          question: 'What is the company or organisation name?',
          placeholder: 'e.g. Acme Systems',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(application letter|leave letter|bonafide|permission letter|request letter|admission letter|formal letter)\b/.test(q)) {
    return {
      category: 'Documents',
      tool: 'doc-application-letter',
      title: 'Application Letter Builder',
      summary: 'Write a formal application or request letter for a college, employer, or office and export it as an A4 PDF.',
      followUps: [
        {
          id: 'recipient',
          question: 'Who is the letter addressed to?',
          placeholder: 'e.g. The Principal / HR Manager',
          type: 'text',
        },
        {
          id: 'subject',
          question: 'What is the main subject of your application?',
          placeholder: 'e.g. Request for bonafide certificate',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(complaint|refund|warranty|defective|damaged|return|cancel|dispute|chargeback|consumer)\b/.test(q)) {
    return {
      category: 'Everyday Help',
      tool: 'help-complaint-letter',
      title: 'Complaint, Refund & Warranty Letter Drafts',
      summary: 'Prepare a structured complaint, refund request, or warranty claim letter with clear facts and requested resolution.',
      followUps: [
        {
          id: 'letterType',
          question: 'Which kind of draft do you need?',
          placeholder: 'Select draft type',
          type: 'select',
          options: ['Refund Request', 'Consumer Complaint', 'Warranty Claim'],
        },
        {
          id: 'company',
          question: 'Which company or seller is this addressed to?',
          placeholder: 'e.g. Online Store Support',
          type: 'text',
        },
      ],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(client invoice|gst invoice|tax invoice|create invoice|generate invoice|billing|freelance invoice|quotation)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-invoice',
      title: 'Client Invoice Builder',
      summary:
        'Build a multi-currency invoice with line items, discounts, and GST/tax calculations, preview live totals, and export an A4 PDF.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(proposal|sow|statement of work|scope of work|project quote|software quote|client pitch)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-proposal',
      title: 'Proposal & SOW Generator',
      summary:
        'Turn a client brief into a structured project proposal and Statement of Work you can edit and download as an A4 PDF.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(bug report|postmortem|incident report|qa ticket|jira ticket|outage|root cause)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-bug-report',
      title: 'QA Bug Report & Incident Postmortem',
      summary:
        'Create clean Markdown bug tickets or incident postmortems with severity, reproduction steps, and A4 PDF export.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(meeting notes|action items|standup|minutes of meeting|mom|meeting summary)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-meeting-notes',
      title: 'Meeting Notes → Action Items',
      summary:
        'Paste raw meeting or standup notes to extract a concise summary, decisions, action items, and open questions.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(nda|non-disclosure|contract|sla|agreement clause|freelance agreement|ip ownership)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-nda-explainer',
      title: 'NDA & Contract Clause Explainer',
      summary:
        'Paste an NDA, SLA, or contract clause for a plain-language breakdown of obligations and watch-outs (guidance only).',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(release checklist|launch checklist|deployment checklist|go live|deploy checklist|qa checklist)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-release-checklist',
      title: 'Software Release & Launch Checklist',
      summary:
        'Track pre-launch engineering checks locally in your browser and copy the checklist as Markdown.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(prd|product spec|api spec|feature spec|requirements doc|user stor|technical spec)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-prd',
      title: 'PRD & API Spec Brief',
      summary:
        'Structure rough product ideas into a clear PRD with user stories, API notes, edge cases, and acceptance criteria.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(support reply|escalation|angry customer|sla breach|outage update|client apology|ticket reply|billing dispute)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-support-reply',
      title: 'Support & Escalation Reply',
      summary:
        'Draft calm, factual email replies for customer delays, service outages, billing disputes, or escalations.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(job description|offer letter|hiring|experience letter|internship certificate|relieving letter|hr doc)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-hr-docs',
      title: 'Hiring & HR Document Pack',
      summary:
        'Generate job descriptions, offer letters, internship certificates, and experience letters for any company role.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(sop|standard operating procedure|runbook|playbook|process doc|workflow doc|onboarding guide)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-sop',
      title: 'SOP & Process Builder',
      summary:
        'Turn rough workflow steps into a clean Standard Operating Procedure with owner, checks, and escalation path.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(security policy|incident response|acceptable use|privacy summary|data protection|compliance|security plan)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-security-policy',
      title: 'Security & Privacy Policy Kit',
      summary:
        'Draft baseline incident response plans, employee acceptable use notes, or plain-language privacy summaries (guidance only).',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(vendor|supplier|compare saas|compare tools|procurement|decision matrix|build vs buy)\b/.test(q)) {
    return {
      category: 'Business & Software Teams',
      tool: 'biz-vendor-eval',
      title: 'Vendor & Cost Comparison Matrix',
      summary:
        'Score SaaS tools, cloud providers, or suppliers side-by-side by cost, reliability, security, support, and lock-in risk.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  if (/\b(bill|invoice|receipt|statement|electricity|water|phone|fee notice|challan|notice|explain.*bill)\b/.test(q)) {
    return {
      category: 'Everyday Help',
      tool: 'help-bill-explainer',
      title: 'Bill & Notice Explainer',
      summary: 'Paste text from a bill or notice to get a plain-language breakdown of charges, due dates, and practical next steps.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  // If the user explicitly selected a mode (and typed words), route politely to that category's primary tool or unmatched
  if (searchMode === 'calculator') {
    return {
      category: 'Student Calculators',
      tool: 'calc-sgpa',
      title: 'Student Calculators Hub',
      summary:
        'We did not find a more specific calculator match, so here is our Student Calculators hub including SGPA, CGPA, Target CGPA, Attendance, and more.',
      followUps: [],
      matched: true,
      mode: 'local',
    };
  }

  return {
    category: 'No exact match',
    tool: 'none',
    title: 'No exact tool found for that request',
    summary:
      'Commonly only routes to tools that actually work end-to-end. Your request did not match our current forms, calculators, documents, file tools, or everyday help templates.',
    followUps: [],
    matched: false,
    mode: 'local',
  };
}

/**
 * Browser-first problem resolution:
 * 1) Runs deterministic local keyword routing immediately (never requires a server or API key).
 * 2) Optionally tries the AI endpoint with a 6-second timeout.
 * 3) If AI fails, times out, or returns invalid/unconfigured state, quietly keeps the local result
 *    with a subtle note only when AI was unavailable.
 */
export async function resolveProblem(
  rawQuery: string,
  searchMode: SearchMode = 'auto'
): Promise<ProblemFinderResponse> {
  const localResult = localRouteProblem(rawQuery, searchMode);
  const endpoint = getApiUrl('/api/problem-finder');
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 16000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: rawQuery, mode: searchMode }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ...localResult,
        aiUnavailable: true,
        note: 'Using instant browser routing (AI unavailable).',
      };
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ...localResult,
        aiUnavailable: true,
        note: 'Using instant browser routing (AI unavailable).',
      };
    }

    const data = (await response.json()) as ProblemFinderResponse & { mode?: string };
    // Only replace local match with AI if AI genuinely ran (not server keyword fallback) and returned a known tool
    if (data.mode === 'ai' && data.tool && getToolEntry(data.tool)) {
      return {
        ...data,
        mode: 'ai',
        matched: data.tool !== 'none',
      };
    }

    // If AI returned unconfigured fallback or unknown tool, trust our comprehensive browser router
    if (data.mode !== 'ai') {
      return {
        ...localResult,
        aiUnavailable: true,
        note: 'Using instant browser routing (AI routing not configured).',
      };
    }

    return localResult;
  } catch {
    return {
      ...localResult,
      aiUnavailable: true,
      note: 'Using instant browser routing (AI unavailable).',
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}
