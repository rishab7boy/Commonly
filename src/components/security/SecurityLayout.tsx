import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  Bell,
  Bot,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  ClipboardCheck,
  FileBarChart2,
  FileText,
  FolderGit2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PlugZap,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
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

interface NotificationItem {
  id: number;
  title: string;
  body: string;
  severity: string;
  read: boolean;
  createdAt: string;
}

const SIDEBAR_GROUPS: Array<{
  title: string;
  items: Array<{ route: AppRoute; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    title: 'Risk & Action',
    items: [
      { route: '/security', label: 'Overview', icon: LayoutDashboard },
      { route: '/security/findings', label: 'Risk Inbox', icon: ShieldAlert },
      { route: '/security/repositories', label: 'Repositories', icon: FolderGit2 },
      { route: '/security/scans', label: 'Scan History', icon: Activity },
      { route: '/security/assistant', label: 'AI Assistant', icon: Bot },
    ],
  },
  {
    title: 'Docs & Readiness',
    items: [
      { route: '/security/documents', label: 'Docs & Questionnaires', icon: FileText },
      { route: '/security/compliance', label: 'Compliance Prep', icon: ClipboardCheck },
      { route: '/security/digest', label: 'Weekly Digest', icon: CalendarClock },
      { route: '/security/reports', label: 'Reports', icon: FileBarChart2 },
    ],
  },
  {
    title: 'Workspace & Trust',
    items: [
      { route: '/security/team', label: 'Team & Roles', icon: Users },
      { route: '/security/audit', label: 'Audit & Data', icon: History },
      { route: '/security/integrations', label: 'Integrations', icon: PlugZap },
      { route: '/security/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  security_lead: 'Security Lead',
  engineer: 'Engineer',
  viewer: 'Viewer',
};

export function SecurityLayout({
  currentRoute,
  onNavigate,
  theme,
  onToggleTheme,
  children,
}: SecurityLayoutProps) {
  const { user, organisations, activeOrg, switchOrganisation, signOutUser, apiFetch } = useSecurityAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [channels, setChannels] = useState<{
    email: { configured: boolean; label: string; enabled: boolean };
    slack: { configured: boolean };
  } | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const res = await apiFetch('/api/security/notifications');
      if (res.ok) {
        const json = await res.json();
        setNotifications(json.notifications ?? []);
        setUnreadCount(json.unreadCount ?? 0);
        if (json.channels) {
          setChannels(json.channels);
        }
      }
    } catch {
      // fail silently for header bell
    }
  }, [activeOrg, apiFetch]);

  useEffect(() => {
    void loadNotifications();
    if (!activeOrg) return;
    const timer = window.setInterval(() => void loadNotifications(), 45000);
    return () => window.clearInterval(timer);
  }, [activeOrg, loadNotifications]);

  const markAllRead = async () => {
    await apiFetch('/api/security/notifications/read-all', { method: 'POST' });
    void loadNotifications();
  };

  const markOneRead = async (id: number) => {
    await apiFetch(`/api/security/notifications/${id}/read`, { method: 'POST' });
    void loadNotifications();
  };

  const deleteNotification = async (id: number) => {
    await apiFetch(`/api/security/notifications/${id}`, { method: 'DELETE' });
    void loadNotifications();
  };

  const clearReadNotifications = async () => {
    await apiFetch('/api/security/notifications/clear-read', { method: 'POST' });
    void loadNotifications();
  };

  const visibleNotifications =
    notifFilter === 'unread' ? notifications.filter((n) => !n.read) : notifications;
  const readCount = notifications.length - unreadCount;

  const isNavActive = (itemRoute: AppRoute) => {
    if (itemRoute === '/security') return currentRoute === '/security';
    return currentRoute === itemRoute || currentRoute.startsWith(`${itemRoute}/`);
  };

  const handleNav = (route: AppRoute) => {
    setMobileOpen(false);
    setNotifOpen(false);
    onNavigate(route);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="space-y-5">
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
              <p className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                Security Workspace
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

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
              className="w-full appearance-none rounded-lg border border-neutral-300 bg-[#FAFAFA] py-2 pl-9 pr-8 text-xs font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            >
              {organisations.map((org) => (
                <option key={org.orgId} value={org.orgId}>
                  {org.orgName} ({ROLE_LABELS[org.role] || org.role})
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
            className="mt-1.5 px-2 text-[11px] font-medium text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
          >
            + Create new company workspace
          </button>
        </div>

        <nav aria-label="Security platform navigation" className="space-y-4 px-1">
          {SIDEBAR_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500 dark:text-neutral-400">
                {group.title}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item.route);
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleNav(item.route)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[36px] w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-[13px] font-medium whitespace-nowrap transition-colors ${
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
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-2 border-t border-neutral-200 pt-4 px-2 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => handleNav('/trust')}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white"
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>Public Trust & Security</span>
        </button>

        <button
          type="button"
          onClick={() => handleNav('/profile')}
          className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-900"
        >
          <UserAvatar
            displayName={user?.displayName}
            username={user?.username}
            email={user?.email}
            color={user?.avatarColor}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-neutral-950 dark:text-white">
              {user?.displayName || 'Workspace Member'}
            </p>
            <p className="truncate text-[11px] text-neutral-600 dark:text-neutral-400">
              {ROLE_LABELS[activeOrg?.role || 'engineer'] || 'Engineer'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex-1 rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 whitespace-nowrap dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-900"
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
            className="inline-flex items-center justify-center rounded-lg border border-neutral-300 p-1.5 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-900"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F7F5] text-neutral-950 dark:bg-[#0A0A0A] dark:text-neutral-50">
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-neutral-200 bg-white px-3 py-5 dark:border-neutral-800 dark:bg-[#111111]">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-neutral-950/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] overflow-y-auto bg-white px-3 py-5 dark:bg-[#111111]">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 py-3 sm:px-6 dark:border-neutral-800 dark:bg-[#111111]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-300 text-neutral-800 dark:border-neutral-700 dark:text-neutral-200"
              aria-label="Open navigation sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-neutral-950 dark:text-white">
                {activeOrg?.orgName || 'Commonly'}
              </p>
              <p className="truncate text-xs text-neutral-600 dark:text-neutral-400">
                Finding risks is easy. Fixing them is the hard part.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                void loadNotifications();
              }}
              aria-label="Notifications"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-300 text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-900"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-neutral-950 px-1 font-mono text-[10px] font-bold text-white dark:bg-white dark:text-neutral-950">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                role="dialog"
                aria-label="Notification centre"
                className="fixed right-4 top-14 z-50 w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-neutral-300 bg-white p-4 shadow-lg dark:border-neutral-700 dark:bg-[#141414]"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-200 dark:border-neutral-800">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-neutral-950 dark:text-white">
                      Notification Centre
                    </p>
                    <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 text-[10px] font-semibold dark:border-neutral-700 dark:bg-neutral-900">
                      {(['all', 'unread'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setNotifFilter(tab)}
                          className={`rounded-md px-2 py-0.5 capitalize transition-colors ${
                            notifFilter === tab
                              ? 'bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-white'
                              : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200'
                          }`}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllRead()}
                        className="text-[11px] font-semibold text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                      >
                        Mark all read
                      </button>
                    )}
                    {readCount > 0 && activeOrg?.role !== 'viewer' && (
                      <button
                        type="button"
                        onClick={() => void clearReadNotifications()}
                        className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-2.5 max-h-72 overflow-y-auto space-y-2">
                  {visibleNotifications.length === 0 ? (
                    <p className="py-5 text-center text-xs text-neutral-500">
                      {notifFilter === 'unread'
                        ? 'All caught up — no unread notifications.'
                        : 'No notifications yet. Quiet days are good days.'}
                    </p>
                  ) : (
                    visibleNotifications.slice(0, 20).map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-lg border p-2.5 text-xs ${
                          n.read
                            ? 'border-neutral-200 bg-neutral-50/70 dark:border-neutral-800 dark:bg-neutral-900/40'
                            : 'border-neutral-900 bg-white dark:border-[#60A5FA]/70 dark:bg-neutral-900'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-neutral-950 dark:text-white leading-snug">
                            {n.title}
                          </p>
                          <div className="flex items-center gap-1 shrink-0">
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => void markOneRead(n.id)}
                                title="Mark read"
                                aria-label="Mark notification as read"
                                className="rounded p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 dark:hover:bg-neutral-800 dark:hover:text-white"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {activeOrg?.role !== 'viewer' && (
                              <button
                                type="button"
                                onClick={() => void deleteNotification(n.id)}
                                title="Dismiss"
                                aria-label="Dismiss notification"
                                className="rounded p-1 text-neutral-400 hover:bg-neutral-100 hover:text-red-600 dark:hover:bg-neutral-800 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-600 dark:text-neutral-400">
                          {n.body}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-3 space-y-2 border-t border-neutral-200 pt-2.5 text-[11px] text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
                  <div className="flex items-center justify-between">
                    <span>Email alerts</span>
                    <span
                      className={`font-semibold ${
                        channels?.email.configured && channels.email.enabled
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {channels?.email.configured
                        ? channels.email.enabled
                          ? `Connected · ${channels.email.label}`
                          : 'Paused in settings'
                        : 'Setup needed'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Slack webhook</span>
                    <span
                      className={`font-semibold ${
                        channels?.slack.configured
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {channels?.slack.configured ? 'Connected' : 'Not set'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNav('/security/settings')}
                    className="mt-1 flex w-full items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-[11px] font-semibold text-neutral-900 transition-colors hover:border-[#2563EB] hover:text-[#1D4ED8] dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA]"
                  >
                    Email &amp; alert settings →
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-300 text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-900"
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
