import { useState, type ReactNode } from 'react';
import {
  Activity,
  Bot,
  Building2,
  ChevronDown,
  FileBarChart2,
  FolderGit2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PlugZap,
  Settings,
  ShieldAlert,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { UserAvatar } from '../UserAvatar';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface SecurityLayoutProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  children: ReactNode;
}

const SIDEBAR_ITEMS: Array<{ route: AppRoute; label: string; icon: typeof LayoutDashboard }> = [
  { route: '/security', label: 'Overview', icon: LayoutDashboard },
  { route: '/security/repositories', label: 'Repositories', icon: FolderGit2 },
  { route: '/security/findings', label: 'Security Findings', icon: ShieldAlert },
  { route: '/security/assistant', label: 'AI Assistant', icon: Bot },
  { route: '/security/scans', label: 'Scan History', icon: Activity },
  { route: '/security/reports', label: 'Reports', icon: FileBarChart2 },
  { route: '/security/team', label: 'Team', icon: Users },
  { route: '/security/integrations', label: 'Integrations', icon: PlugZap },
  { route: '/security/settings', label: 'Settings', icon: Settings },
];

export function SecurityLayout({
  currentRoute,
  onNavigate,
  theme,
  onToggleTheme,
  children,
}: SecurityLayoutProps) {
  const { user, organisations, activeOrg, switchOrganisation, signOutUser } = useSecurityAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isNavActive = (itemRoute: AppRoute) => {
    if (itemRoute === '/security') return currentRoute === '/security';
    return currentRoute === itemRoute || currentRoute.startsWith(`${itemRoute}/`);
  };

  const handleNav = (route: AppRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <BrandMark size={28} />
            <div>
              <p className="text-sm font-extrabold tracking-[0.12em] text-neutral-950 dark:text-white">
                COMMONLY
              </p>
              <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                Workspace
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Workspace switcher */}
        <div className="px-1">
          <label htmlFor="workspace-switcher" className="sr-only">
            Active Company Workspace
          </label>
          <div className="relative">
            <Building2
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
              aria-hidden="true"
            />
            <select
              id="workspace-switcher"
              value={activeOrg?.orgId ?? ''}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (val) void switchOrganisation(val);
              }}
              className="w-full appearance-none rounded-xl border border-neutral-200 bg-neutral-50 py-2.5 pl-9 pr-8 text-xs font-semibold text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
            >
              {organisations.map((org) => (
                <option key={org.orgId} value={org.orgId}>
                  {org.orgName} ({org.role})
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500"
              aria-hidden="true"
            />
          </div>
          <button
            type="button"
            onClick={() => handleNav('/onboarding')}
            className="mt-1.5 px-2 text-[11px] font-medium text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
          >
            + Create new company workspace
          </button>
        </div>

        {/* Navigation links */}
        <nav aria-label="Security platform navigation" className="space-y-1 px-1">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.route);
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom account box */}
      <div className="space-y-2 border-t border-neutral-200 pt-4 px-2 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => handleNav('/profile')}
          className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-900"
        >
          <UserAvatar
            displayName={user?.displayName}
            username={user?.username}
            email={user?.email}
            color={user?.avatarColor}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
              {user?.displayName || 'Workspace Member'}
            </p>
            <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
              {user?.username ? `@${user.username}` : user?.email || 'Profile'} ·{' '}
              {activeOrg?.role === 'admin' ? 'Admin' : 'Member'}
            </p>
          </div>
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 whitespace-nowrap dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900"
          >
            Public Site
          </button>
          <button
            type="button"
            onClick={() => {
              void signOutUser().then(() => handleNav('/'));
            }}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex items-center justify-center rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAFAFA] text-neutral-950 dark:bg-[#090D16] dark:text-neutral-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-neutral-200 bg-white px-3 py-5 dark:border-neutral-800 dark:bg-[#0C1220]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-neutral-950/45"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white px-3 py-5 shadow-2xl dark:bg-[#0C1220]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-neutral-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-6 dark:border-neutral-800 dark:bg-[#0C1220]/95">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-200"
              aria-label="Open navigation sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-neutral-950 dark:text-white">
                {activeOrg?.orgName || 'Commonly'}
              </p>
              <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                DISCOVER · ANALYSE · PRIORITISE · ASSIGN · RESOLVE · VERIFY
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-900"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
