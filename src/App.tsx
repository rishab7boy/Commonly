import { useCallback, useEffect, useState } from 'react';
import { AiAssistantWidget } from './components/AiAssistantWidget';
import { CommandPalette } from './components/CommandPalette';
import { Layout } from './components/Layout';
import { SecurityLayout } from './components/security/SecurityLayout';
import { ToastContainer, useToasts } from './components/Toast';
import { SecurityAuthProvider, useSecurityAuth } from './contexts/SecurityAuthContext';
import { CalculatorsPage } from './pages/CalculatorsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { EverydayHelpPage } from './pages/EverydayHelpPage';
import { FormsPage } from './pages/FormsPage';
import { HomePage } from './pages/HomePage';
import { AboutPage, ContactPage, PrivacyPage, TermsPage } from './pages/InfoPages';
import { IntroVideoPage } from './pages/IntroVideoPage';
import { ProfilePage } from './pages/ProfilePage';
import { ProfileSetupPage } from './pages/ProfileSetupPage';
import { ResultsPage } from './pages/ResultsPage';
import { ScamCheckPage } from './pages/ScamCheckPage';
import { ToolsPage } from './pages/ToolsPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { LetterPage } from './pages/LetterPage';
import { PortfolioPage } from './pages/PortfolioPage';
import { PosterPage } from './pages/PosterPage';
import { TrustPage } from './pages/TrustPage';
import { AiAssistantPage } from './pages/security/AiAssistantPage';
import { AuditDataPage } from './pages/security/AuditDataPage';
import { AuthPage } from './pages/security/AuthPage';
import { CompliancePage } from './pages/security/CompliancePage';
import { DigestPage } from './pages/security/DigestPage';
import { DocumentsHubPage } from './pages/security/DocumentsHubPage';
import { FindingDetailPage } from './pages/security/FindingDetailPage';
import { FindingsPage } from './pages/security/FindingsPage';
import { IntegrationsPage } from './pages/security/IntegrationsPage';
import { OnboardingPage } from './pages/security/OnboardingPage';
import { OrgSettingsPage } from './pages/security/OrgSettingsPage';
import { ReportsPage } from './pages/security/ReportsPage';
import { RepositoriesPage } from './pages/security/RepositoriesPage';
import { RepositoryDetailPage } from './pages/security/RepositoryDetailPage';
import { ScanHistoryPage } from './pages/security/ScanHistoryPage';
import { SecurityDashboardPage } from './pages/security/SecurityDashboardPage';
import { TeamPage } from './pages/security/TeamPage';
import { localRouteProblem, resolveProblem } from './utils/problemRouter';
import { recordRecentTool } from './utils/recentTools';
import type { AppRoute, Language, ProblemFinderResponse, SearchMode } from './types/commonly';

const STATIC_ROUTES = new Set<string>([
  '/',
  '/home',
  '/intro',
  '/results',
  '/forms',
  '/workspace',
  '/calculators',
  '/documents',
  '/tools',
  '/scam-check',
  '/everyday-help',
  '/about',
  '/privacy',
  '/terms',
  '/contact',
  '/trust',
  '/poster',
  '/letter',
  '/portfolio',
  '/auth',
  '/profile-setup',
  '/profile',
  '/onboarding',
  '/security',
  '/security/repositories',
  '/security/findings',
  '/security/documents',
  '/security/compliance',
  '/security/digest',
  '/security/audit',
  '/security/assistant',
  '/security/scans',
  '/security/reports',
  '/security/team',
  '/security/integrations',
  '/security/settings',
]);

function isValidAppRoute(path: string): path is AppRoute {
  if (STATIC_ROUTES.has(path)) return true;
  if (/^\/security\/repositories\/\d+$/.test(path)) return true;
  if (/^\/security\/findings\/\d+$/.test(path)) return true;
  return false;
}

