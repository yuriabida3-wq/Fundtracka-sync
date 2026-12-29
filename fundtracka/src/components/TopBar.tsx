import { useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export type AppRoute =
  | { name: 'home'; section?: string }
  | { name: 'about' }
  | { name: 'contact' }
  | { name: 'pricing' }
  | { name: 'privacy' }
  | { name: 'guides' }
  | { name: 'guide'; slug: string }
  | { name: 'qrTool' }
  | { name: 'pay'; search?: string }
  | { name: 'onboarding' }
  | { name: 'login' }
  | { name: 'dashboard' }
  | { name: 'operator' }
  | { name: 'publicOrg'; slug: string; campaignSlug?: string };

export type ThemeMode = 'light' | 'dark';

interface TopBarProps {
  route: AppRoute;
  isSignedIn: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function TopBar({ route, isSignedIn, theme, onToggleTheme, onNavigate }: TopBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const jumpSection = (sectionId: string) => {
    setMobileOpen(false);
    if (route.name !== 'home') {
      onNavigate({ name: 'home', section: sectionId });
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 160);
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header className="no-print sticky top-3 z-40 px-3 sm:px-6 pointer-events-none">
      <div className="pointer-events-auto max-w-6xl mx-auto rounded-2xl bg-white/85 dark:bg-[#0F1629]/85 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/60 shadow-[0_10px_35px_-12px_rgba(11,16,38,0.16)] dark:shadow-[0_12px_36px_-12px_rgba(0,0,0,0.55)] transition-colors">
        <div className="px-4 sm:px-5 h-15 flex items-center justify-between gap-4">
          {/* Zone 1: Custom Brand Logo */}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate({ name: 'home' });
            }}
            className="shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg"
            aria-label="FundTracka Home"
          >
            <BrandLogo />
          </button>

          {/* Zone 2: Concise single-line desktop nav */}
          <nav className="hidden lg:flex items-center gap-1 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => jumpSection('journey')}
              className="px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-[#0B1026] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Journey
            </button>
            <button
              type="button"
              onClick={() => jumpSection('simulator')}
              className="px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-[#0B1026] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Simulator
            </button>
            <button
              type="button"
              onClick={() => jumpSection('businesses')}
              className="px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-[#0B1026] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              For Any Business
            </button>
            <button
              type="button"
              onClick={() => jumpSection('pricing')}
              className="px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-[#0B1026] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => onNavigate(isSignedIn ? { name: 'dashboard' } : { name: 'login' })}
              className="px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-[#0B1026] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSignedIn ? 'Dashboard' : 'Sign In'}
            </button>
          </nav>

          {/* Zone 3: Theme Toggle + Primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="ft-tap w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-amber-300 flex items-center justify-center cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-[#2563EB]" />}
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ name: isSignedIn ? 'dashboard' : 'onboarding' })}
              className="ft-tap hidden sm:inline-flex items-center px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-sm font-semibold shadow-sm shadow-blue-600/25 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSignedIn ? 'Workspace' : 'Start Free'}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200/80 dark:border-slate-700/60 px-4 py-3 flex flex-col gap-1 animate-ft-fade">
            <button
              type="button"
              onClick={() => jumpSection('journey')}
              className="text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#0B1026] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Journey
            </button>
            <button
              type="button"
              onClick={() => jumpSection('simulator')}
              className="text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#0B1026] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Live Simulator
            </button>
            <button
              type="button"
              onClick={() => jumpSection('businesses')}
              className="text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#0B1026] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              For Any Business
            </button>
            <button
              type="button"
              onClick={() => jumpSection('pricing')}
              className="text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#0B1026] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate({ name: 'publicOrg', slug: 'grace-chapel-karen' });
              }}
              className="text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#0B1026] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Live Demo Page
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate(isSignedIn ? { name: 'dashboard' } : { name: 'login' });
              }}
              className="text-left px-3 py-2.5 rounded-xl text-sm font-medium text-[#0B1026] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isSignedIn ? 'Dashboard' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate({ name: isSignedIn ? 'dashboard' : 'onboarding' });
              }}
              className="mt-1.5 w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
            >
              {isSignedIn ? 'Open Workspace' : 'Start Free'}
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
