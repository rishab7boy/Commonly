export type AppRoute =
  | '/'
  | '/results'
  | '/forms'
  | '/calculators'
  | '/documents'
  | '/tools'
  | '/everyday-help'
  | '/about'
  | '/privacy'
  | '/terms'
  | '/contact';

export type Language = 'en' | 'hi';

export type SearchMode = 'auto' | 'form' | 'document' | 'calculator' | 'tool';

export type ValidToolId =
  | 'form-scholarship'
  | 'form-pdf-upload'
  | 'tool-image-to-pdf'
  | 'tool-pdf-merge'
  | 'tool-pdf-compress'
  | 'tool-image-resize'
  | 'doc-application-letter'
  | 'doc-cover-letter'
  | 'doc-resume'
  | 'help-complaint-letter'
  | 'help-bill-explainer'
  | 'calc-sgpa'
  | 'calc-cgpa'
  | 'calc-target'
  | 'calc-percentage'
  | 'calc-attendance'
  | 'calc-study'
  | 'calc-grade-converter'
  | 'calc-unit-age-date'
  | 'calc-word-counter'
  | 'calc-checklist'
  | 'none';

export interface FollowUpQuestion {
  id: string;
  question: string;
  placeholder: string;
  type: 'text' | 'textarea' | 'select';
  options?: string[];
}

export interface ProblemFinderResponse {
  category: string;
  tool: ValidToolId;
  title: string;
  summary: string;
  followUps: FollowUpQuestion[];
  matched: boolean;
  mode: 'ai' | 'local';
  note?: string;
  aiUnavailable?: boolean;
}

export type FormCategory =
  | 'College admission'
  | 'Scholarship'
  | 'Government certificate'
  | 'Job'
  | 'Internship'
  | 'Exam registration'
  | 'Complaint'
  | 'General registration';

export interface FormFieldValidation {
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  patternMessage?: string;
  type?: 'text' | 'email' | 'tel' | 'date' | 'number' | 'textarea';
  min?: number;
  max?: number;
  pastDateOnly?: boolean;
}

export interface TypedFormField {
  id: string;
  label: string;
  help: string;
  placeholder: string;
  validation: FormFieldValidation;
}

export interface TypedFormDefinition {
  id: string;
  title: string;
  category: FormCategory;
  status: 'working' | 'coming_soon';
  formatNote: string;
  purpose: string;
  authority: string;
  officialUrl: string;
  officialLabel: string;
  reviewedOn: string;
  fields: TypedFormField[];
}
