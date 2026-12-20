import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { TOOL_DIRECTORY } from '../utils/problemRouter';
import type { AppRoute } from '../types/commonly';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onJump: (route: AppRoute, tab?: string) => void;
}

const EXTRA_PAGES: Array<{ id: string; title: string; category: string; route: AppRoute; keywords: string }> = [
  { id: 'sec-overview', title: 'Security Dashboard Overview', category: 'Commonly Security', route: '/security', keywords: 'security dashboard risk vulnerabilities overview' },
  { id: 'sec-repos', title: 'Connected Repositories', category: 'Commonly Security', route: '/security/repositories', keywords: 'github repos scan repositories' },
  { id: 'sec-findings', title: 'Security Findings & Triage', category: 'Commonly Security', route: '/security/findings', keywords: 'cve vulnerabilities secrets misconfigurations findings' },
  { id: 'sec-assistant', title: 'AI Security Assistant', category: 'Commonly Security', route: '/security/assistant', keywords: 'ai assistant cve remediation fix' },
  { id: 'sec-scans', title: 'Scan History (Trivy & OSV-Scanner)', category: 'Commonly Security', route: '/security/scans', keywords: 'trivy osv scan history' },
  { id: 'sec-reports', title: 'Security Reports & PDF Export', category: 'Commonly Security', route: '/security/reports', keywords: 'reports executive pdf security' },
  { id: 'sec-team', title: 'Team & RBAC Permissions', category: 'Commonly Security', route: '/security/team', keywords: 'team invite admin developer audit logs' },
  { id: 'sec-integrations', title: 'GitHub App & Scanner Integrations', category: 'Commonly Security', route: '/security/integrations', keywords: 'github app webhook integrations demo' },
  { id: 'sec-settings', title: 'Organisation & Profile Settings', category: 'Commonly Security', route: '/security/settings', keywords: 'settings company profile' },
  { id: 'page-home', title: 'Home', category: 'Navigation', route: '/', keywords: 'home start search' },
  { id: 'page-workspace', title: 'Business & Software Teams', category: 'Navigation', route: '/workspace', keywords: 'business software company invoice proposal bug nda meeting release' },
  { id: 'page-intro', title: 'Intro Video (42s MP4)', category: 'Media', route: '/intro', keywords: 'video intro mp4 reel download vertical commonly' },
  { id: 'page-about', title: 'About COMMONLY', category: 'Information', route: '/about', keywords: 'about' },
  { id: 'page-privacy', title: 'Privacy Policy', category: 'Information', route: '/privacy', keywords: 'privacy data security' },
  { id: 'page-terms', title: 'Terms of Use', category: 'Information', route: '/terms', keywords: 'terms' },
  { id: 'page-contact', title: 'Contact', category: 'Information', route: '/contact', keywords: 'contact feedback' },
];

export function CommandPalette({ open, onClose, onJump }: CommandPaletteProps) {
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo(() => {
    const all = [
      ...EXTRA_PAGES.map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        route: p.route,
        tab: undefined,
        hay: `${p.title} ${p.category} ${p.keywords}`.toLowerCase(),
      })),
      ...TOOL_DIRECTORY.map((t) => ({
        id: t.id,
        title: t.title,
        category: t.category,
        route: t.route,
        tab: t.tab,
        hay: `${t.title} ${t.category} ${t.description} ${t.keywords.join(' ')}`.toLowerCase(),
      })),
    ];

    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((i) => i.hay.includes(q));
  }, [search]);

  useEffect(() => {
    if (open) {
      setSearch('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [search]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        const chosen = items[activeIndex];
        onJump(chosen.route, chosen.tab);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, activeIndex, onClose, onJump]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-neutral-950/45 px-4 pt-20 backdrop-blur-xs dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-neutral-300 bg-white shadow-2xl animate-fade-up dark:border-neutral-700 dark:bg-[#121212]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
          <Search className="h-4 w-4 shrink-0 text-neutral-500" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Jump to security console, repositories, findings, or company tools..."
            aria-label="Search platform and tools"
            className="w-full bg-transparent text-sm text-neutral-950 placeholder:text-neutral-400 focus:outline-none dark:text-white dark:placeholder:text-neutral-500"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto p-2" role="listbox">
          {items.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
              No matching page or tool found.
            </li>
          ) : (
            items.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <li key={item.id} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onJump(item.route, item.tab);
                      onClose();
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                      active
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'text-neutral-900 hover:bg-neutral-100 dark:text-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.title}</p>
                      <p
                        className={`truncate text-xs ${
                          active
                            ? 'text-neutral-300 dark:text-neutral-600'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {item.category}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-2 text-[11px] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
          <span>Use Up / Down arrows · Enter to open</span>
          <span className="font-mono">Esc</span>
        </div>
      </div>
    </div>
  );
}
