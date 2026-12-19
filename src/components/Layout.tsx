import { useState, type ReactNode } from 'react';
import { Menu, Moon, Search, Sun, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { getTranslations } from '../i18n/translations';
import type { AppRoute, Language } from '../types/commonly';

interface LayoutProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  language: Language;
  onToggleLanguage: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenCommandPalette?: () => void;
  children: ReactNode;
}

export function Layout({
  currentRoute,
  onNavigate,
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  onOpenCommandPalette,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const t = getTranslations(language);

  const navItems: Array<{ route: AppRoute; label: string }> = [
    { route: '/', label: t.nav.home },
    { route: '/forms', label: t.nav.forms },
    { route: '/calculators', label: t.nav.calculators },
    { route: '/documents', label: t.nav.documents },
    { route: '/tools', label: t.nav.tools },
    { route: '/everyday-help', label: t.nav.everydayHelp },
  ];

  const footerLinks: Array<{ route: AppRoute; label: string }> = [
    { route: '/about', label: t.nav.about },
    { route: '/privacy', label: t.nav.privacy },
    { route: '/terms', label: t.nav.terms },
    { route: '/contact', label: t.nav.contact },
  ];

  const handleNav = (route: AppRoute) => {
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-neutral-950 dark:bg-[#0A0A0A] dark:text-neutral-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-neutral-950 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white dark:focus:bg-white dark:focus:text-neutral-950"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur-sm dark:border-neutral-800 dark:bg-[#0A0A0A]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:gap-6">
          {/* Zone 1: Brand icon + COMMONLY wordmark */}
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="flex min-h-[44px] items-center gap-2.5 whitespace-nowrap shrink-0 rounded-lg pr-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white"
            aria-label="COMMONLY Home"
          >
            <BrandMark size={30} />
            <span className="text-base font-bold tracking-[0.14em] text-neutral-950 dark:text-white">
              {t.brand.name}
            </span>
          </button>

          {/* Zone 2: Primary navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = currentRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[44px] px-1 whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-950 dark:focus-visible:outline-white ${
                    active
                      ? 'border-neutral-950 text-neutral-950 dark:border-white dark:text-white'
                      : 'border-transparent text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Quick Search (Ctrl+K), Language & Theme controls + Mobile menu trigger */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                aria-label={t.controls.commandPalette}
                title={`${t.controls.commandPalette} (Ctrl+K)`}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl border border-neutral-200 px-2.5 text-xs font-medium text-neutral-700 whitespace-nowrap shrink-0 transition-colors hover:border-neutral-400 hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:bg-neutral-900 dark:hover:text-white dark:focus-visible:outline-white"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <kbd className="hidden lg:inline rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400">
                  Ctrl+K
                </kbd>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleLanguage}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-neutral-200 px-3 text-xs font-medium text-neutral-900 whitespace-nowrap shrink-0 transition-colors hover:border-neutral-400 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-800 dark:text-neutral-100 dark:hover:border-neutral-600 dark:hover:bg-neutral-900 dark:focus-visible:outline-white"
              aria-label={`Switch language to ${language === 'en' ? 'Hindi' : 'English'}`}
            >
              {t.controls.switchLanguage}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-neutral-200 text-neutral-900 shrink-0 transition-colors hover:border-neutral-400 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-800 dark:text-neutral-100 dark:hover:border-neutral-600 dark:hover:bg-neutral-900 dark:focus-visible:outline-white"
              aria-label={theme === 'light' ? t.controls.themeDark : t.controls.themeLight}
              title={theme === 'light' ? t.controls.themeDark : t.controls.themeLight}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex md:hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-neutral-200 text-neutral-900 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-800 dark:text-neutral-100 dark:focus-visible:outline-white"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? t.nav.closeMenu : t.nav.menu}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
            className="md:hidden border-t border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-[#0A0A0A]"
          >
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const active = currentRoute === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleNav(item.route)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[44px] items-center rounded-xl px-3 text-left text-sm font-medium transition-colors ${
                      active
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-[#0E0E0E]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
            <div className="max-w-sm space-y-2">
              <div className="flex items-center gap-2.5">
                <BrandMark size={26} />
                <span className="text-sm font-bold tracking-[0.14em] text-neutral-950 dark:text-white">
                  {t.brand.name}
                </span>
              </div>
              <p className="text-xs font-semibold tracking-wider text-neutral-700 dark:text-neutral-300">
                {t.brand.statement}
              </p>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t.brand.tagline}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-2 text-sm">
              <div className="space-y-2">
                <p className="font-medium text-neutral-950 dark:text-white">Tools</p>
                <ul className="space-y-1">
                  {navItems.slice(1).map((item) => (
                    <li key={item.route}>
                      <button
                        type="button"
                        onClick={() => handleNav(item.route)}
                        className="min-h-[36px] py-1 text-left text-neutral-600 hover:text-neutral-950 hover:underline dark:text-neutral-400 dark:hover:text-white"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <p className="font-medium text-neutral-950 dark:text-white">Information</p>
                <ul className="space-y-1">
                  {footerLinks.map((item) => (
                    <li key={item.route}>
                      <button
                        type="button"
                        onClick={() => handleNav(item.route)}
                        className="min-h-[36px] py-1 text-left text-neutral-600 hover:text-neutral-950 hover:underline dark:text-neutral-400 dark:hover:text-white"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t border-neutral-200 pt-6 dark:border-neutral-800 space-y-3">
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
              {t.footer.controlNotice}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {t.footer.copyright}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
