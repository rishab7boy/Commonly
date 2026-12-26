export interface ExperienceItem {
  id: string;
  role: string;
  company: string;
  period: string;
  location: string;
  summary: string;
  highlights: string[];
}

export interface EducationItem {
  id: string;
  degree: string;
  school: string;
  period: string;
  details: string;
}

export interface SkillGroup {
  id: string;
  label: string;
  items: string[];
}

export interface CustomProject {
  id: string;
  title: string;
  year: string;
  role: string;
  description: string;
  stack: string;
  url: string;
  repoUrl: string;
}

export interface GitHubUserProfile {
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
  bio: string | null;
  location: string | null;
  company: string | null;
  blog: string | null;
  public_repos: number;
  followers: number;
  following: number;
  created_at: string;
}

export interface GitHubRepoItem {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  homepage: string | null;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  fork: boolean;
  archived: boolean;
  topics: string[];
  updated_at: string;
  pushed_at: string;
}

export interface GitHubCache {
  username: string;
  profile: GitHubUserProfile;
  repos: GitHubRepoItem[];
  syncedAt: string;
}

export interface StoredResumeFile {
  name: string;
  type: string;
  size: number;
  uploadedAt: string;
  data: ArrayBuffer;
}

export interface StoredPhotoFile {
  name: string;
  type: string;
  size: number;
  uploadedAt: string;
  data: ArrayBuffer;
}

export interface PortfolioData {
  name: string;
  role: string;
  headline: string;
  bio: string;
  location: string;
  email: string;
  website: string;
  linkedinUrl: string;
  xUrl: string;
  githubUsername: string;
  externalResumeUrl: string;
  availability: string;
  experience: ExperienceItem[];
  education: EducationItem[];
  skillGroups: SkillGroup[];
  customProjects: CustomProject[];
  pinnedRepoNames: string[];
  hideForks: boolean;
  updatedAt: string;
}

const PORTFOLIO_STORAGE_KEY = 'personal_portfolio_v2';
const GITHUB_CACHE_KEY = 'personal_portfolio_github_v2';
const IDB_NAME = 'personal_portfolio_files_v2';
const IDB_STORE = 'files';
const IDB_RESUME_KEY = 'resume_file';
const IDB_PHOTO_KEY = 'profile_photo';

export const DEFAULT_PORTFOLIO: PortfolioData = {
  name: 'Rishab Raj Srivastav',
  role: 'Software Developer',
  headline: 'Building reliable web applications and practical software.',
  bio: 'Software developer focused on full-stack TypeScript, clean user interfaces, and dependable backend systems.',
  location: 'India',
  email: 'rishabsrivastav35@gmail.com',
  website: '',
  linkedinUrl: '',
  xUrl: '',
  githubUsername: '',
  externalResumeUrl: '',
  availability: 'Open to software engineering roles & collaborations',
  experience: [],
  education: [],
  skillGroups: [
    {
      id: 'sk-frontend',
      label: 'Frontend',
      items: ['TypeScript', 'React', 'HTML & CSS', 'Tailwind CSS'],
    },
    {
      id: 'sk-backend',
      label: 'Backend & Data',
      items: ['Node.js', 'Express', 'PostgreSQL', 'REST APIs'],
    },
    {
      id: 'sk-tools',
      label: 'Tools & Workflow',
      items: ['Git', 'GitHub', 'Linux', 'Automated Testing'],
    },
  ],
  customProjects: [],
  pinnedRepoNames: [],
  hideForks: true,
  updatedAt: new Date().toISOString(),
};

export function createId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('mailto:')) return trimmed;
  return `https://${trimmed}`;
}

