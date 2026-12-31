import type { AppRoute } from '../types/commonly';

export interface RecentToolEntry {
  key: string;
  label: string;
  route: AppRoute;
  tab?: string;
  visitedAt: number;
}

const RECENT_KEY = 'commonly_recent_tools_v1';
const PINNED_KEY = 'commonly_pinned_tools_v1';
const MAX_RECENT = 5;

const ROUTE_LABELS: Partial<Record<AppRoute, string>> = {
  '/security': 'Dashboard Overview',
  '/security/repositories': 'Repositories',
  '/security/findings': 'Findings & Triage',
  '/security/assistant': 'AI Assistant',
  '/security/scans': 'Scan History',
  '/security/reports': 'Reports & Export',
  '/security/team': 'Team & Roles',
  '/security/integrations': 'Integrations',
  '/security/settings': 'Workspace Settings',
  '/workspace': 'Business Workspace',
  '/forms': 'Smart Forms',
  '/documents': 'Documents & Letters',
  '/tools': 'File & PDF Tools',
  '/scam-check': 'ScamCheck',
  '/calculators': 'Calculators & Planners',
  '/everyday-help': 'Everyday Help',
  '/profile': 'My Profile',
  '/intro': 'Intro Video (42s)',
};

const TAB_LABELS: Record<string, string> = {
  invoice: 'Invoice Generator',
  prd: 'PRD & API Brief',
  proposal: 'Proposal & SOW',
  postmortem: 'Postmortem Builder',
  assistant: 'Form Auto-Fill',
  upload: 'Fill Blank PDF',
  scholarship: 'Application Letter',
  resume: 'Resume Builder',
  application: 'Formal Letter',
  'img-to-pdf': 'Image to PDF',
  merge: 'Merge PDFs',
  compress: 'Compress PDF',
  target: 'Target CGPA Planner',
  attendance: 'Attendance Planner',
};

export function getFriendlyLabel(route: AppRoute, tab?: string): string {
  if (tab && TAB_LABELS[tab]) return TAB_LABELS[tab];
  return ROUTE_LABELS[route] ?? route;
}

export function loadRecentTools(): RecentToolEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentToolEntry =>
          item &&
          typeof item.key === 'string' &&
          typeof item.label === 'string' &&
          typeof item.route === 'string' &&
          typeof item.visitedAt === 'number'
      )
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function recordRecentTool(route: AppRoute, tab?: string): void {
  const label = ROUTE_LABELS[route];
  if (!label) return;
  try {
    const key = `${route}:${tab ?? ''}`;
    const entry: RecentToolEntry = {
      key,
      label: getFriendlyLabel(route, tab),
      route,
      tab,
      visitedAt: Date.now(),
    };
    const existing = loadRecentTools().filter((item) => item.key !== key);
    const updated = [entry, ...existing].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage quota errors
  }
}

export function clearRecentTools(): void {
  try {
    localStorage.removeItem(RECENT_KEY);
  } catch {
    // ignore
  }
}

export function loadPinnedToolIds(): string[] {
  try {
    const raw = localStorage.getItem(PINNED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function togglePinnedToolId(id: string): string[] {
  const current = loadPinnedToolIds();
  const exists = current.includes(id);
  const next = exists ? current.filter((item) => item !== id) : [...current, id];
  try {
    localStorage.setItem(PINNED_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}
