import { useCallback, useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { ResultsPage } from './pages/ResultsPage';
import { FormsPage } from './pages/FormsPage';
import { ToolsPage } from './pages/ToolsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { EverydayHelpPage } from './pages/EverydayHelpPage';
import { AboutPage, ContactPage, PrivacyPage, TermsPage } from './pages/InfoPages';
import type { AppRoute, Language, ProblemFinderResponse } from './types/commonly';

const VALID_ROUTES = new Set<AppRoute>([
  '/',
  '/results',
  '/forms',
  '/documents',
  '/tools',
  '/everyday-help',
  '/about',
  '/privacy',
  '/terms',
  '/contact',
]);

function parseCurrentRoute(): AppRoute {
  const pathname = window.location.pathname as AppRoute;
  return VALID_ROUTES.has(pathname) ? pathname : '/';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(parseCurrentRoute);
  const [activeTab, setActiveTab] = useState<string | undefined>(undefined);
  const [toolPrefill, setToolPrefill] = useState<Record<string, string> | undefined>(undefined);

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

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseCurrentRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (nextRoute: AppRoute, tab?: string, prefill?: Record<string, string>) => {
      setActiveTab(tab);
      setToolPrefill(prefill);
      if (window.location.pathname !== nextRoute) {
        window.history.pushState({}, '', nextRoute);
      }
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  const handleSearchProblem = async (query: string) => {
    setIsSearching(true);
    setLastQuery(query);
    try {
      const response = await fetch('/api/problem-finder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const data = (await response.json()) as ProblemFinderResponse;
      setFinderResult(data);
      navigate('/results');
    } catch {
      setFinderResult({
        category: 'Offline Fallback',
        tool: 'none',
        title: 'Could not reach the router right now',
        summary:
          'We could not contact the problem router. You can open any working tool directly below.',
        followUps: [],
        matched: false,
        mode: 'fallback',
        note: 'AI routing not configured',
      });
      navigate('/results');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <Layout
      currentRoute={route}
      onNavigate={(r) => navigate(r)}
      language={language}
      onToggleLanguage={() => setLanguage((prev) => (prev === 'en' ? 'hi' : 'en'))}
      theme={theme}
      onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
    >
      {route === '/' && (
        <HomePage
          language={language}
          onSearchProblem={handleSearchProblem}
          isSearching={isSearching}
          onNavigateWithTab={(r, tab) => navigate(r, tab)}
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

      {route === '/documents' && <DocumentsPage initialTab={activeTab} prefill={toolPrefill} />}

      {route === '/tools' && <ToolsPage initialTab={activeTab} prefill={toolPrefill} />}

      {route === '/everyday-help' && <EverydayHelpPage initialTab={activeTab} prefill={toolPrefill} />}

      {route === '/about' && <AboutPage onNavigate={(r) => navigate(r)} />}
      {route === '/privacy' && <PrivacyPage />}
      {route === '/terms' && <TermsPage />}
      {route === '/contact' && <ContactPage />}
    </Layout>
  );
}
