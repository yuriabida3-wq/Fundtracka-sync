import { Component, type ComponentType, lazy, type ReactNode, Suspense, useCallback, useEffect, useState } from 'react';
import { JourneyProgressBar } from './components/JourneyProgressBar';
import { LandingPage } from './components/LandingPage';
import { AppRoute, ThemeMode, TopBar } from './components/TopBar';
import { fetchPricingSettings, setOrgToken } from './services/api';
import { getGuideBySlug } from './utils/guides';
import type {
  Organization,
  OrgUser,
  PlatformSettings,
  PublicCouponSummary,
} from './types/fundtracka';

const CHUNK_RELOAD_KEY = 'ft_chunk_reload_at';

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /Loading chunk [\d]+ failed/i.test(msg)
  );
}

function tryReloadOnceForStaleChunk(): boolean {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    if (Date.now() - last > 15_000) {
      sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
      window.location.reload();
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

function lazyWithRetry<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const mod = await factory();
      return mod;
    } catch (err) {
      if (isChunkLoadError(err) && tryReloadOnceForStaleChunk()) {
        return new Promise<{ default: T }>(() => undefined);
      }
      throw err;
    }
  });
}

class RouteErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string; isChunkError: boolean }
> {
  state = { hasError: false, message: '', isChunkError: false };

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || 'Unexpected display error.',
      isChunkError: isChunkLoadError(error),
    };
  }

  componentDidCatch(error: Error) {
    if (isChunkLoadError(error)) {
      tryReloadOnceForStaleChunk();
    } else {
      console.error('[FundTracka UI Error]', error);
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.state.isChunkError) {
        return (
          <main className="max-w-md mx-auto px-5 py-16 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#0B1026] dark:text-white">
              Page update ready
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              A newer version of FundTracka was loaded. Refresh to continue cleanly.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
            >
              Refresh Page
            </button>
          </main>
        );
      }
      return (
        <main className="max-w-md mx-auto px-5 py-16 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#0B1026] dark:text-white">
            Something went wrong
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This screen ran into an unexpected error. Refresh or return home to continue.
          </p>
          <p className="text-xs font-mono-num text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 rounded-xl px-3 py-2 break-words">
            {this.state.message}
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
            >
              Refresh Page
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/';
              }}
              className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-[#0B1026] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Go Home
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

// Route-level code splitting so the landing page loads fast on mobile networks
const OnboardingWizard = lazyWithRetry(() =>
  import('./components/OnboardingWizard').then((m) => ({ default: m.OnboardingWizard }))
);
const OrgLoginView = lazyWithRetry(() =>
  import('./components/OrgLoginView').then((m) => ({ default: m.OrgLoginView }))
);
const OrgDashboard = lazyWithRetry(() =>
  import('./components/OrgDashboard').then((m) => ({ default: m.OrgDashboard }))
);
const PublicOrgPage = lazyWithRetry(() =>
  import('./components/PublicOrgPage').then((m) => ({ default: m.PublicOrgPage }))
);
const OperatorCrmHub = lazyWithRetry(() =>
  import('./components/OperatorCrmHub').then((m) => ({ default: m.OperatorCrmHub }))
);
const AboutPage = lazyWithRetry(() =>
  import('./components/InfoPages').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazyWithRetry(() =>
  import('./components/InfoPages').then((m) => ({ default: m.ContactPage }))
);
const PricingPage = lazyWithRetry(() =>
  import('./components/InfoPages').then((m) => ({ default: m.PricingPage }))
);
const PrivacyPage = lazyWithRetry(() =>
  import('./components/InfoPages').then((m) => ({ default: m.PrivacyPage }))
);
const MpesaQrPosterTool = lazyWithRetry(() =>
  import('./components/MpesaQrPosterTool').then((m) => ({ default: m.MpesaQrPosterTool }))
);
const PayInstructionsPage = lazyWithRetry(() =>
  import('./components/PayInstructionsPage').then((m) => ({ default: m.PayInstructionsPage }))
);
const GuidesIndexPage = lazyWithRetry(() =>
  import('./components/GuidesPages').then((m) => ({ default: m.GuidesIndexPage }))
);
const GuideArticlePage = lazyWithRetry(() =>
  import('./components/GuidesPages').then((m) => ({ default: m.GuideArticlePage }))
);

const THEME_KEY = 'ft_theme_mode';

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function parseLocationRoute(): AppRoute {
  const hashRaw = window.location.hash.replace(/^#/, '');
  const pathRaw = window.location.pathname || '/';
  const raw = hashRaw && hashRaw !== '/' ? hashRaw : pathRaw;

  if (raw === '/' || raw === '') return { name: 'home' };
  if (raw === '/about') return { name: 'about' };
  if (raw === '/contact') return { name: 'contact' };
  if (raw === '/pricing') return { name: 'pricing' };
  if (raw === '/privacy') return { name: 'privacy' };
  if (raw === '/guides' || raw === '/guides/') return { name: 'guides' };
  if (raw.startsWith('/guides/')) {
    const slug = raw.slice('/guides/'.length).replace(/\/+$/, '');
    if (slug) return { name: 'guide', slug };
  }
  if (raw === '/tools/mpesa-qr-poster') return { name: 'qrTool' };
  if (raw === '/pay') return { name: 'pay', search: window.location.search };
  if (raw === '/simulator') return { name: 'home', section: 'simulator' };
  if (raw === '/journey') return { name: 'home', section: 'journey' };
  if (raw === '/businesses') return { name: 'home', section: 'businesses' };
  if (raw === '/start' || raw === '/onboarding') return { name: 'onboarding' };
  if (raw === '/login') return { name: 'login' };
  if (raw === '/dashboard') return { name: 'dashboard' };
  if (raw === '/operator') return { name: 'operator' };
  if (raw.startsWith('/c/')) {
    try {
      const slug = decodeURIComponent(raw.slice(3).split('/')[0] || '');
      if (slug) return { name: 'publicOrg', slug };
    } catch {
      return { name: 'home' };
    }
  }
  return { name: 'home' };
}

function toPath(route: AppRoute): string {
  switch (route.name) {
    case 'home':
      return route.section ? `/${route.section}` : '/';
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'pricing':
      return '/pricing';
    case 'privacy':
      return '/privacy';
    case 'guides':
      return '/guides';
    case 'guide':
      return `/guides/${encodeURIComponent(route.slug)}`;
    case 'qrTool':
      return '/tools/mpesa-qr-poster';
    case 'pay':
      return `/pay${route.search || ''}`;
    case 'onboarding':
      return '/start';
    case 'login':
      return '/login';
    case 'dashboard':
      return '/dashboard';
    case 'operator':
      return '/operator';
    case 'publicOrg':
      return `/c/${encodeURIComponent(route.slug)}`;
  }
}

function RouteFallback() {
  return (
    <div className="max-w-4xl mx-auto px-5 py-16 space-y-4">
      <div className="h-8 w-56 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      <div className="h-52 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseLocationRoute());
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [publicCoupons, setPublicCoupons] = useState<PublicCouponSummary[]>([]);
  const [currentOrg, setCurrentOrg] = useState<Organization | null>(null);
  const [currentUser, setCurrentUser] = useState<OrgUser | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    fetchPricingSettings()
      .then((res) => {
        setSettings(res.settings);
        setPublicCoupons(res.publicCoupons || []);
      })
      .catch(() => undefined);
  }, [route.name]);

  useEffect(() => {
    const onRouteChange = () => setRoute(parseLocationRoute());
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  useEffect(() => {
    const onPreloadError = (event: Event) => {
      event.preventDefault();
      tryReloadOnceForStaleChunk();
    };
    window.addEventListener('vite:preloadError', onPreloadError);
    return () => window.removeEventListener('vite:preloadError', onPreloadError);
  }, []);

  useEffect(() => {
    if (route.name === 'home' && route.section) {
      const id = route.section;
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
    if (route.name !== 'publicOrg') {
      const metaByRoute: Record<
        string,
        { title: string; desc: string; path: string; robots?: string }
      > = {
        home: {
          title: 'FundTracka – M-Pesa Payment Links & Event Ticketing Kenya',
          desc: 'Create click-and-pay M-Pesa links and sell event tickets with QR door check-in. Money goes straight to your own Till or Paybill. Start your 7-day free trial.',
          path: '/',
        },
        about: {
          title: 'About FundTracka – M-Pesa Payment Links & Event Tickets for Kenya',
          desc: 'Learn how FundTracka turns Kenyan M-Pesa Buy Goods Till and Paybill accounts into shareable click-and-pay links, event tickets, and QR posters.',
          path: '/about',
        },
        contact: {
          title: 'Contact FundTracka – Support & Setup Help',
          desc: 'Contact FundTracka support at support@fundtracka.store for setup help, Till or Paybill connection questions, account deletion, or billing inquiries.',
          path: '/contact',
        },
        pricing: {
          title: 'FundTracka Pricing – 7-Day Free Trial & Simple KES Plans',
          desc: 'Start free for 7 days. Transparent KES plans with Event Pass, Organization, and Business Pro packages, promo coupons, and prepaid service wallet details.',
          path: '/pricing',
        },
        privacy: {
          title: 'Privacy Policy & Data Handling – FundTracka',
          desc: 'Read how FundTracka handles account details, transaction references, optional WhatsApp receipts, security hashing, and deletion requests.',
          path: '/privacy',
        },
        guides: {
          title: 'Guides for M-Pesa QR Payments in Kenya – FundTracka',
          desc: 'Simple step-by-step guides for Kenyan churches, landlords, and groups using M-Pesa QR posters, payment links, and clear tracking.',
          path: '/guides',
        },
        qrTool: {
          title: 'Free M-Pesa QR Poster Generator – FundTracka',
          desc: 'Enter your business name and Till or Paybill number to download a printable M-Pesa QR payment poster. Powered by FundTracka. Not an official Safaricom QR.',
          path: '/tools/mpesa-qr-poster',
        },
        pay: {
          title: 'M-Pesa Payment Instructions – FundTracka',
          desc: 'Step-by-step Lipa na M-Pesa payment instructions. Independent payment guide powered by FundTracka.',
          path: '/pay',
          robots: 'noindex, nofollow',
        },
        onboarding: {
          title: 'Sign Up Free – FundTracka',
          desc: 'Create your free account in seconds, then set up your page and pick a plan inside your dashboard when ready to go live.',
          path: '/start',
          robots: 'noindex, nofollow',
        },
        login: {
          title: 'Workspace Sign In – FundTracka',
          desc: 'Sign in to manage your FundTracka organization workspace.',
          path: '/login',
          robots: 'noindex, nofollow',
        },
        dashboard: {
          title: 'Fund Accountability Dashboard – FundTracka',
          desc: 'Private workspace dashboard.',
          path: '/dashboard',
          robots: 'noindex, nofollow',
        },
        operator: {
          title: 'Operator Console – FundTracka',
          desc: 'Private operator console.',
          path: '/operator',
          robots: 'noindex, nofollow',
        },
      };
      const activeGuide = route.name === 'guide' ? getGuideBySlug(route.slug) : undefined;
      const meta =
        route.name === 'guide'
          ? activeGuide
            ? { title: activeGuide.seoTitle, desc: activeGuide.description, path: activeGuide.path }
            : {
                title: 'Guide Not Found – FundTracka',
                desc: 'Browse FundTracka guides for Kenyan M-Pesa payments.',
                path: '/guides',
                robots: 'noindex, nofollow',
              }
          : metaByRoute[route.name] || metaByRoute.home;
      document.title = meta.title;
      document.querySelector('meta[name="description"]')?.setAttribute('content', meta.desc);
      document.querySelector('meta[property="og:title"]')?.setAttribute('content', meta.title);
      document.querySelector('meta[property="og:description"]')?.setAttribute('content', meta.desc);
      document
        .querySelector('meta[property="og:url"]')
        ?.setAttribute('content', `${window.location.origin}${meta.path}`);
      document
        .querySelector('meta[name="robots"]')
        ?.setAttribute('content', meta.robots || 'index, follow, max-image-preview:large, max-snippet:-1');
      document
        .querySelector('link[rel="canonical"]')
        ?.setAttribute('href', `${window.location.origin}${meta.path}`);
    }
  }, [route]);

  const navigate = useCallback((next: AppRoute) => {
    const target = toPath(next);
    if (window.location.pathname !== target || window.location.hash) {
      window.history.pushState(null, '', target);
    }
    setRoute(next);
    if (next.name === 'home' && next.section) {
      const id = next.section;
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleSignedIn = (org: Organization, user: OrgUser) => {
    setCurrentOrg(org);
    setCurrentUser(user);
  };

  const handleSignedOut = () => {
    setOrgToken(null);
    setCurrentOrg(null);
    setCurrentUser(null);
    navigate({ name: 'home' });
  };

  const renderView = () => {
    if (route.name === 'about') {
      return <AboutPage settings={settings} onNavigate={navigate} />;
    }
    if (route.name === 'contact') {
      return <ContactPage settings={settings} onNavigate={navigate} />;
    }
    if (route.name === 'pricing') {
      return <PricingPage settings={settings} publicCoupons={publicCoupons} onNavigate={navigate} />;
    }
    if (route.name === 'privacy') {
      return <PrivacyPage settings={settings} onNavigate={navigate} />;
    }
    if (route.name === 'guides') {
      return <GuidesIndexPage settings={settings} onNavigate={navigate} />;
    }
    if (route.name === 'guide') {
      return <GuideArticlePage slug={route.slug} settings={settings} onNavigate={navigate} />;
    }
    if (route.name === 'qrTool') {
      return <MpesaQrPosterTool settings={settings} onNavigate={navigate} />;
    }
    if (route.name === 'pay') {
      return <PayInstructionsPage search={route.search} settings={settings} onNavigate={navigate} />;
    }
    if (route.name === 'onboarding') {
      return <OnboardingWizard settings={settings} onRegistered={handleSignedIn} onNavigate={navigate} />;
    }
    if (route.name === 'login') {
      return <OrgLoginView onSignedIn={handleSignedIn} onNavigate={navigate} />;
    }
    if (route.name === 'dashboard') {
      if (!currentUser || !currentOrg) {
        return <OrgLoginView onSignedIn={handleSignedIn} onNavigate={navigate} />;
      }
      return (
        <OrgDashboard
          currentUser={currentUser}
          onSignedOut={handleSignedOut}
          onNavigate={navigate}
        />
      );
    }
    if (route.name === 'operator') {
      return <OperatorCrmHub />;
    }
    if (route.name === 'publicOrg') {
      return <PublicOrgPage slug={route.slug} onNavigate={navigate} />;
    }
    return <LandingPage settings={settings} publicCoupons={publicCoupons} onNavigate={navigate} />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FC] text-[#0B1026] dark:bg-[#070B19] dark:text-[#F1F5F9] transition-colors overflow-x-clip">
      <JourneyProgressBar resetKey={route.name === 'publicOrg' ? `org-${route.slug}` : route.name} />
      <TopBar
        route={route}
        isSignedIn={Boolean(currentUser && currentOrg)}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
      />
      <div
        key={route.name === 'publicOrg' ? `org-${route.slug}` : route.name}
        className="flex-1 pt-3 ft-snap-view"
      >
        <RouteErrorBoundary key={route.name === 'publicOrg' ? `org-${route.slug}` : route.name}>
          <Suspense fallback={<RouteFallback />}>{renderView()}</Suspense>
        </RouteErrorBoundary>
      </div>
    </div>
  );
}
