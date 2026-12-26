import { useEffect, useState } from 'react';
import {
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  createId,
  formatFileSize,
  formatShortDate,
  type CustomProject,
  type EducationItem,
  type ExperienceItem,
  type GitHubCache,
  type PortfolioData,
  type SkillGroup,
  type StoredPhotoFile,
  type StoredResumeFile,
} from '../../lib/portfolioStore';

type EditorTab = 'profile' | 'github' | 'resume' | 'cv';

interface PortfolioEditorDrawerProps {
  open: boolean;
  initialTab?: EditorTab;
  onClose: () => void;
  data: PortfolioData;
  onChange: (next: PortfolioData) => void;
  onResetDefaults: () => void;
  githubCache: GitHubCache | null;
  githubLoading: boolean;
  githubError: string | null;
  onSyncGitHub: (usernameOrUrl: string) => Promise<void>;
  onDisconnectGitHub: () => void;
  resumeFile: StoredResumeFile | null;
  onUploadResume: (file: File) => Promise<void>;
  onRemoveResume: () => Promise<void>;
  photoFile: StoredPhotoFile | null;
  onUploadPhoto: (file: File) => Promise<void>;
  onRemovePhoto: () => Promise<void>;
}

const INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-[#2563EB] focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA]';

const LABEL_CLASS = 'block text-xs font-semibold text-neutral-700 dark:text-neutral-300';

export function PortfolioEditorDrawer({
  open,
  initialTab = 'profile',
  onClose,
  data,
  onChange,
  onResetDefaults,
  githubCache,
  githubLoading,
  githubError,
  onSyncGitHub,
  onDisconnectGitHub,
  resumeFile,
  onUploadResume,
  onRemoveResume,
  photoFile,
  onUploadPhoto,
  onRemovePhoto,
}: PortfolioEditorDrawerProps) {
  const [tab, setTab] = useState<EditorTab>(initialTab);
  const [ghInput, setGhInput] = useState(data.githubUsername);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setGhInput(data.githubUsername || githubCache?.username || '');
    }
  }, [open, initialTab, data.githubUsername, githubCache?.username]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const update = (patch: Partial<PortfolioData>) => onChange({ ...data, ...patch });

  const handleResumeInput = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setUploadingResume(true);
    try {
      await onUploadResume(file);
    } finally {
      setUploadingResume(false);
    }
  };

  const handlePhotoInput = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      await onUploadPhoto(file);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const addExperience = () => {
    const item: ExperienceItem = {
      id: createId('exp'),
      role: '',
      company: '',
      period: '',
      location: '',
      summary: '',
      highlights: [],
    };
    update({ experience: [...data.experience, item] });
  };

  const updateExperience = (id: string, patch: Partial<ExperienceItem>) => {
    update({
      experience: data.experience.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const addEducation = () => {
    const item: EducationItem = {
      id: createId('edu'),
      degree: '',
      school: '',
      period: '',
      details: '',
    };
    update({ education: [...data.education, item] });
  };

  const updateEducation = (id: string, patch: Partial<EducationItem>) => {
    update({
      education: data.education.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const addProject = () => {
    const item: CustomProject = {
      id: createId('proj'),
      title: '',
      year: String(new Date().getFullYear()),
      role: '',
      description: '',
      stack: '',
      url: '',
      repoUrl: '',
    };
    update({ customProjects: [...data.customProjects, item] });
  };

  const updateProject = (id: string, patch: Partial<CustomProject>) => {
    update({
      customProjects: data.customProjects.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  };

  const addSkillGroup = () => {
    const item: SkillGroup = {
      id: createId('sk'),
      label: '',
      items: [],
    };
    update({ skillGroups: [...data.skillGroups, item] });
  };

  const updateSkillGroup = (id: string, patch: Partial<SkillGroup>) => {
    update({
      skillGroups: data.skillGroups.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const tabs: Array<{ id: EditorTab; label: string }> = [
    { id: 'profile', label: 'Profile' },
    { id: 'github', label: 'GitHub' },
    { id: 'resume', label: 'Resume' },
    { id: 'cv', label: 'CV & Work' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-neutral-950/50 print:hidden dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-label="Edit portfolio"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-xl flex-col border-l border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#0B0F17]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
          <div>
            <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
              Edit Portfolio
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Changes save automatically in this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-300 text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="border-b border-neutral-200 px-6 py-3 dark:border-neutral-800">
          <div className="inline-flex rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900">
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {tab === 'profile' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pf-name" className={LABEL_CLASS}>
                    Full Name
                  </label>
                  <input
                    id="pf-name"
                    type="text"
                    value={data.name}
                    onChange={(e) => update({ name: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="pf-role" className={LABEL_CLASS}>
                    Role / Title
                  </label>
                  <input
                    id="pf-role"
                    type="text"
                    value={data.role}
                    onChange={(e) => update({ role: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="pf-headline" className={LABEL_CLASS}>
                  Headline
                </label>
                <input
                  id="pf-headline"
                  type="text"
                  value={data.headline}
                  onChange={(e) => update({ headline: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="pf-bio" className={LABEL_CLASS}>
                  Short Bio
                </label>
                <textarea
                  id="pf-bio"
                  rows={3}
                  value={data.bio}
                  onChange={(e) => update({ bio: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pf-email" className={LABEL_CLASS}>
                    Contact Email
                  </label>
                  <input
                    id="pf-email"
                    type="email"
                    value={data.email}
                    onChange={(e) => update({ email: e.target.value })}
                    placeholder="you@example.com"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="pf-location" className={LABEL_CLASS}>
                    Location
                  </label>
                  <input
                    id="pf-location"
                    type="text"
                    value={data.location}
                    onChange={(e) => update({ location: e.target.value })}
                    placeholder="City, Country"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pf-website" className={LABEL_CLASS}>
                    Website
                  </label>
                  <input
                    id="pf-website"
                    type="text"
                    value={data.website}
                    onChange={(e) => update({ website: e.target.value })}
                    placeholder="https://yourwebsite.com"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="pf-linkedin" className={LABEL_CLASS}>
                    LinkedIn URL
                  </label>
                  <input
                    id="pf-linkedin"
                    type="text"
                    value={data.linkedinUrl}
                    onChange={(e) => update({ linkedinUrl: e.target.value })}
                    placeholder="https://linkedin.com/in/..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="pf-x" className={LABEL_CLASS}>
                    X / Twitter URL (optional)
                  </label>
                  <input
                    id="pf-x"
                    type="text"
                    value={data.xUrl}
                    onChange={(e) => update({ xUrl: e.target.value })}
                    placeholder="https://x.com/..."
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="pf-avail" className={LABEL_CLASS}>
                    Availability Note
                  </label>
                  <input
                    id="pf-avail"
                    type="text"
                    value={data.availability}
                    onChange={(e) => update({ availability: e.target.value })}
                    placeholder="Open to full-time roles"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="border-t border-neutral-200 pt-5 dark:border-neutral-800">
                <p className={LABEL_CLASS}>Portrait Photo (optional)</p>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  If left empty, your synced GitHub avatar or the minimal workspace photograph is displayed.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 hover:border-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:border-white">
                    {uploadingPhoto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{photoFile ? 'Replace Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        void handlePhotoInput(e.target.files);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                  {photoFile && (
                    <>
                      <span className="text-xs text-neutral-600 tabular-nums dark:text-neutral-400">
                        {photoFile.name} · {formatFileSize(photoFile.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onRemovePhoto()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'github' && (
            <div className="space-y-5">
              <div>
                <label htmlFor="pf-gh" className={LABEL_CLASS}>
                  GitHub Username or Profile URL
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="pf-gh"
                    type="text"
                    value={ghInput}
                    onChange={(e) => setGhInput(e.target.value)}
                    placeholder="e.g. torvalds or https://github.com/yourhandle"
                    className="flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-[#2563EB] focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA]"
                  />
                  <button
                    type="button"
                    disabled={githubLoading || !ghInput.trim()}
                    onClick={() => void onSyncGitHub(ghInput)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-neutral-950 px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                  >
                    {githubLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Sync GitHub</span>
                  </button>
                </div>
                <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                  Pulls your real public profile, followers, and up to 24 recently updated repositories directly from GitHub.
                </p>
              </div>

              {githubError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
                >
                  {githubError}
                </p>
              )}

              {githubCache && (
                <div className="space-y-3 border-t border-neutral-200 pt-5 dark:border-neutral-800">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                        @{githubCache.username}
                      </p>
                      <p className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                        {githubCache.repos.length} repositories loaded · Synced{' '}
                        {formatShortDate(githubCache.syncedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onDisconnectGitHub}
                      className="text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
                    >
                      Disconnect
                    </button>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    <input
                      type="checkbox"
                      checked={data.hideForks}
                      onChange={(e) => update({ hideForks: e.target.checked })}
                      className="h-4 w-4 rounded border-neutral-300 accent-neutral-950 dark:accent-white"
                    />
                    <span>Hide forked repositories by default</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {tab === 'resume' && (
            <div className="space-y-6">
              <div>
                <p className={LABEL_CLASS}>Upload Resume File</p>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Accepts PDF, DOC, DOCX, or TXT up to 10 MB. Stored locally in your browser so visitors can preview and download it directly.
                </p>

                <label className="mt-3 flex min-h-[120px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-6 text-center transition-colors hover:border-neutral-950 dark:border-neutral-700 dark:bg-neutral-900/50 dark:hover:border-white">
                  {uploadingResume ? (
                    <Loader2 className="h-5 w-5 animate-spin text-neutral-600 dark:text-neutral-300" />
                  ) : (
                    <Upload className="h-5 w-5 text-neutral-600 dark:text-neutral-300" />
                  )}
                  <span className="mt-2 text-sm font-semibold text-neutral-950 dark:text-white">
                    {resumeFile ? 'Click to replace your resume file' : 'Choose resume file (PDF recommended)'}
                  </span>
                  <span className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    PDF, DOCX, DOC, or TXT
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,application/pdf,text/plain"
                    className="sr-only"
                    onChange={(e) => {
                      void handleResumeInput(e.target.files);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>

                {resumeFile && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText
                        className="h-4 w-4 shrink-0 text-neutral-500"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-neutral-950 dark:text-white">
                          {resumeFile.name}
                        </p>
                        <p className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                          {formatFileSize(resumeFile.size)} · Uploaded{' '}
                          {formatShortDate(resumeFile.uploadedAt)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onRemoveResume()}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="border-t border-neutral-200 pt-5 dark:border-neutral-800">
                <label htmlFor="pf-resume-url" className={LABEL_CLASS}>
                  Or Link an External Resume URL
                </label>
                <input
                  id="pf-resume-url"
                  type="text"
                  value={data.externalResumeUrl}
                  onChange={(e) => update({ externalResumeUrl: e.target.value })}
                  placeholder="https://drive.google.com/... or https://.../resume.pdf"
                  className={INPUT_CLASS}
                />
                <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                  Useful if you host your latest resume on Google Drive, Notion, or your personal domain.
                </p>
              </div>
            </div>
          )}

          {tab === 'cv' && (
            <div className="space-y-8">
              {/* Projects */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    Featured Projects
                  </h3>
                  <button
                    type="button"
                    onClick={addProject}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Project</span>
                  </button>
                </div>
                {data.customProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800"
                  >
                    <div className="grid gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        placeholder="Project title"
                        value={proj.title}
                        onChange={(e) => updateProject(proj.id, { title: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 sm:col-span-2 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Year"
                        value={proj.year}
                        onChange={(e) => updateProject(proj.id, { year: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                    </div>
                    <textarea
                      rows={2}
                      placeholder="What you built and why it mattered"
                      value={proj.description}
                      onChange={(e) => updateProject(proj.id, { description: e.target.value })}
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Stack (e.g. TypeScript · React)"
                        value={proj.stack}
                        onChange={(e) => updateProject(proj.id, { stack: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Live URL"
                        value={proj.url}
                        onChange={(e) => updateProject(proj.id, { url: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        placeholder="GitHub Repo URL (optional)"
                        value={proj.repoUrl}
                        onChange={(e) => updateProject(proj.id, { repoUrl: e.target.value })}
                        className="flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          update({
                            customProjects: data.customProjects.filter((p) => p.id !== proj.id),
                          })
                        }
                        aria-label={`Remove ${proj.title || 'project'}`}
                        className="text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </section>

              {/* Experience */}
              <section className="space-y-3 border-t border-neutral-200 pt-5 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    Experience
                  </h3>
                  <button
                    type="button"
                    onClick={addExperience}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Role</span>
                  </button>
                </div>
                {data.experience.map((exp) => (
                  <div
                    key={exp.id}
                    className="space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Role title"
                        value={exp.role}
                        onChange={(e) => updateExperience(exp.id, { role: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Company"
                        value={exp.company}
                        onChange={(e) => updateExperience(exp.id, { company: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Period (e.g. 2024 – Present)"
                        value={exp.period}
                        onChange={(e) => updateExperience(exp.id, { period: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Location"
                        value={exp.location}
                        onChange={(e) => updateExperience(exp.id, { location: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Role summary"
                      value={exp.summary}
                      onChange={(e) => updateExperience(exp.id, { summary: e.target.value })}
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                    />
                    <textarea
                      rows={3}
                      placeholder="Key highlights (one bullet per line)"
                      value={exp.highlights.join('\n')}
                      onChange={(e) =>
                        updateExperience(exp.id, {
                          highlights: e.target.value
                            .split('\n')
                            .map((line) => line.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        update({ experience: data.experience.filter((item) => item.id !== exp.id) })
                      }
                      className="text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
                    >
                      Remove role
                    </button>
                  </div>
                ))}
              </section>

              {/* Education */}
              <section className="space-y-3 border-t border-neutral-200 pt-5 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    Education
                  </h3>
                  <button
                    type="button"
                    onClick={addEducation}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Education</span>
                  </button>
                </div>
                {data.education.map((edu) => (
                  <div
                    key={edu.id}
                    className="space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Degree / Program"
                        value={edu.degree}
                        onChange={(e) => updateEducation(edu.id, { degree: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="School / University"
                        value={edu.school}
                        onChange={(e) => updateEducation(edu.id, { school: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Period (e.g. 2022 – 2026)"
                        value={edu.period}
                        onChange={(e) => updateEducation(edu.id, { period: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Details / CGPA (optional)"
                        value={edu.details}
                        onChange={(e) => updateEducation(edu.id, { details: e.target.value })}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        update({ education: data.education.filter((item) => item.id !== edu.id) })
                      }
                      className="text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
                    >
                      Remove education
                    </button>
                  </div>
                ))}
              </section>

              {/* Skills */}
              <section className="space-y-3 border-t border-neutral-200 pt-5 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    Technical Stack
                  </h3>
                  <button
                    type="button"
                    onClick={addSkillGroup}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Group</span>
                  </button>
                </div>
                {data.skillGroups.map((group) => (
                  <div
                    key={group.id}
                    className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Group label (e.g. Frontend)"
                        value={group.label}
                        onChange={(e) => updateSkillGroup(group.id, { label: e.target.value })}
                        className="flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          update({
                            skillGroups: data.skillGroups.filter((item) => item.id !== group.id),
                          })
                        }
                        className="text-xs font-semibold text-red-600 hover:underline dark:text-red-400"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="Comma-separated skills (e.g. TypeScript, React, Node.js)"
                      value={group.items.join(', ')}
                      onChange={(e) =>
                        updateSkillGroup(group.id, {
                          items: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                    />
                  </div>
                ))}
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-neutral-200 px-6 py-4 dark:border-neutral-800">
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset defaults</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-neutral-950 px-5 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
}
