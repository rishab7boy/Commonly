import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Github,
  Loader2,
  Mail,
  Moon,
  Pencil,
  Printer,
  RefreshCw,
  Sun,
  Upload,
} from 'lucide-react';
import studioEditorialImg from '../assets/images/portfolio_studio_editorial_1798141944083.jpg';
import { PortfolioEditorDrawer } from '../components/portfolio/PortfolioEditorDrawer';
import { ResumePreviewModal } from '../components/portfolio/ResumePreviewModal';
import {
  DEFAULT_PORTFOLIO,
  deletePhotoFile,
  deleteResumeFile,
  fetchGitHubProfileAndRepos,
  formatFileSize,
  formatShortDate,
  loadGitHubCache,
  loadPhotoFile,
  loadPortfolioData,
  loadResumeFile,
  normalizeExternalUrl,
  parseGitHubUsername,
  saveGitHubCache,
  savePhotoFile,
  savePortfolioData,
  saveResumeFile,
  type GitHubCache,
  type PortfolioData,
  type StoredPhotoFile,
  type StoredResumeFile,
} from '../lib/portfolioStore';

interface PortfolioPageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type RepoFilter = 'all' | 'original' | 'pinned';
type EditorTab = 'profile' | 'github' | 'resume' | 'cv';

export function PortfolioPage({ theme, onToggleTheme, onToast }: PortfolioPageProps) {
  const [data, setData] = useState<PortfolioData>(() => loadPortfolioData());
  const [githubCache, setGithubCache] = useState<GitHubCache | null>(() => loadGitHubCache());
  const [quickGhInput, setQuickGhInput] = useState(() => loadPortfolioData().githubUsername || '');
  const [githubLoading, setGithubLoading] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);

  const [resumeFile, setResumeFile] = useState<StoredResumeFile | null>(null);
  const [resumeBlobUrl, setResumeBlobUrl] = useState<string | null>(null);
  const [resumeTextContent, setResumeTextContent] = useState<string | null>(null);

  const [photoFile, setPhotoFile] = useState<StoredPhotoFile | null>(null);
  const [photoBlobUrl, setPhotoBlobUrl] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [repoFilter, setRepoFilter] = useState<RepoFilter>(() =>
    loadPortfolioData().hideForks ? 'original' : 'all'
  );
  const [selectedLang, setSelectedLang] = useState<string>('All');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<EditorTab>('profile');
  const [previewOpen, setPreviewOpen] = useState(false);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const quickResumeInputRef = useRef<HTMLInputElement | null>(null);

  // Persist portfolio text/settings changes
  useEffect(() => {
    savePortfolioData(data);
  }, [data]);

  // Keep browser tab title personal while viewing this standalone portfolio
  useEffect(() => {
    const prevTitle = document.title;
    document.title = data.name.trim() ? `${data.name.trim()} — Portfolio` : 'Personal Portfolio';
    return () => {
      document.title = prevTitle;
    };
  }, [data.name]);

  // Load persisted resume & portrait files from IndexedDB on mount
  useEffect(() => {
    let mounted = true;
    void loadResumeFile().then((record) => {
      if (!mounted || !record) return;
      setResumeFile(record);
    });
    void loadPhotoFile().then((record) => {
      if (!mounted || !record) return;
      setPhotoFile(record);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Build revokable Blob URL for resume file
  useEffect(() => {
    if (!resumeFile) {
      setResumeBlobUrl(null);
      setResumeTextContent(null);
      return;
    }
    const blob = new Blob([resumeFile.data], {
      type: resumeFile.type || 'application/octet-stream',
    });
    const url = URL.createObjectURL(blob);
    setResumeBlobUrl(url);

    if (
      resumeFile.type?.startsWith('text/') ||
      resumeFile.name.toLowerCase().endsWith('.txt')
    ) {
      try {
        const decoded = new TextDecoder('utf-8').decode(resumeFile.data);
        setResumeTextContent(decoded);
      } catch {
        setResumeTextContent(null);
      }
    } else {
      setResumeTextContent(null);
    }

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [resumeFile]);

  // Build revokable Blob URL for portrait photo
  useEffect(() => {
    if (!photoFile) {
      setPhotoBlobUrl(null);
      return;
    }
    const blob = new Blob([photoFile.data], { type: photoFile.type || 'image/jpeg' });
    const url = URL.createObjectURL(blob);
    setPhotoBlobUrl(url);
    setHeroImgFailed(false);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [photoFile]);

  const openEditor = (tab: EditorTab) => {
    setEditorTab(tab);
    setEditorOpen(true);
  };

  const handleSyncGitHub = async (rawInput: string) => {
    setGithubError(null);
    const parsed = parseGitHubUsername(rawInput);
    if (!parsed) {
      setGithubError('Enter a valid GitHub username or profile URL.');
      return;
    }
    setGithubLoading(true);
    try {
      const cache = await fetchGitHubProfileAndRepos(parsed);
      setGithubCache(cache);
      setQuickGhInput(cache.username);
      setData((prev) => ({
        ...prev,
        githubUsername: cache.username,
      }));
      setSelectedLang('All');
      setHeroImgFailed(false);
      onToast(`Synced GitHub profile @${cache.username}.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not sync GitHub right now.';
      setGithubError(msg);
      onToast(msg, 'error');
    } finally {
      setGithubLoading(false);
    }
  };

  const handleDisconnectGitHub = () => {
    saveGitHubCache(null);
    setGithubCache(null);
    setQuickGhInput('');
    setGithubError(null);
    setSelectedLang('All');
    setData((prev) => ({ ...prev, githubUsername: '', pinnedRepoNames: [] }));
    onToast('GitHub profile disconnected.', 'info');
  };

  const handleUploadResume = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      onToast('Resume file must be 10 MB or smaller.', 'error');
      return;
    }
    try {
      const record = await saveResumeFile(file);
      setResumeFile(record);
      onToast(`Saved resume: ${record.name}`, 'success');
    } catch {
      onToast('Could not save resume file in browser storage.', 'error');
    }
  };

  const handleRemoveResume = async () => {
    try {
      await deleteResumeFile();
      setResumeFile(null);
      onToast('Uploaded resume removed.', 'info');
    } catch {
      onToast('Could not remove resume file.', 'error');
    }
  };

  const handleUploadPhoto = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      onToast('Photo must be 5 MB or smaller.', 'error');
      return;
    }
    try {
      const record = await savePhotoFile(file);
      setPhotoFile(record);
      onToast('Portrait photo updated.', 'success');
    } catch {
      onToast('Could not save photo in browser storage.', 'error');
    }
  };

  const handleRemovePhoto = async () => {
    try {
      await deletePhotoFile();
      setPhotoFile(null);
      onToast('Portrait photo removed.', 'info');
    } catch {
      onToast('Could not remove portrait photo.', 'error');
    }
  };

  const togglePinRepo = (repoName: string) => {
    setData((prev) => {
      const exists = prev.pinnedRepoNames.includes(repoName);
      return {
        ...prev,
        pinnedRepoNames: exists
          ? prev.pinnedRepoNames.filter((name) => name !== repoName)
          : [...prev.pinnedRepoNames, repoName],
      };
    });
  };

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}/#/portfolio`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      onToast('Portfolio link copied.', 'success');
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      onToast('Copy the URL from your browser address bar.', 'info');
    }
  };

  const handleCopyEmail = async () => {
    if (!data.email.trim()) return;
    try {
      await navigator.clipboard.writeText(data.email.trim());
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      onToast('Could not copy email automatically.', 'error');
    }
  };

  const handleResetDefaults = () => {
    setData(DEFAULT_PORTFOLIO);
    onToast('Portfolio text reset to defaults.', 'info');
  };

  const availableLanguages = useMemo(() => {
    if (!githubCache) return [];
    const counts = new Map<string, number>();
    for (const repo of githubCache.repos) {
      if (repo.language) {
        counts.set(repo.language, (counts.get(repo.language) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([lang]) => lang);
  }, [githubCache]);

  const visibleRepos = useMemo(() => {
    if (!githubCache) return [];
    const pinnedSet = new Set(data.pinnedRepoNames);
    const filtered = githubCache.repos.filter((repo) => {
      if (repoFilter === 'original' && repo.fork) return false;
      if (repoFilter === 'pinned' && !pinnedSet.has(repo.name)) return false;
      if (selectedLang !== 'All' && repo.language !== selectedLang) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      const aPin = pinnedSet.has(a.name) ? 1 : 0;
      const bPin = pinnedSet.has(b.name) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      if (b.stargazers_count !== a.stargazers_count) {
        return b.stargazers_count - a.stargazers_count;
      }
      return new Date(b.pushed_at).getTime() - new Date(a.pushed_at).getTime();
    });
  }, [githubCache, data.pinnedRepoNames, repoFilter, selectedLang]);

  const hasResume = Boolean(resumeFile || data.externalResumeUrl.trim());
  const normalizedWebsite = normalizeExternalUrl(data.website);
  const normalizedLinkedIn = normalizeExternalUrl(data.linkedinUrl);
  const normalizedX = normalizeExternalUrl(data.xUrl);
  const normalizedExternalResume = normalizeExternalUrl(data.externalResumeUrl);
  const githubProfileUrl =
    githubCache?.profile.html_url ||
    (parseGitHubUsername(data.githubUsername)
      ? `https://github.com/${parseGitHubUsername(data.githubUsername)}`
      : '');

  const heroImageSrc = photoBlobUrl || githubCache?.profile.avatar_url || studioEditorialImg;
  const heroImageAlt = photoBlobUrl
    ? `Portrait of ${data.name}`
    : githubCache?.profile.avatar_url
      ? `GitHub profile avatar for ${githubCache.username}`
      : 'Minimal monochrome software engineering desk workspace';
  const isAvatarHero = Boolean(!photoBlobUrl && githubCache?.profile.avatar_url);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-white text-neutral-950 dark:bg-[#090D16] dark:text-neutral-50">
      {/* Hidden quick resume file picker */}
      <input
        ref={quickResumeInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt,application/pdf,text/plain"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleUploadResume(file);
          e.currentTarget.value = '';
        }}
      />

      {/* Standalone 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur-sm print:hidden dark:border-neutral-800 dark:bg-[#090D16]/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="portfolio-display max-w-[200px] truncate text-lg font-semibold tracking-tight text-neutral-950 whitespace-nowrap shrink-0 dark:text-white"
          >
            {data.name || 'Portfolio'}
          </button>

          <nav
            aria-label="Portfolio sections"
            className="hidden items-center gap-6 text-sm font-medium text-neutral-600 md:flex dark:text-neutral-400"
          >
            <button
              type="button"
              onClick={() => scrollToSection('github-section')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-neutral-950 dark:hover:text-white"
            >
              GitHub
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('work-section')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-neutral-950 dark:hover:text-white"
            >
              Projects
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('resume-section')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-neutral-950 dark:hover:text-white"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('contact-section')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-neutral-950 dark:hover:text-white"
            >
              Contact
            </button>
          </nav>

          <button
            type="button"
            onClick={() => openEditor('profile')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit Portfolio</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14 print:max-w-none print:px-6 print:py-4">
        {/* Quiet Personal Utility Row */}
        <div className="mb-10 flex flex-wrap items-center justify-end gap-4 text-xs font-medium text-neutral-600 print:hidden dark:text-neutral-400">
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-neutral-950 dark:hover:text-white"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copiedLink ? 'Link copied' : 'Copy link'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-neutral-950 dark:hover:text-white"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print CV</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-neutral-950 dark:hover:text-white"
          >
            {theme === 'light' ? (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
          </button>
        </div>

      {/* Split-Screen Editorial Hero */}
      <section className="grid items-stretch gap-8 lg:grid-cols-12 lg:gap-12 print:block">
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              <span>{data.role || 'Software Builder'}</span>
              {data.location && (
                <>
                  <span aria-hidden="true"> &middot; </span>
                  <span>{data.location}</span>
                </>
              )}
              {githubCache && (
                <>
                  <span aria-hidden="true"> &middot; </span>
                  <span>@{githubCache.username}</span>
                </>
              )}
            </p>

            <h1 className="portfolio-display mt-4 text-balance text-4xl font-semibold tracking-tight text-neutral-950 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08] dark:text-white">
              {data.name || 'Your Name'}
            </h1>

            <p className="mt-4 max-w-xl text-balance text-lg font-medium leading-snug text-neutral-800 sm:text-xl dark:text-neutral-200">
              {data.headline}
            </p>

            <p className="mt-4 max-w-[62ch] text-[15px] leading-relaxed text-neutral-600 dark:text-neutral-400">
              {data.bio}
            </p>
          </div>

          <div className="mt-8 space-y-4 print:hidden">
            <div className="flex flex-wrap items-center gap-3">
              {hasResume ? (
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>View Resume</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => quickResumeInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Upload Resume</span>
                </button>
              )}

              {githubProfileUrl ? (
                <a
                  href={githubProfileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-950 whitespace-nowrap shrink-0 transition-colors hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0F172A] dark:text-white dark:hover:border-white"
                >
                  <Github className="h-4 w-4" aria-hidden="true" />
                  <span>GitHub Profile</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => openEditor('github')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-950 whitespace-nowrap shrink-0 transition-colors hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0F172A] dark:text-white dark:hover:border-white"
                >
                  <Github className="h-4 w-4" aria-hidden="true" />
                  <span>Connect GitHub</span>
                </button>
              )}
            </div>

            {data.availability && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">{data.availability}</p>
            )}
          </div>
        </div>

        {/* Right Hero Frame */}
        <div className="lg:col-span-5 print:hidden">
          <div className="relative flex h-full min-h-[260px] items-center justify-center overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100 dark:border-neutral-800 dark:bg-[#0F172A]">
            {!heroImgFailed ? (
              <img
                src={heroImageSrc}
                alt={heroImageAlt}
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className={
                  isAvatarHero
                    ? 'h-56 w-56 rounded-full object-cover ring-1 ring-neutral-200 dark:ring-neutral-700 lg:h-64 lg:w-64'
                    : 'h-full w-full object-cover'
                }
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-neutral-100 p-8 text-center dark:bg-neutral-900">
                <p className="portfolio-display text-4xl font-semibold text-neutral-900 dark:text-white">
                  {data.name
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase())
                    .join('') || 'PF'}
                </p>
                <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">{data.role}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Full-Width Key Strip below Hero */}
      <section className="mt-10 grid grid-cols-2 divide-neutral-200 border-y border-neutral-200 sm:grid-cols-4 sm:divide-x print:mt-6 dark:divide-neutral-800 dark:border-neutral-800">
        {githubCache ? (
          <>
            <div className="py-5 pr-4 sm:px-5 sm:first:pl-0">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Public Repositories</p>
              <p className="mt-1 text-2xl font-semibold text-neutral-950 tabular-nums dark:text-white">
                {githubCache.profile.public_repos}
              </p>
            </div>
            <div className="py-5 pl-4 sm:px-5">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">GitHub Followers</p>
              <p className="mt-1 text-2xl font-semibold text-neutral-950 tabular-nums dark:text-white">
                {githubCache.profile.followers}
              </p>
            </div>
            <div className="py-5 pr-4 sm:px-5">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Following</p>
              <p className="mt-1 text-2xl font-semibold text-neutral-950 tabular-nums dark:text-white">
                {githubCache.profile.following}
              </p>
            </div>
            <div className="py-5 pl-4 sm:px-5 sm:last:pr-0">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Resume</p>
              <p className="mt-1 truncate text-base font-semibold text-neutral-950 dark:text-white">
                {resumeFile ? 'PDF Ready' : data.externalResumeUrl ? 'Linked' : 'Not uploaded'}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="py-5 pr-4 sm:px-5 sm:first:pl-0">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Location</p>
              <p className="mt-1 truncate text-sm font-semibold text-neutral-950 dark:text-white">
                {data.location || 'Not set'}
              </p>
            </div>
            <div className="py-5 pl-4 sm:px-5">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Website</p>
              {normalizedWebsite ? (
                <a
                  href={normalizedWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 block truncate text-sm font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                >
                  {data.website.replace(/^https?:\/\//i, '')}
                </a>
              ) : (
                <p className="mt-1 text-sm font-semibold text-neutral-500">Not set</p>
              )}
            </div>
            <div className="py-5 pr-4 sm:px-5">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Email</p>
              <a
                href={`mailto:${data.email}`}
                className="mt-1 block truncate text-sm font-semibold text-neutral-950 hover:underline dark:text-white"
              >
                {data.email || 'Not set'}
              </a>
            </div>
            <div className="py-5 pl-4 sm:px-5 sm:last:pr-0">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Resume</p>
              <p className="mt-1 truncate text-sm font-semibold text-neutral-950 dark:text-white">
                {resumeFile ? 'Uploaded' : data.externalResumeUrl ? 'External link' : 'CV ready'}
              </p>
            </div>
          </>
        )}
      </section>

      {/* GitHub Repositories Section */}
      <section className="mt-16 print:hidden" id="github-section">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-950 pb-4 dark:border-neutral-700">
          <div>
            <h2 className="portfolio-display text-2xl font-semibold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
              GitHub Repositories
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {githubCache
                ? `Synced from github.com/${githubCache.username} · Updated ${formatShortDate(githubCache.syncedAt)}`
                : 'Connect your real GitHub username or profile URL to pull live public repositories.'}
            </p>
          </div>

          {githubCache && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={githubLoading}
                onClick={() => void handleSyncGitHub(githubCache.username)}
                className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-neutral-700 hover:text-neutral-950 disabled:opacity-50 dark:text-neutral-300 dark:hover:text-white"
              >
                {githubLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => openEditor('github')}
                className="text-xs font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                Change account
              </button>
            </div>
          )}
        </div>

        {!githubCache ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSyncGitHub(quickGhInput);
            }}
            className="mt-6 flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-6 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#0F172A]"
          >
            <div className="flex-1">
              <label
                htmlFor="quick-github-input"
                className="block text-sm font-semibold text-neutral-950 dark:text-white"
              >
                Add your GitHub profile
              </label>
              <input
                id="quick-github-input"
                type="text"
                value={quickGhInput}
                onChange={(e) => setQuickGhInput(e.target.value)}
                placeholder="Paste username or https://github.com/yourusername"
                className="mt-2 w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-[#2563EB] focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-[#60A5FA]"
              />
              {githubError && (
                <p
                  role="alert"
                  className="mt-2 text-xs font-medium text-red-600 dark:text-red-400"
                >
                  {githubError}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={githubLoading || !quickGhInput.trim()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white whitespace-nowrap shrink-0 hover:bg-neutral-800 disabled:opacity-50 sm:mt-6 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {githubLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Github className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Sync GitHub</span>
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Interactive Filter Controls */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex items-center gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900">
                {(
                  [
                    { id: 'original', label: 'Original' },
                    { id: 'all', label: 'All Repos' },
                    { id: 'pinned', label: `Pinned (${data.pinnedRepoNames.length})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRepoFilter(item.id)}
                    className={`min-h-[34px] rounded-md px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      repoFilter === item.id
                        ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-white'
                        : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {availableLanguages.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                  {['All', ...availableLanguages].map((lang) => {
                    const active = selectedLang === lang;
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setSelectedLang(lang)}
                        className={`border-b pb-0.5 whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'border-neutral-950 font-semibold text-neutral-950 dark:border-white dark:text-white'
                            : 'border-transparent text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {githubError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
              >
                {githubError} Showing last saved snapshot.
              </p>
            )}

            {visibleRepos.length === 0 ? (
              <div className="border-y border-neutral-200 py-10 text-center dark:border-neutral-800">
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {repoFilter === 'pinned'
                    ? 'No repositories pinned yet. Click the bookmark button on any repository below to feature it here.'
                    : 'No repositories match the current filter.'}
                </p>
              </div>
            ) : (
              <div className="grid gap-x-8 gap-y-0 border-b border-neutral-200 md:grid-cols-2 dark:border-neutral-800">
                {visibleRepos.map((repo) => {
                  const isPinned = data.pinnedRepoNames.includes(repo.name);
                  return (
                    <article
                      key={repo.id}
                      className="flex flex-col justify-between border-t border-neutral-200 py-6 dark:border-neutral-800"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <a
                            href={repo.html_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group inline-flex items-center gap-1.5 text-base font-semibold text-neutral-950 hover:text-[#2563EB] dark:text-white dark:hover:text-[#60A5FA]"
                          >
                            <span className="truncate">{repo.name}</span>
                            <ArrowUpRight
                              className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA]"
                              aria-hidden="true"
                            />
                          </a>

                          <button
                            type="button"
                            onClick={() => togglePinRepo(repo.name)}
                            aria-label={isPinned ? `Unpin ${repo.name}` : `Pin ${repo.name}`}
                            title={isPinned ? 'Pinned to top' : 'Pin to top'}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                              isPinned
                                ? 'text-[#2563EB] dark:text-[#60A5FA]'
                                : 'text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950 dark:hover:bg-neutral-900 dark:hover:text-white'
                            }`}
                          >
                            <Bookmark
                              className={`h-4 w-4 ${isPinned ? 'fill-current' : ''}`}
                              aria-hidden="true"
                            />
                          </button>
                        </div>

                        {repo.description && (
                          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                            {repo.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                        <p>
                          <span>{repo.language || 'Code'}</span>
                          <span aria-hidden="true"> &middot; </span>
                          <span>{repo.stargazers_count} stars</span>
                          <span aria-hidden="true"> &middot; </span>
                          <span>{repo.forks_count} forks</span>
                          <span aria-hidden="true"> &middot; </span>
                          <span>Updated {formatShortDate(repo.pushed_at)}</span>
                        </p>

                        {repo.homepage && (
                          <a
                            href={normalizeExternalUrl(repo.homepage)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                          >
                            <span>Live</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Featured Projects */}
      <section className="mt-16 print:mt-8" id="work-section">
        <div className="flex items-end justify-between gap-4 border-b border-neutral-950 pb-4 dark:border-neutral-700">
          <h2 className="portfolio-display text-2xl font-semibold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
            Selected Projects
          </h2>
          <button
            type="button"
            onClick={() => openEditor('cv')}
            className="text-xs font-semibold text-[#2563EB] hover:underline print:hidden dark:text-[#60A5FA]"
          >
            {data.customProjects.length > 0 ? 'Edit projects' : 'Add project'}
          </button>
        </div>

        {data.customProjects.length === 0 ? (
          <div className="border-b border-neutral-200 py-8 print:hidden dark:border-neutral-800">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              No custom projects added yet. Sync your GitHub above or{' '}
              <button
                type="button"
                onClick={() => openEditor('cv')}
                className="font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                add a highlighted project
              </button>
              .
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-neutral-200 border-b border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {data.customProjects.map((proj, index) => (
              <li
                key={proj.id}
                className="grid gap-4 py-7 md:grid-cols-12 md:items-start md:gap-8"
              >
                <div className="md:col-span-4">
                  <p className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                    {String(index + 1).padStart(2, '0')}. {proj.year}
                    {proj.role ? ` · ${proj.role}` : ''}
                  </p>
                  <h3 className="mt-1.5 text-xl font-semibold text-neutral-950 dark:text-white">
                    {proj.title || 'Untitled Project'}
                  </h3>
                </div>

                <div className="md:col-span-5">
                  <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                    {proj.description}
                  </p>
                  {proj.stack && (
                    <p className="mt-2.5 text-xs text-neutral-500 dark:text-neutral-400">
                      {proj.stack}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-4 md:col-span-3 md:justify-end print:hidden">
                  {proj.url && (
                    <a
                      href={normalizeExternalUrl(proj.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-950 underline underline-offset-4 hover:text-[#2563EB] dark:text-white dark:hover:text-[#60A5FA]"
                    >
                      <span>Visit</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {proj.repoUrl && (
                    <a
                      href={normalizeExternalUrl(proj.repoUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 underline underline-offset-4 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
                    >
                      <span>Source</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Resume & Curriculum Vitae Section */}
      <section className="mt-16 print:mt-8" id="resume-section">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-950 pb-4 dark:border-neutral-700">
          <div>
            <h2 className="portfolio-display text-2xl font-semibold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
              Resume &amp; Experience
            </h2>
            <p className="mt-1 text-sm text-neutral-600 print:hidden dark:text-neutral-400">
              Upload a PDF resume, link an external copy, or print this clean structured CV directly.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openEditor('resume')}
            className="text-xs font-semibold text-[#2563EB] hover:underline print:hidden dark:text-[#60A5FA]"
          >
            Manage resume
          </button>
        </div>

        {/* Resume File Action Bar (hidden when printing) */}
        <div className="mt-6 flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-neutral-50 p-6 sm:flex-row sm:items-center print:hidden dark:border-neutral-800 dark:bg-[#0F172A]">
          <div className="flex min-w-0 items-center gap-3.5">
            <FileText
              className="h-6 w-6 shrink-0 text-neutral-700 dark:text-neutral-300"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-neutral-950 dark:text-white">
                {resumeFile
                  ? resumeFile.name
                  : data.externalResumeUrl
                    ? 'External Resume Linked'
                    : 'No resume file uploaded yet'}
              </p>
              <p className="mt-0.5 text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                {resumeFile
                  ? `${formatFileSize(resumeFile.size)} · Uploaded ${formatShortDate(resumeFile.uploadedAt)}`
                  : data.externalResumeUrl
                    ? data.externalResumeUrl
                    : 'Upload a PDF/DOCX file (up to 10 MB) or add a Google Drive / hosted resume link.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasResume && (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 whitespace-nowrap shrink-0 hover:border-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:border-white"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Preview</span>
              </button>
            )}

            {resumeBlobUrl && resumeFile && (
              <a
                href={resumeBlobUrl}
                download={resumeFile.name}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download</span>
              </a>
            )}

            {!resumeBlobUrl && normalizedExternalResume && (
              <a
                href={normalizedExternalResume}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <span>Open Resume</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}

            <button
              type="button"
              onClick={() => quickResumeInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 whitespace-nowrap shrink-0 hover:border-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:border-white"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{resumeFile ? 'Replace File' : 'Upload PDF'}</span>
            </button>
          </div>
        </div>

        {/* Structured CV Columns */}
        <div className="mt-10 grid gap-12 lg:grid-cols-12 print:mt-6 print:grid-cols-12 print:gap-8">
          <div className="space-y-8 lg:col-span-7 print:col-span-7">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-500 dark:text-neutral-400">
              Experience
            </h3>
            {data.experience.length === 0 ? (
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                Add your work experience using Edit Portfolio.
              </p>
            ) : (
              <div className="space-y-8">
                {data.experience.map((exp) => (
                  <article
                    key={exp.id}
                    className="border-t border-neutral-200 pt-5 first:border-t-0 first:pt-0 dark:border-neutral-800"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-base font-semibold text-neutral-950 dark:text-white">
                        {exp.role || 'Role'}
                        {exp.company ? ` — ${exp.company}` : ''}
                      </h4>
                      <span className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                        {exp.period}
                        {exp.location ? ` · ${exp.location}` : ''}
                      </span>
                    </div>
                    {exp.summary && (
                      <p className="mt-2 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                        {exp.summary}
                      </p>
                    )}
                    {exp.highlights.length > 0 && (
                      <ul className="mt-3 list-disc space-y-1.5 pl-4 text-sm text-neutral-600 dark:text-neutral-400">
                        {exp.highlights.map((bullet, idx) => (
                          <li key={idx}>{bullet}</li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-10 lg:col-span-5 print:col-span-5">
            {/* Education */}
            <div className="space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-500 dark:text-neutral-400">
                Education
              </h3>
              {data.education.length === 0 ? (
                <p className="text-sm text-neutral-500 print:hidden dark:text-neutral-400">
                  No education listed yet.{' '}
                  <button
                    type="button"
                    onClick={() => openEditor('cv')}
                    className="font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                  >
                    Add education
                  </button>
                </p>
              ) : (
                <div className="space-y-4">
                  {data.education.map((edu) => (
                    <div
                      key={edu.id}
                      className="border-t border-neutral-200 pt-4 first:border-t-0 first:pt-0 dark:border-neutral-800"
                    >
                      <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                        {edu.degree}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-600 tabular-nums dark:text-neutral-400">
                        {edu.school}
                        {edu.period ? ` · ${edu.period}` : ''}
                      </p>
                      {edu.details && (
                        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                          {edu.details}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Technical Stack */}
            <div className="space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-500 dark:text-neutral-400">
                Technical Stack
              </h3>
              <dl className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                {data.skillGroups.map((group) => (
                  <div key={group.id} className="py-3">
                    <dt className="text-xs font-semibold text-neutral-950 dark:text-white">
                      {group.label}
                    </dt>
                    <dd className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                      {group.items.join(' · ')}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* Contact Band */}
      <footer
        id="contact-section"
        className="mt-20 border-t border-neutral-950 pt-10 print:mt-8 print:pt-4 dark:border-neutral-700"
      >
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Get in touch</p>
            <h2 className="portfolio-display mt-1 text-2xl font-semibold text-neutral-950 sm:text-3xl dark:text-white">
              {data.email || 'Let’s connect'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm font-semibold print:hidden">
            {data.email && (
              <>
                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
                >
                  {copiedEmail ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{copiedEmail ? 'Copied' : 'Copy Email'}</span>
                </button>
                <a
                  href={`mailto:${data.email}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Send Email</span>
                </a>
              </>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
          {githubProfileUrl && (
            <a
              href={githubProfileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-neutral-950 hover:underline dark:hover:text-white"
            >
              GitHub
            </a>
          )}
          {normalizedLinkedIn && (
            <a
              href={normalizedLinkedIn}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-neutral-950 hover:underline dark:hover:text-white"
            >
              LinkedIn
            </a>
          )}
          {normalizedX && (
            <a
              href={normalizedX}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-neutral-950 hover:underline dark:hover:text-white"
            >
              X
            </a>
          )}
          {normalizedWebsite && (
            <a
              href={normalizedWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-neutral-950 hover:underline dark:hover:text-white"
            >
              {data.website.replace(/^https?:\/\//i, '')}
            </a>
          )}
        </div>
      </footer>
      </main>

      {/* Editor Drawer */}
      <PortfolioEditorDrawer
        open={editorOpen}
        initialTab={editorTab}
        onClose={() => setEditorOpen(false)}
        data={data}
        onChange={setData}
        onResetDefaults={handleResetDefaults}
        githubCache={githubCache}
        githubLoading={githubLoading}
        githubError={githubError}
        onSyncGitHub={handleSyncGitHub}
        onDisconnectGitHub={handleDisconnectGitHub}
        resumeFile={resumeFile}
        onUploadResume={handleUploadResume}
        onRemoveResume={handleRemoveResume}
        photoFile={photoFile}
        onUploadPhoto={handleUploadPhoto}
        onRemovePhoto={handleRemovePhoto}
      />

      {/* Resume Lightbox Modal */}
      <ResumePreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        fileName={resumeFile?.name}
        fileType={resumeFile?.type}
        fileSize={resumeFile?.size}
        uploadedAt={resumeFile?.uploadedAt}
        blobUrl={resumeBlobUrl}
        textContent={resumeTextContent}
        externalUrl={data.externalResumeUrl}
      />
    </div>
  );
}