export function parseGitHubUsername(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const cleaned = trimmed.replace(/^@+/, '');
  const urlMatch = cleaned.match(/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)/i);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }
  const simpleMatch = cleaned.match(/^([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)$/);
  return simpleMatch?.[1] ?? '';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatShortDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function loadPortfolioData(): PortfolioData {
  try {
    const raw = localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (!raw) return DEFAULT_PORTFOLIO;
    const parsed = JSON.parse(raw) as Partial<PortfolioData>;
    return {
      ...DEFAULT_PORTFOLIO,
      ...parsed,
      experience: Array.isArray(parsed.experience) ? parsed.experience : DEFAULT_PORTFOLIO.experience,
      education: Array.isArray(parsed.education) ? parsed.education : DEFAULT_PORTFOLIO.education,
      skillGroups: Array.isArray(parsed.skillGroups)
        ? parsed.skillGroups
        : DEFAULT_PORTFOLIO.skillGroups,
      customProjects: Array.isArray(parsed.customProjects)
        ? parsed.customProjects
        : DEFAULT_PORTFOLIO.customProjects,
      pinnedRepoNames: Array.isArray(parsed.pinnedRepoNames) ? parsed.pinnedRepoNames : [],
    };
  } catch {
    return DEFAULT_PORTFOLIO;
  }
}

export function savePortfolioData(data: PortfolioData): void {
  try {
    localStorage.setItem(
      PORTFOLIO_STORAGE_KEY,
      JSON.stringify({ ...data, updatedAt: new Date().toISOString() })
    );
  } catch {
    // ignore storage quota failures
  }
}

export function loadGitHubCache(): GitHubCache | null {
  try {
    const raw = localStorage.getItem(GITHUB_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GitHubCache;
    if (!parsed?.profile?.login || !Array.isArray(parsed.repos)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveGitHubCache(cache: GitHubCache | null): void {
  try {
    if (!cache) {
      localStorage.removeItem(GITHUB_CACHE_KEY);
      return;
    }
    localStorage.setItem(GITHUB_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota issues
  }
}

export async function fetchGitHubProfileAndRepos(rawInput: string): Promise<GitHubCache> {
  const username = parseGitHubUsername(rawInput);
  if (!username) {
    throw new Error('Enter a valid GitHub username or profile URL (for example: octocat).');
  }

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };

  const [profileRes, reposRes] = await Promise.all([
    fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers }),
    fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=24&type=owner`,
      { headers }
    ),
  ]);

  if (profileRes.status === 404) {
    throw new Error(`GitHub user "${username}" was not found.`);
  }
  if (profileRes.status === 403 || reposRes.status === 403) {
    throw new Error('GitHub API rate limit reached right now. Please try again in a few minutes.');
  }
  if (!profileRes.ok) {
    throw new Error(`Could not load GitHub profile (HTTP ${profileRes.status}).`);
  }

  const profile = (await profileRes.json()) as GitHubUserProfile;
  const reposRaw = reposRes.ok ? ((await reposRes.json()) as GitHubRepoItem[]) : [];
  const repos = Array.isArray(reposRaw)
    ? reposRaw.map((repo) => ({
        id: repo.id,
        name: repo.name,
        full_name: repo.full_name,
        html_url: repo.html_url,
        homepage: repo.homepage || null,
        description: repo.description || null,
        language: repo.language || null,
        stargazers_count: Number(repo.stargazers_count) || 0,
        forks_count: Number(repo.forks_count) || 0,
        fork: Boolean(repo.fork),
        archived: Boolean(repo.archived),
        topics: Array.isArray(repo.topics) ? repo.topics : [],
        updated_at: repo.updated_at,
        pushed_at: repo.pushed_at,
      }))
    : [];

  const cache: GitHubCache = {
    username: profile.login,
    profile,
    repos,
    syncedAt: new Date().toISOString(),
  };
  saveGitHubCache(cache);
  return cache;
}

function openFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Browser file storage is unavailable.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open file storage.'));
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Read failed.'));
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Save failed.'));
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Delete failed.'));
  });
}

export async function saveResumeFile(file: File): Promise<StoredResumeFile> {
  const data = await file.arrayBuffer();
  const record: StoredResumeFile = {
    name: file.name,
    type: file.type || 'application/octet-stream',
    size: file.size,
    uploadedAt: new Date().toISOString(),
    data,
  };
  await idbSet(IDB_RESUME_KEY, record);
  return record;
}

export async function loadResumeFile(): Promise<StoredResumeFile | null> {
  try {
    return await idbGet<StoredResumeFile>(IDB_RESUME_KEY);
  } catch {
    return null;
  }
}

export async function deleteResumeFile(): Promise<void> {
  await idbDelete(IDB_RESUME_KEY);
}

export async function savePhotoFile(file: File): Promise<StoredPhotoFile> {
  const data = await file.arrayBuffer();
  const record: StoredPhotoFile = {
    name: file.name,
    type: file.type || 'image/jpeg',
    size: file.size,
    uploadedAt: new Date().toISOString(),
    data,
  };
  await idbSet(IDB_PHOTO_KEY, record);
  return record;
}

export async function loadPhotoFile(): Promise<StoredPhotoFile | null> {
  try {
    return await idbGet<StoredPhotoFile>(IDB_PHOTO_KEY);
  } catch {
    return null;
  }
}

export async function deletePhotoFile(): Promise<void> {
  await idbDelete(IDB_PHOTO_KEY);
}
