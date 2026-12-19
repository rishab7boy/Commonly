import { useState, type ReactNode } from 'react';
import { Mail, Menu, Moon, Search, Sun, X } from 'lucide-react';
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
    { route: '/workspace', label: t.nav.workspace },
    { route: '/calculators', label: t.nav.calculators },
    { route: '/documents', label: t.nav.documents },
    { route: '/tools', label: t.nav.tools },
    { route: '/everyday-help', label: t.nav.everydayHelp },
  ];

  const footerLinks: Array<{ route: AppRoute; label: string }> = [
    { route: '/intro', label: 'Intro Video (42s)' },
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
    <div className="min-h-screen flex flex-col bg-white text-neutral-950 dark:bg-[#090D16] dark:text-neutral-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#E11D48] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b-2 border-neutral-950 bg-white/95 backdrop-blur-sm dark:border-[#E11D48]/70 dark:bg-[#090D16]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:gap-6">
          {/* Zone 1: Brand icon + COMMONLY wordmark */}
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="group/logo flex min-h-[44px] items-center gap-2.5 whitespace-nowrap shrink-0 rounded-lg pr-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48]"
            aria-label="COMMONLY Home"
          >
            <span className="cartoon-wiggle-hover inline-flex">
              <BrandMark size={30} />
            </span>
            <span className="text-base font-extrabold tracking-[0.14em] text-neutral-950 dark:text-white">
              {t.brand.name}
            </span>
          </button>

          {/* Zone 2: Primary navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-semibold"
          >
            {navItems.map((item) => {
              const active = currentRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[44px] px-1 whitespace-nowrap shrink-0 border-b-[3px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563EB] ${
                    active
                      ? 'border-[#E11D48] text-[#E11D48] dark:border-[#FB7185] dark:text-[#FB7185]'
                      : 'border-transparent text-neutral-700 hover:border-[#2563EB] hover:text-[#1D4ED8] dark:text-neutral-300 dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA]'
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
                className="cartoon-pop inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl border border-neutral-200 px-2.5 text-xs font-medium text-neutral-700 whitespace-nowrap shrink-0 transition-colors hover:border-neutral-400 hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:bg-neutral-900 dark:hover:text-white dark:focus-visible:outline-white"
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
              className="cartoon-pop min-h-[44px] min-w-[44px] rounded-xl border border-neutral-200 px-3 text-xs font-medium text-neutral-900 whitespace-nowrap shrink-0 transition-colors hover:border-neutral-400 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-800 dark:text-neutral-100 dark:hover:border-neutral-600 dark:hover:bg-neutral-900 dark:focus-visible:outline-white"
              aria-label={`Switch language to ${language === 'en' ? 'Hindi' : 'English'}`}
            >
              {t.controls.switchLanguage}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="cartoon-pop flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-neutral-200 text-neutral-900 shrink-0 transition-colors hover:border-neutral-400 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-800 dark:text-neutral-100 dark:hover:border-neutral-600 dark:hover:bg-neutral-900 dark:focus-visible:outline-white"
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

      <footer className="border-t-2 border-neutral-950 bg-neutral-50 transition-colors duration-200 hover:border-[#E11D48] focus-within:border-[#2563EB] dark:border-[#1D4ED8]/70 dark:bg-[#0C1220] dark:hover:border-[#FB7185] dark:focus-within:border-[#60A5FA]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 selection:bg-[#E11D48]/20 selection:text-[#9F1239] dark:selection:bg-[#E11D48]/40 dark:selection:text-white rounded-2xl transition-shadow duration-200 focus-within:shadow-[0_0_0_2px_rgba(225,29,72,0.18),0_0_32px_-8px_rgba(37,99,235,0.34)]">
          <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
            <div className="max-w-sm space-y-2">
              <div className="flex items-center gap-2.5">
                <BrandMark size={26} />
                <span className="text-sm font-extrabold tracking-[0.14em] text-neutral-950 dark:text-white">
                  {t.brand.name}
                </span>
              </div>
              <p className="text-xs font-bold tracking-wider text-[#E11D48] dark:text-[#FB7185]">
                {t.brand.statement}
              </p>
              <p className="text-sm text-neutral-600 dark:text-neutral-300">
                {t.brand.tagline}
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <a
                  href="https://www.linkedin.com/company/commonly1/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow COMMONLY on LinkedIn (opens in a new tab)"
                  className="cartoon-pop inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-neutral-950 bg-white px-3.5 text-sm font-semibold text-neutral-950 hover:border-[#E11D48] hover:text-[#1D4ED8] focus-visible:border-[#2563EB] focus-visible:outline-none dark:border-neutral-700 dark:bg-[#0F172A] dark:text-white dark:hover:border-[#FB7185] dark:hover:text-[#60A5FA]"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 fill-current shrink-0"
                    aria-hidden="true"
                  >
                    <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z" />
                  </svg>
                  <span>LinkedIn</span>
                </a>
                <a
                  href="mailto:connectcommonly@gmail.com"
                  aria-label="Email COMMONLY at connectcommonly@gmail.com"
                  className="cartoon-pop inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-neutral-950 bg-white px-3.5 text-sm font-semibold text-neutral-950 hover:border-[#E11D48] hover:text-[#1D4ED8] focus-visible:border-[#2563EB] focus-visible:outline-none dark:border-neutral-700 dark:bg-[#0F172A] dark:text-white dark:hover:border-[#FB7185] dark:hover:text-[#60A5FA]"
                >
                  <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>connectcommonly@gmail.com</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-2 text-sm">
              <div className="space-y-2">
                <p className="font-bold text-neutral-950 dark:text-white">Tools</p>
                <ul className="space-y-1">
                  {navItems.slice(1).map((item) => (
                    <li key={item.route}>
                      <button
                        type="button"
                        onClick={() => handleNav(item.route)}
                        className="min-h-[36px] -mx-2 rounded-lg border border-transparent px-2 py-1 text-left text-neutral-700 transition-all duration-200 hover:border-[#E11D48]/60 hover:bg-[#E11D48]/8 hover:text-[#E11D48] focus-visible:border-[#2563EB] focus-visible:bg-[#2563EB]/10 focus-visible:text-[#1D4ED8] focus-visible:outline-none dark:text-neutral-300 dark:hover:border-[#FB7185]/60 dark:hover:bg-[#E11D48]/15 dark:hover:text-[#FB7185] dark:focus-visible:border-[#60A5FA] dark:focus-visible:text-[#60A5FA]"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <p className="font-bold text-neutral-950 dark:text-white">Information</p>
                <ul className="space-y-1">
                  {footerLinks.map((item) => (
                    <li key={item.route}>
                      <button
                        type="button"
                        onClick={() => handleNav(item.route)}
                        className="min-h-[36px] -mx-2 rounded-lg border border-transparent px-2 py-1 text-left text-neutral-700 transition-all duration-200 hover:border-[#E11D48]/60 hover:bg-[#E11D48]/8 hover:text-[#E11D48] focus-visible:border-[#2563EB] focus-visible:bg-[#2563EB]/10 focus-visible:text-[#1D4ED8] focus-visible:outline-none dark:text-neutral-300 dark:hover:border-[#FB7185]/60 dark:hover:bg-[#E11D48]/15 dark:hover:text-[#FB7185] dark:focus-visible:border-[#60A5FA] dark:focus-visible:text-[#60A5FA]"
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
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <p>{t.footer.copyright}</p>
              <p className="inline-flex items-center gap-2 font-semibold text-neutral-700 dark:text-neutral-200">
                <svg
                  viewBox="0 0 18 12"
                  className="h-3 w-4.5 rounded-[2px] border border-neutral-300 dark:border-neutral-600 shrink-0"
                  aria-hidden="true"
                >
                  <rect width="18" height="4" y="0" fill="#FF9933" />
                  <rect width="18" height="4" y="4" fill="#FFFFFF" />
                  <rect width="18" height="4" y="8" fill="#138808" />
                  <circle cx="9" cy="6" r="1.25" fill="#000080" />
                </svg>
                <span>Made in India</span>
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
