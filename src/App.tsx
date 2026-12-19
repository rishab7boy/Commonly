import { useCallback, useEffect, useState } from 'react';
import { CartoonClickBurst } from './components/CartoonEffects';
import { CommandPalette } from './components/CommandPalette';
import { Layout } from './components/Layout';
import { ToastContainer, useToasts } from './components/Toast';
import { CalculatorsPage } from './pages/CalculatorsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { EverydayHelpPage } from './pages/EverydayHelpPage';
import { FormsPage } from './pages/FormsPage';
import { HomePage } from './pages/HomePage';
import { AboutPage, ContactPage, PrivacyPage, TermsPage } from './pages/InfoPages';
import { IntroVideoPage } from './pages/IntroVideoPage';
import { ResultsPage } from './pages/ResultsPage';
import { ToolsPage } from './pages/ToolsPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { localRouteProblem, resolveProblem } from './utils/problemRouter';
import type { AppRoute, Language, ProblemFinderResponse, SearchMode } from './types/commonly';

const VALID_ROUTES = new Set<AppRoute>([
  '/',
  '/home',
  '/intro',
  '/results',
  '/forms',
  '/workspace',
  '/calculators',
  '/documents',
  '/tools',
  '/everyday-help',
  '/about',
  '/privacy',
  '/terms',
  '/contact',
]);

function parseHashRoute(): AppRoute {
  const rawHash = window.location.hash.replace(/^#/, '');
  if (rawHash) {
    const cleanPath = rawHash.split('?')[0] as AppRoute;
    if (VALID_ROUTES.has(cleanPath)) return cleanPath;
  }
  const pathname = window.location.pathname as AppRoute;
  if (VALID_ROUTES.has(pathname)) return pathname;
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(parseHashRoute);
  const [activeTab, setActiveTab] = useState<string | undefined>(undefined);
  const [toolPrefill, setToolPrefill] = useState<Record<string, string> | undefined>(undefined);
  const [commandOpen, setCommandOpen] = useState(false);

  const { toasts, pushToast, dismissToast } = useToasts();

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
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem('commonly_lang', language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  // Hash-based routing listener so static hosts never 404
  useEffect(() => {
    const syncRoute = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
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
      const targetHash = `#${nextRoute}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = nextRoute;
      }
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  const handleSearchProblem = async (query: string, mode: SearchMode = 'auto') => {
    const trimmed = query.trim();
    if (!trimmed) {
      pushToast('Please enter a problem or task first.', 'error');
      return;
    }

    setIsSearching(true);
    setLastQuery(trimmed);

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const minDelayMs = reducedMotion ? 0 : 600;

    try {
      const [resolved] = await Promise.all([
        resolveProblem(trimmed, mode),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, minDelayMs);
        }),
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
        note: 'Using instant browser routing (AI upgrade unavailable).',
      });
      navigate('/results');
      pushToast('Switched to instant browser routing.', 'info');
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

        {route === '/tools' && <ToolsPage initialTab={activeTab} prefill={toolPrefill} />}

        {route === '/everyday-help' && (
          <EverydayHelpPage initialTab={activeTab} prefill={toolPrefill} />
        )}

        {route === '/about' && <AboutPage onNavigate={(r) => navigate(r)} />}
        {route === '/privacy' && <PrivacyPage />}
        {route === '/terms' && <TermsPage />}
        {route === '/contact' && <ContactPage />}
      </Layout>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onJump={(r, tab) => navigate(r, tab)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <CartoonClickBurst />
    </>
  );
}