function parseHashRoute(): AppRoute {
  if (
    typeof window !== 'undefined' &&
    window.location.search.includes('oobCode=') &&
    window.location.search.includes('mode=signIn')
  ) {
    return '/auth';
  }
  const rawHash = window.location.hash.replace(/^#/, '');
  if (rawHash) {
    const cleanPath = rawHash.split('?')[0];
    if (isValidAppRoute(cleanPath)) return cleanPath;
  }
  const pathname = window.location.pathname;
  if (isValidAppRoute(pathname)) return pathname;
  return '/';
}

function AppInner() {
  const [route, setRoute] = useState<AppRoute>(parseHashRoute);
  const [activeTab, setActiveTab] = useState<string | undefined>(undefined);
  const [toolPrefill, setToolPrefill] = useState<Record<string, string> | undefined>(undefined);
  const [assistantFindingId, setAssistantFindingId] = useState<number | undefined>(undefined);
  const [commandOpen, setCommandOpen] = useState(false);

  const { toasts, pushToast, dismissToast } = useToasts();
  const { firebaseUser, user, authLoading, profileLoading, activeOrg, authError, refreshProfile, signOutUser } =
    useSecurityAuth();

  const [language, setLanguage] = useState<Language>(() => {
    try {
      return localStorage.getItem('commonly_lang') === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('commonly_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [lastQuery, setLastQuery] = useState('');
  const [finderResult, setFinderResult] = useState<ProblemFinderResponse | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('commonly_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem('commonly_lang', language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    const syncRoute = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigate = useCallback(
    (nextRoute: AppRoute, tab?: string, prefill?: Record<string, string>) => {
      setActiveTab(tab);
      setToolPrefill(prefill);
      recordRecentTool(nextRoute, tab);
      const targetHash = `#${nextRoute}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = nextRoute;
      }
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  // Redirect signed-in user visiting /auth straight to their profile (or profile setup)
  useEffect(() => {
    if (route === '/auth' && !authLoading && !profileLoading && firebaseUser && user) {
      if (!user.profileCompleted || !user.username) {
        navigate('/profile-setup');
      } else {
        navigate('/profile');
      }
    }
  }, [authLoading, firebaseUser, navigate, profileLoading, route, user]);

  const handleSearchProblem = async (query: string, mode: SearchMode = 'auto') => {
    const trimmed = query.trim();
    if (!trimmed) {
      pushToast('Please enter a problem or task first.', 'error');
      return;
    }

    setIsSearching(true);
    setLastQuery(trimmed);

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const minDelayMs = reducedMotion ? 0 : 500;

    try {
      const [resolved] = await Promise.all([
        resolveProblem(trimmed, mode),
        new Promise<void>((resolve) => window.setTimeout(resolve, minDelayMs)),
      ]);
      setFinderResult(resolved);
      navigate('/results');
      if (resolved.matched) {
        pushToast(`Found: ${resolved.title}`, 'success');
      } else {
        pushToast('No exact tool matched. Showing all available tools.', 'info');
      }
    } catch {
      const fallback = localRouteProblem(trimmed, mode);
      setFinderResult({
        ...fallback,
        aiUnavailable: true,
        note: 'Using instant browser routing.',
      });
      navigate('/results');
    } finally {
      setIsSearching(false);
    }
  };

  if (route === '/intro') {
    return (
      <>
        <IntroVideoPage onOpenWebsite={() => navigate('/')} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (route === '/portfolio') {
    return (
      <>
        <PortfolioPage
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          onToast={pushToast}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (route === '/auth') {
    return (
      <>
        <AuthPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (route === '/profile-setup') {
    if (!authLoading && !firebaseUser) {
      return (
        <>
          <AuthPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </>
      );
    }
    if (authLoading || (firebaseUser && profileLoading && !user)) {
      return (
        <div className="web-hero-bg min-h-screen flex items-center justify-center">
          <p className="text-sm font-medium text-neutral-600 dark:text-neutral-300">
            Preparing your profile...
          </p>
        </div>
      );
    }
    return (
      <>
        <ProfileSetupPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (route === '/onboarding') {
    if (!authLoading && !firebaseUser) {
      return (
        <>
          <AuthPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </>
      );
    }
    return (
      <>
        <OnboardingPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Protected Security Workspace routes (/security*)
  if (route === '/security' || route.startsWith('/security/')) {
    if (authLoading || (firebaseUser && profileLoading && !activeOrg)) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#090D16]">
          <p className="text-sm font-medium text-neutral-600 dark:text-neutral-300">
            Loading Commonly workspace...
          </p>
        </div>
      );
    }

    if (!firebaseUser) {
      return (
        <>
          <AuthPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </>
      );
    }

    if (!activeOrg) {
      return (
        <>
          <OnboardingPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </>
      );
    }

    const repoMatch = route.match(/^\/security\/repositories\/(\d+)$/);
    const findingMatch = route.match(/^\/security\/findings\/(\d+)$/);

    return (
      <>
        <SecurityLayout
          currentRoute={route}
          onNavigate={(r) => navigate(r)}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        >
          {route === '/security' && <SecurityDashboardPage onNavigate={(r) => navigate(r)} />}
          {route === '/security/repositories' && (
            <RepositoriesPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
          )}
          {repoMatch && (
            <RepositoryDetailPage
              repoId={repoMatch[1]}
              onNavigate={(r) => navigate(r)}
              onToast={pushToast}
            />
          )}
          {route === '/security/findings' && <FindingsPage onNavigate={(r) => navigate(r)} />}
          {findingMatch && (
            <FindingDetailPage
              findingId={findingMatch[1]}
              onNavigate={(r) => navigate(r)}
              onAskAssistant={(fId) => {
                setAssistantFindingId(fId);
                navigate('/security/assistant');
              }}
              onToast={pushToast}
            />
          )}
          {route === '/security/documents' && <DocumentsHubPage onToast={pushToast} />}
          {route === '/security/compliance' && <CompliancePage onToast={pushToast} />}
          {route === '/security/digest' && <DigestPage onNavigate={(r) => navigate(r)} />}
          {route === '/security/audit' && (
            <AuditDataPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
          )}
          {route === '/security/assistant' && (
            <AiAssistantPage
              initialFindingId={assistantFindingId}
              onToast={pushToast}
              onNavigate={(r, tab) => navigate(r, tab)}
              onSetTheme={(t) => setTheme(t)}
            />
          )}
          {route === '/security/scans' && <ScanHistoryPage onNavigate={(r) => navigate(r)} />}
          {route === '/security/reports' && <ReportsPage onToast={pushToast} />}
          {route === '/security/team' && <TeamPage onToast={pushToast} />}
          {route === '/security/integrations' && <IntegrationsPage onToast={pushToast} />}
          {route === '/security/settings' && <OrgSettingsPage onToast={pushToast} />}
        </SecurityLayout>

        <CommandPalette
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          onJump={(r, tab) => navigate(r, tab)}
        />
        <AiAssistantWidget
          currentRoute={route}
          onNavigate={(r, tab) => navigate(r, tab)}
          onSetTheme={(t) => setTheme(t)}
          onToast={pushToast}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <Layout
        currentRoute={route === '/home' ? '/' : route}
        onNavigate={(r) => navigate(r)}
        language={language}
        onToggleLanguage={() => setLanguage((prev) => (prev === 'en' ? 'hi' : 'en'))}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        onOpenCommandPalette={() => setCommandOpen(true)}
      >
        {(route === '/' || route === '/home') && (
          <HomePage
            language={language}
            onSearchProblem={handleSearchProblem}
            isSearching={isSearching}
            onNavigateWithTab={(r, tab) => navigate(r, tab)}
            onToast={pushToast}
          />
        )}

        {route === '/results' && (
          <ResultsPage
            query={lastQuery}
            result={finderResult}
            onBackHome={() => navigate('/')}
            onOpenTool={(r, tab, prefill) => navigate(r, tab, prefill)}
          />
        )}

        {route === '/forms' && (
          <FormsPage
            initialTab={activeTab}
            prefill={toolPrefill}
            onOpenDocuments={() => navigate('/documents', 'application')}
          />
        )}

        {route === '/workspace' && <WorkspacePage initialTab={activeTab} />}

        {route === '/calculators' && (
          <CalculatorsPage
            initialTab={activeTab}
            prefill={toolPrefill}
            onToast={pushToast}
          />
        )}

        {route === '/documents' && <DocumentsPage initialTab={activeTab} prefill={toolPrefill} />}

        {route === '/tools' && (
          <ToolsPage
            initialTab={activeTab}
            prefill={toolPrefill}
            onNavigate={(r) => navigate(r)}
          />
        )}

        {route === '/scam-check' && (
          <ScamCheckPage
            language={language}
            onNavigate={(r) => navigate(r)}
          />
        )}

        {route === '/everyday-help' && (
          <EverydayHelpPage initialTab={activeTab} prefill={toolPrefill} />
        )}

        {route === '/profile' &&
          (authLoading || (firebaseUser && profileLoading && !user) ? (
            <div className="flex min-h-[50vh] items-center justify-center">
              <p className="text-sm font-medium text-neutral-600 dark:text-neutral-300">
                Loading your profile...
              </p>
            </div>
          ) : !firebaseUser ? (
            <AuthPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
          ) : !user ? (
            <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center px-4 text-center">
              <div className="w-full space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#111111]">
                <h1 className="text-lg font-bold text-neutral-950 dark:text-white">
                  Could not load your profile
                </h1>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {authError || 'We could not sync your account profile right now. Please retry.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void refreshProfile()}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void signOutUser().then(() => navigate('/auth'));
                    }}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-neutral-300 bg-white px-4 text-xs font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:hover:bg-neutral-900"
                  >
                    Sign out
                  </button>
                </div>
              </div>
            </div>
          ) : !user.profileCompleted || !user.username ? (
            <ProfileSetupPage onNavigate={(r) => navigate(r)} onToast={pushToast} />
          ) : (
            <ProfilePage onNavigate={(r) => navigate(r)} onToast={pushToast} />
          ))}

        {route === '/about' && <AboutPage onNavigate={(r) => navigate(r)} />}
        {route === '/privacy' && <PrivacyPage />}
        {route === '/terms' && <TermsPage />}
        {route === '/contact' && <ContactPage />}
        {route === '/trust' && <TrustPage onNavigate={(r) => navigate(r)} />}
        {route === '/poster' && <PosterPage onNavigate={(r) => navigate(r)} />}
        {route === '/letter' && <LetterPage onNavigate={(r) => navigate(r)} />}
      </Layout>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onJump={(r, tab) => navigate(r, tab)}
      />

      <AiAssistantWidget
        currentRoute={route}
        onNavigate={(r, tab) => navigate(r, tab)}
        onSetTheme={(t) => setTheme(t)}
        onToast={pushToast}
      />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <SecurityAuthProvider>
      <AppInner />
    </SecurityAuthProvider>
  );
}
