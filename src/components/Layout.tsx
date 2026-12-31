import { useState, type ReactNode } from 'react';
import { ArrowUpRight, Mail, Menu, Moon, Search, Sun, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { ScrollProgressRail } from './CinematicMotion';
import { UserAvatar } from './UserAvatar';
import { getTranslations } from '../i18n/translations';
import { useSecurityAuth } from '../contexts/SecurityAuthContext';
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
  const { firebaseUser, user } = useSecurityAuth();
  const t = getTranslations(language);

  const primaryNav: Array<{ route: AppRoute; label: string }> = [
    { route: '/', label: t.nav.home },
    { route: '/security', label: 'Security' },
    { route: '/scam-check', label: 'ScamCheck' },
    { route: '/trust', label: 'Trust' },
    { route: '/tools', label: t.nav.tools },
  ];

  const secondaryNav: Array<{ route: AppRoute; label: string }> = [
    ...(firebaseUser ? [{ route: '/profile' as AppRoute, label: 'My Profile' }] : []),
    { route: '/workspace', label: t.nav.workspace },
    { route: '/forms', label: t.nav.forms },
    { route: '/documents', label: t.nav.documents },
    { route: '/calculators', label: t.nav.calculators },
    { route: '/everyday-help', label: t.nav.everydayHelp },
  ];

  const infoLinks: Array<{ route: AppRoute; label: string }> = [
    { route: '/about', label: t.nav.about },
    { route: '/trust', label: 'Security & Trust' },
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

      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white print:hidden dark:border-neutral-800 dark:bg-[#090D16]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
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

          {/* Zone 2: Primary Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-semibold"
          >
            {primaryNav.map((item) => {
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
                      : 'border-transparent text-neutral-600 hover:border-neutral-300 hover:text-neutral-950 dark:text-neutral-400 dark:hover:border-neutral-700 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Quick actions + Primary CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                aria-label={t.controls.commandPalette}
                title={`${t.controls.commandPalette} (Ctrl+K)`}
                className="cartoon-pop inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-2.5 text-xs font-semibold text-neutral-800 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-[#0F172A] dark:text-neutral-200"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <kbd className="hidden lg:inline font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                  Ctrl+K
                </kbd>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleLanguage}
              className="cartoon-pop hidden sm:inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-neutral-300 bg-white px-2.5 text-xs font-semibold text-neutral-900 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-[#0F172A] dark:text-neutral-100"
              aria-label={`Switch language to ${language === 'en' ? 'Hindi' : 'English'}`}
            >
              {t.controls.switchLanguage}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="cartoon-pop flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-neutral-300 bg-white text-neutral-900 shrink-0 dark:border-neutral-700 dark:bg-[#0F172A] dark:text-neutral-100"
              aria-label={theme === 'light' ? t.controls.themeDark : t.controls.themeLight}
              title={theme === 'light' ? t.controls.themeDark : t.controls.themeLight}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() =>
                handleNav(
                  firebaseUser
                    ? user?.username
                      ? '/profile'
                      : '/profile-setup'
                    : '/auth'
                )
              }
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-neutral-950 px-3.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-neutral-800 active:scale-[0.985] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {firebaseUser ? (
                <>
                  <UserAvatar
                    displayName={user?.displayName}
                    username={user?.username}
                    email={user?.email}
                    color={user?.avatarColor}
                    size="xs"
                  />
                  <span className="max-w-[96px] truncate">
                    {user?.username ? `@${user.username}` : 'Profile'}
                  </span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex md:hidden min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-neutral-300 text-neutral-900 shrink-0 dark:border-neutral-700 dark:text-neutral-100"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? t.nav.closeMenu : t.nav.menu}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
            className="md:hidden border-t border-neutral-200 bg-white px-4 py-4 dark:border-neutral-800 dark:bg-[#090D16]"
          >
            <div className="space-y-1">
              {[...primaryNav, ...secondaryNav].map((item) => {
                const active = currentRoute === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleNav(item.route)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-sm font-semibold transition-colors ${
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
            <div className="mt-3 flex items-center justify-between border-t border-neutral-200 pt-3 dark:border-neutral-800">
              <button
                type="button"
                onClick={onToggleLanguage}
                className="text-xs font-semibold text-neutral-600 dark:text-neutral-300"
              >
                Language: {t.controls.switchLanguage}
              </button>
              <button
                type="button"
                onClick={() => handleNav('/contact')}
                className="text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA]"
              >
                {t.nav.contact}
              </button>
            </div>
          </nav>
        )}
        <ScrollProgressRail />
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-neutral-200 bg-[#F7F7F5] transition-colors duration-200 print:hidden dark:border-neutral-800 dark:bg-[#0B0F17]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="space-y-3 md:col-span-5">
              <div className="flex items-center gap-2.5">
                <BrandMark size={26} />
                <span className="text-sm font-extrabold tracking-[0.14em] text-neutral-950 dark:text-white">
                  COMMONLY
                </span>
              </div>
              <p className="text-xs font-semibold tracking-wider text-neutral-950 dark:text-neutral-200">
                KNOW YOUR RISKS. FIX PROBLEMS FASTER.
              </p>
              <p className="max-w-sm text-sm text-neutral-600 dark:text-neutral-300">
                Unified platform for software companies and teams to manage risks, documents, forms, and daily operations.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <a
                  href="https://www.linkedin.com/company/commonly1/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow COMMONLY on LinkedIn (opens in a new tab)"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-950 transition-colors hover:border-neutral-400 active:border-[#2563EB] focus:border-[#2563EB] focus-visible:border-[#2563EB] focus-visible:outline-none dark:border-neutral-700 dark:bg-[#0F172A] dark:text-white dark:hover:border-neutral-600 dark:active:border-[#60A5FA] dark:focus:border-[#60A5FA] dark:focus-visible:border-[#60A5FA]"
                >
                  <span>LinkedIn</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
                <a
                  href="mailto:connectcommonly@gmail.com"
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-950 transition-colors hover:border-neutral-400 active:border-[#2563EB] focus:border-[#2563EB] focus-visible:border-[#2563EB] focus-visible:outline-none dark:border-neutral-700 dark:bg-[#0F172A] dark:text-white dark:hover:border-neutral-600 dark:active:border-[#60A5FA] dark:focus:border-[#60A5FA] dark:focus-visible:border-[#60A5FA]"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>connectcommonly@gmail.com</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7 text-sm">
              <div className="space-y-2.5">
                <p className="font-bold text-neutral-950 dark:text-white">Workspace</p>
                <ul className="space-y-1.5">
                  {primaryNav.slice(1).map((item) => (
                    <li key={item.route}>
                      <button
                        type="button"
                        onClick={() => handleNav(item.route)}
                        className="text-left text-neutral-700 transition-colors hover:text-[#E11D48] dark:text-neutral-300 dark:hover:text-[#FB7185]"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2.5">
                <p className="font-bold text-neutral-950 dark:text-white">More Tools</p>
                <ul className="space-y-1.5">
                  {secondaryNav.map((item) => (
                    <li key={item.route}>
                      <button
                        type="button"
                        onClick={() => handleNav(item.route)}
                        className="text-left text-neutral-700 transition-colors hover:text-[#E11D48] dark:text-neutral-300 dark:hover:text-[#FB7185]"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2.5">
                <p className="font-bold text-neutral-950 dark:text-white">Information</p>
                <ul className="space-y-1.5">
                  {infoLinks.map((item) => (
                    <li key={item.route}>
                      <button
                        type="button"
                        onClick={() => handleNav(item.route)}
                        className="text-left text-neutral-700 transition-colors hover:text-[#E11D48] dark:text-neutral-300 dark:hover:text-[#FB7185]"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-10 space-y-3 border-t border-neutral-200 pt-6 dark:border-neutral-800">
            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              {t.footer.controlNotice}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <p>COMMONLY — Practical tools and unified workflows for companies and teams.</p>
              <p className="font-semibold text-neutral-700 dark:text-neutral-200">Made in India</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
