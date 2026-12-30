import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Church,
  Copy,
  Eye,
  GraduationCap,
  HeartPulse,
  Lock,
  MapPin,
  MessageCircle,
  QrCode,
  Receipt,
  RotateCcw,
  ScanLine,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Tag,
  Ticket,
  Users,
} from 'lucide-react';
import { fetchPublicEvents } from '../services/api';
import type {
  PlatformSettings,
  PublicCouponSummary,
  PublicEventListing,
} from '../types/fundtracka';
import { formatKes } from '../utils/fees';
import { useRevealSnap } from '../utils/useRevealSnap';
import { resolveSiteContent } from '../utils/siteContent';
import { SiteFooter } from './SiteFooter';
import { QrCodeGraphic } from './QrCodePoster';
import type { AppRoute } from './TopBar';

interface LandingPageProps {
  settings: PlatformSettings | null;
  publicCoupons?: PublicCouponSummary[];
  onNavigate: (route: AppRoute) => void;
}

interface SimPreset {
  id: string;
  label: string;
  orgName: string;
  title: string;
  category: string;
  destination: string;
  image: string;
  ticketCapacity?: number;
  ticketsSoldStart?: number;
  quickAmounts: number[];
  defaultAmount: number;
  unitLabel: string;
  unitPlaceholder: string;
  defaultUnit: string;
  accentClass: string;
}

const SIM_PRESETS: SimPreset[] = [
  {
    id: 'church',
    label: 'Church',
    orgName: 'Grace Chapel Karen',
    title: 'Sanctuary Offering & Building',
    category: 'Building Fund',
    destination: 'Paybill 522533 · Acct ROOF',
    image: '/images/church-project.jpg',
    quickAmounts: [500, 1000, 2500, 5000],
    defaultAmount: 1000,
    unitLabel: 'Note / Group',
    unitPlaceholder: 'e.g. Choir / Family',
    defaultUnit: 'Sunday Thanksgiving',
    accentClass: 'from-[#2563EB] to-[#0D9488]',
  },
  {
    id: 'shop',
    label: 'Retail Shop',
    orgName: 'Malaika Apparel Studio',
    title: 'Linen Collection Pre-Order',
    category: 'Boutique Order',
    destination: 'Till 884210 · Buy Goods',
    image: '/images/hero-qr.jpg',
    quickAmounts: [1200, 2500, 4000, 6500],
    defaultAmount: 2500,
    unitLabel: 'Item / Size',
    unitPlaceholder: 'e.g. Cream Set · M',
    defaultUnit: 'Olive Midi Dress · M',
    accentClass: 'from-[#0D9488] to-[#2563EB]',
  },
  {
    id: 'landlord',
    label: 'Landlord',
    orgName: 'Acacia Court Apartments',
    title: 'Monthly Rent & Water',
    category: 'Tenant Portal',
    destination: 'Paybill 400222 · Acct RENT',
    image: '/images/landlord-apartments.jpg',
    quickAmounts: [12000, 18000, 25000, 32000],
    defaultAmount: 18000,
    unitLabel: 'Unit / House No.',
    unitPlaceholder: 'e.g. Apt B4',
    defaultUnit: 'Apt B4',
    accentClass: 'from-[#1D4ED8] to-[#0891B2]',
  },
  {
    id: 'event',
    label: 'Event',
    orgName: 'Nairobi Impact Gala',
    title: 'VIP & Regular QR Tickets',
    category: 'Annual Summit',
    destination: 'Till 719402 · Buy Goods',
    image: '/images/event-gathering.jpg',
    ticketCapacity: 200,
    ticketsSoldStart: 86,
    quickAmounts: [800, 1500, 3000, 5000],
    defaultAmount: 1500,
    unitLabel: 'Guest Pass',
    unitPlaceholder: 'e.g. Regular x1',
    defaultUnit: 'Regular Pass · Seat B',
    accentClass: 'from-[#4F46E5] to-[#2563EB]',
  },
  {
    id: 'freelance',
    label: 'Freelance',
    orgName: 'Kora Creative Lab',
    title: 'Brand Identity Invoice #042',
    category: 'Client Deposit',
    destination: 'Till 605318 · Buy Goods',
    image: '/images/hero-qr.jpg',
    quickAmounts: [5000, 15000, 25000, 35000],
    defaultAmount: 15000,
    unitLabel: 'Invoice Ref',
    unitPlaceholder: 'e.g. Deposit 50%',
    defaultUnit: '50% Project Deposit',
    accentClass: 'from-[#0F766E] to-[#2563EB]',
  },
];

const BUSINESS_TYPES = [
  { icon: Scissors, title: 'Bookings & Deposits', tag: 'Examples: Salons, clinics, coaches, studios' },
  { icon: ShoppingBag, title: 'Products & Counter Orders', tag: 'Examples: Retail shops, boutiques, pharmacies, eateries' },
  { icon: Building2, title: 'Rent & Unit Collections', tag: 'Examples: Apartments, estates, hostels, stalls' },
  { icon: Church, title: 'Offerings, Tithes & Drives', tag: 'Examples: Churches, ministries, community funds' },
  { icon: Calendar, title: 'Event Tickets & Passes', tag: 'Examples: Concerts, galas, conferences, workshops' },
  { icon: GraduationCap, title: 'School Fees & Group Funds', tag: 'Examples: Schools, colleges, chamas, clubs' },
  { icon: Briefcase, title: 'Invoices & Retainers', tag: 'Examples: Freelancers, agencies, contractors' },
  { icon: HeartPulse, title: 'Memberships & Subscriptions', tag: 'Examples: Gyms, associations, welfare groups' },
];

type SimPhase = 'checkout' | 'stk' | 'done';

export function LandingPage({ settings, publicCoupons = [], onNavigate }: LandingPageProps) {
  const siteContent = resolveSiteContent(settings?.siteContent);
  const simImageByPreset: Record<string, string> = {
    church: siteContent.simChurchImageUrl,
    shop: siteContent.simShopImageUrl,
    landlord: siteContent.simLandlordImageUrl,
    event: siteContent.simEventImageUrl,
    freelance: siteContent.simFreelanceImageUrl,
  };
  const simPresets = SIM_PRESETS.map((p) => ({
    ...p,
    image: simImageByPreset[p.id] || p.image,
  }));

  // Live Simulator state
  const [presetId, setPresetId] = useState<string>('event');
  const preset = simPresets.find((p) => p.id === presetId) ?? simPresets[0];
  const [simAmount, setSimAmount] = useState<number>(preset.defaultAmount);
  const [simPhone, setSimPhone] = useState<string>('0712 345 678');
  const [simUnit, setSimUnit] = useState<string>(preset.defaultUnit);
  const [simPhase, setSimPhase] = useState<SimPhase>('checkout');
  const [simPinCount, setSimPinCount] = useState<number>(0);
  const [simTicketsBought, setSimTicketsBought] = useState<number>(0);
  const [simReceipt, setSimReceipt] = useState<string>('');
  const [simScanState, setSimScanState] = useState<'unscanned' | 'admitted' | 'blocked'>('unscanned');
  const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);

  // Public Upcoming Listed Events
  const [listedEvents, setListedEvents] = useState<PublicEventListing[]>([]);
  const mainRef = useRef<HTMLElement | null>(null);
  useRevealSnap(mainRef, [listedEvents.length]);

  useEffect(() => {
    fetchPublicEvents()
      .then((res) => {
        setListedEvents(res.events || []);
      })
      .catch(() => undefined);
  }, []);

  // Interactive Leader Permissions Preview State
  const [permReadOnly, setPermReadOnly] = useState<boolean>(true);
  const [permExpenses, setPermExpenses] = useState<boolean>(false);
  const [permReports, setPermReports] = useState<boolean>(true);
  const [permCampaigns, setPermCampaigns] = useState<boolean>(false);

  // Billing Cycle Toggle (Monthly vs Annual — Save 20%)
  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly');

  const selectPreset = (next: SimPreset) => {
    setPresetId(next.id);
    setSimAmount(next.defaultAmount);
    setSimUnit(next.defaultUnit);
    setSimPhase('checkout');
    setSimPinCount(0);
    setSimTicketsBought(0);
    setSimScanState('unscanned');
  };

  const triggerSimStk = () => {
    if (simAmount < 10) return;
    setSimPinCount(0);
    setSimScanState('unscanned');
    setSimPhase('stk');
  };

  useEffect(() => {
    if (simPhase !== 'stk') return;
    const timers: number[] = [];
    [1, 2, 3, 4].forEach((n) => {
      timers.push(window.setTimeout(() => setSimPinCount(n), n * 360));
    });
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [simPhase]);

  const confirmSimPayment = () => {
    const code = `SL${Math.floor(10 + Math.random() * 89)}FT${Math.floor(1000 + Math.random() * 8999)}`;
    setSimReceipt(code);
    if (preset.ticketCapacity) {
      setSimTicketsBought((prev) => prev + 1);
    }
    setSimScanState('unscanned');
    setSimPhase('done');
  };

  const handleSimDoorScan = () => {
    setSimScanState((prev) => (prev === 'unscanned' ? 'admitted' : 'blocked'));
  };

  const resetSim = () => {
    setSimPhase('checkout');
    setSimPinCount(0);
    setSimScanState('unscanned');
  };

  const simCapacity = preset.ticketCapacity || 0;
  const simSold = (preset.ticketsSoldStart || 0) + simTicketsBought;
  const simSeatsLeft = simCapacity > 0 ? Math.max(0, simCapacity - simSold) : 0;
  const simSeatsPct = simCapacity > 0 ? Math.min(100, Math.round((simSeatsLeft / simCapacity) * 100)) : 0;

  const eventPrice = settings?.eventPlanKes ?? 800;
  const orgMonthly = settings?.monthlyPlanKes ?? 1200;
  const bizMonthly = settings?.businessPlanKes ?? 2900;
  const trialEnabled = settings?.trialEnabled !== false;
  const trialDays = settings?.trialDays ?? 7;
  const promoBannerEnabled = settings?.promoBannerEnabled !== false;
  const featuredCouponCode =
    settings?.promoBannerCouponCode?.trim() || publicCoupons[0]?.code || '';
  const featuredCoupon = publicCoupons.find((c) => c.code === featuredCouponCode) || publicCoupons[0];

  const handleCopyCoupon = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => undefined);
    setCopiedCoupon(code);
    window.setTimeout(() => setCopiedCoupon((cur) => (cur === code ? null : cur)), 1800);
  };

  const orgDisplayPrice = billing === 'annual' ? Math.round(orgMonthly * 0.8) : orgMonthly;
  const bizDisplayPrice = billing === 'annual' ? Math.round(bizMonthly * 0.8) : bizMonthly;

  const jumpTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <main ref={mainRef} className="overflow-x-clip">
      {promoBannerEnabled && (trialEnabled || featuredCoupon || publicCoupons.length > 0) && (
        <div className="bg-[#0B1026] text-white border-b border-white/10">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Tag className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0" />
              <span className="text-slate-100 font-medium break-words">
                {settings?.promoBannerText ||
                  `${trialDays}-day free launch trial when you connect your Till or Paybill.`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {featuredCouponCode && (
                <button
                  type="button"
                  onClick={() => handleCopyCoupon(featuredCouponCode)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 font-mono-num font-bold text-[#2DD4BF] cursor-pointer"
                >
                  <span>{featuredCouponCode}</span>
                  {featuredCoupon?.discountType === 'percent' && (
                    <span className="text-[10px] font-sans text-white/80">
                      ({featuredCoupon.value}% off)
                    </span>
                  )}
                  {copiedCoupon === featuredCouponCode ? (
                    <Check className="w-3 h-3 text-white" />
                  ) : (
                    <Copy className="w-3 h-3 text-white/80" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate({ name: 'onboarding' })}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold cursor-pointer"
              >
                {settings?.promoBannerCta || `Start ${trialDays}-day trial`}
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. HERO — Clean Visual Opening (Zero Tracked-Money Claim) */}
      <section className="relative pt-10 pb-16 sm:pt-14 sm:pb-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-24 h-[520px] ft-grid-bg [mask-image:radial-gradient(ellipse_70%_70%_at_50%_20%,black,transparent)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-[4%] w-[420px] h-[420px] rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.14)_0%,transparent_68%)] dark:bg-[radial-gradient(circle,rgba(59,130,246,0.2)_0%,transparent_68%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-12 left-[2%] w-[360px] h-[360px] rounded-full bg-[radial-gradient(circle,rgba(13,148,136,0.13)_0%,transparent_68%)] dark:bg-[radial-gradient(circle,rgba(45,212,191,0.14)_0%,transparent_68%)]"
        />

        <div className="relative max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Copy Column */}
          <div className="lg:col-span-6 animate-ft-rise">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700/80 shadow-xs mb-6">
              <ShieldCheck className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
              <span className="text-xs font-semibold text-[#0B1026] dark:text-slate-100">
                {siteContent.heroBadge}
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.06] text-[#0B1026] dark:text-white">
              {siteContent.heroTitle}{' '}
              <span className="bg-gradient-to-r from-[#2563EB] to-[#0D9488] dark:from-[#3B82F6] dark:to-[#2DD4BF] bg-clip-text text-transparent">
                {siteContent.heroHighlight}
              </span>
            </h1>

            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {siteContent.heroSubtitle}
            </p>

            {/* Primary CTAs */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate({ name: 'onboarding' })}
                className="ft-tap inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-sm font-semibold shadow-lg shadow-blue-600/25 cursor-pointer"
              >
                {siteContent.heroCtaPrimary}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => jumpTo('simulator')}
                className="ft-tap inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white dark:bg-[#0F1629] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white text-sm font-semibold cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
                {siteContent.heroCtaSecondary}
              </button>
            </div>
            <p className="mt-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              7-day free trial when you connect your Till or Paybill. Free WhatsApp launch updates included.
            </p>

            {/* 3 Scannable Trust Chips */}
            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#2563EB] dark:text-[#3B82F6]" />
                Instant printable QR poster
              </span>
              <span className="inline-flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
                Email OTP verified signup
              </span>
              <span className="inline-flex items-center gap-2">
                <Users className="w-4 h-4 text-[#2563EB] dark:text-[#3B82F6]" />
                Leader-controlled roles
              </span>
            </div>
          </div>

          {/* Right Visual Collage Column */}
          <div className="lg:col-span-6 relative animate-ft-rise ft-stagger-2">
            <div className="relative rounded-3xl overflow-hidden border border-slate-200/80 dark:border-slate-700/70 shadow-2xl shadow-slate-900/10 dark:shadow-black/50 bg-white dark:bg-[#0F1629]">
              <img
                src={siteContent.heroImageUrl}
                alt="Customer scanning a FundTracka QR code poster to pay directly via M-Pesa"
                loading="eager"
                decoding="async"
                className="w-full h-[300px] sm:h-[410px] object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1026]/80 via-[#0B1026]/20 to-transparent" />

              {/* Bottom Embedded Mini Goal Card */}
              <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-5 sm:right-5 rounded-2xl bg-white/95 dark:bg-[#0F1629]/95 backdrop-blur-md p-4 border border-white/60 dark:border-slate-700/80 shadow-xl">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                      Event Tickets &amp; M-Pesa Links
                    </div>
                    <div className="font-display text-sm sm:text-base font-bold text-[#0B1026] dark:text-white truncate">
                      {siteContent.heroCardTitle}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#0D9488]/12 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] font-mono-num text-xs font-semibold shrink-0">
                    {siteContent.heroCardBadge}
                  </span>
                </div>
                <div className="mt-3 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden ft-shimmer-track">
                  <div className="h-full w-[78%] rounded-full bg-gradient-to-r from-[#2563EB] to-[#0D9488] animate-ft-bar-grow" />
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[11px] sm:text-xs font-mono-num text-slate-600 dark:text-slate-300">
                  <span>Instant M-Pesa Proof</span>
                  <span>Live Expenses</span>
                </div>
              </div>
            </div>

            {/* Floating Notification Pill (Top-Right) */}
            <div className="hidden sm:flex items-center gap-2.5 absolute -top-4 -right-3 rounded-2xl bg-white dark:bg-[#0F1629] px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 shadow-lg animate-ft-float">
              <span className="w-8 h-8 rounded-xl bg-[#0D9488]/12 dark:bg-[#2DD4BF]/15 text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </span>
              <div className="leading-tight">
                <div className="text-xs font-bold text-[#0B1026] dark:text-white">
                  Instant Payment Proof
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  WhatsApp receipt toggle
                </div>
              </div>
            </div>

            {/* Floating Access Chip (Mid-Left) */}
            <div className="hidden sm:flex items-center gap-2 absolute top-14 -left-5 rounded-2xl bg-[#0B1026] dark:bg-[#1E293B] text-white px-3.5 py-2.5 border border-white/10 shadow-xl animate-ft-float-slow">
              <Lock className="w-4 h-4 text-[#2DD4BF]" />
              <div className="leading-tight">
                <div className="text-xs font-semibold">Treasurer: Read-Only</div>
                <div className="text-[11px] text-slate-300">Set by Owner</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. VISUAL 3-STEP JOURNEY */}
      <section
        id="journey"
        className="py-16 sm:py-20 bg-white dark:bg-[#0B1122] border-y border-slate-200/70 dark:border-slate-800/80 transition-colors"
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div data-reveal="up" className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-block text-xs font-bold uppercase tracking-[0.14em] text-[#2563EB] dark:text-[#3B82F6] mb-2">
              Your 3-Step Journey
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1026] dark:text-white">
              From sign-up to live payments in minutes
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
            <div
              aria-hidden="true"
              className="hidden md:block pointer-events-none absolute top-[116px] left-[calc(33.333%-18px)] w-[36px] h-[3px] rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden z-10"
            >
              <span className="block w-1/3 h-full rounded-full bg-[#2563EB] animate-ft-packet" />
            </div>
            <div
              aria-hidden="true"
              className="hidden md:block pointer-events-none absolute top-[116px] left-[calc(66.666%-18px)] w-[36px] h-[3px] rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden z-10"
            >
              <span className="block w-1/3 h-full rounded-full bg-[#0D9488] animate-ft-packet ft-stagger-4" />
            </div>

            <div data-reveal="card" data-reveal-delay="1" className="ft-snap-card group rounded-3xl p-6 bg-[#F7F8FC] dark:bg-[#0F1629] border border-slate-200/80 dark:border-slate-800 hover:border-[#2563EB]/40 dark:hover:border-[#3B82F6]/50">
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono-num text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#2563EB]/10 dark:bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA]">
                  STEP 01
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">~60 sec</span>
              </div>
              <div className="h-36 rounded-2xl bg-white dark:bg-[#090E1D] border border-slate-200/70 dark:border-slate-800 flex items-center justify-center p-4 mb-5">
                <svg viewBox="0 0 220 110" className="w-full h-full" aria-hidden="true">
                  <rect x="14" y="22" width="76" height="66" rx="12" fill="#2563EB" fillOpacity="0.12" stroke="#2563EB" strokeWidth="1.8" />
                  <rect x="24" y="36" width="38" height="8" rx="4" fill="#2563EB" />
                  <rect x="24" y="51" width="56" height="6" rx="3" fill="#64748B" fillOpacity="0.45" />
                  <rect x="24" y="63" width="44" height="6" rx="3" fill="#64748B" fillOpacity="0.3" />
                  <path d="M96 55H124" stroke="#0D9488" strokeWidth="2.5" strokeDasharray="4 4" strokeLinecap="round" />
                  <circle cx="110" cy="55" r="7" fill="#0D9488" />
                  <path d="M107 55L109.2 57.2L113.5 52.8" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <rect x="130" y="18" width="76" height="74" rx="12" fill="#0D9488" fillOpacity="0.12" stroke="#0D9488" strokeWidth="1.8" />
                  <path d="M168 33L182 40V54C182 64 176 72 168 76C160 72 154 64 154 54V40L168 33Z" fill="#0D9488" fillOpacity="0.25" stroke="#0D9488" strokeWidth="1.8" />
                  <path d="M162 54L166 58L174 49" stroke="#0D9488" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h3 className="font-display text-xl font-bold text-[#0B1026] dark:text-white">
                Connect Your Till or Paybill
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Create your account and link your Safaricom Till or Paybill using the guided wizard to start your 7-day free trial.
              </p>
            </div>

            <div data-reveal="card" data-reveal-delay="2" className="ft-snap-card group rounded-3xl p-6 bg-[#F7F8FC] dark:bg-[#0F1629] border border-slate-200/80 dark:border-slate-800 hover:border-[#2563EB]/40 dark:hover:border-[#3B82F6]/50">
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono-num text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#0D9488]/12 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF]">
                  STEP 02
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">1 click</span>
              </div>
              <div className="h-36 rounded-2xl bg-white dark:bg-[#090E1D] border border-slate-200/70 dark:border-slate-800 flex items-center justify-center p-4 mb-5">
                <svg viewBox="0 0 220 110" className="w-full h-full" aria-hidden="true">
                  <rect x="26" y="14" width="90" height="82" rx="12" fill="#2563EB" fillOpacity="0.1" stroke="#2563EB" strokeWidth="1.8" />
                  <rect x="38" y="26" width="66" height="30" rx="6" fill="url(#step2CardGrad)" />
                  <rect x="38" y="64" width="44" height="7" rx="3.5" fill="#0B1026" fillOpacity="0.6" />
                  <rect x="38" y="76" width="66" height="10" rx="5" fill="#2563EB" />
                  <rect x="132" y="22" width="66" height="66" rx="12" fill="white" stroke="#0D9488" strokeWidth="2" />
                  <rect x="142" y="32" width="16" height="16" rx="3" fill="#0B1026" />
                  <rect x="145" y="35" width="10" height="10" rx="1.5" fill="white" />
                  <rect x="148" y="38" width="4" height="4" fill="#0B1026" />
                  <rect x="172" y="32" width="16" height="16" rx="3" fill="#0B1026" />
                  <rect x="175" y="35" width="10" height="10" rx="1.5" fill="white" />
                  <rect x="178" y="38" width="4" height="4" fill="#0B1026" />
                  <rect x="142" y="62" width="16" height="16" rx="3" fill="#0B1026" />
                  <rect x="164" y="56" width="6" height="6" rx="1" fill="#0D9488" />
                  <rect x="174" y="56" width="14" height="6" rx="1" fill="#2563EB" />
                  <rect x="166" y="66" width="10" height="12" rx="1" fill="#0D9488" />
                  <rect x="180" y="66" width="8" height="12" rx="1" fill="#0B1026" />
                  <defs>
                    <linearGradient id="step2CardGrad" x1="38" y1="26" x2="104" y2="56" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#2563EB" />
                      <stop offset="1" stopColor="#0D9488" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
              <h3 className="font-display text-xl font-bold text-[#0B1026] dark:text-white">
                Share Link &amp; QR Poster
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Add items with auto-compressed photos. Share via WhatsApp or print for your counter.
              </p>
            </div>

            <div data-reveal="card" data-reveal-delay="3" className="ft-snap-card group rounded-3xl p-6 bg-[#F7F8FC] dark:bg-[#0F1629] border border-slate-200/80 dark:border-slate-800 hover:border-[#2563EB]/40 dark:hover:border-[#3B82F6]/50">
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono-num text-xs font-semibold px-2.5 py-1 rounded-lg bg-indigo-500/12 dark:bg-indigo-400/15 text-indigo-600 dark:text-indigo-300">
                  STEP 03
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Real-time</span>
              </div>
              <div className="h-36 rounded-2xl bg-white dark:bg-[#090E1D] border border-slate-200/70 dark:border-slate-800 flex items-center justify-center p-4 mb-5">
                <svg viewBox="0 0 220 110" className="w-full h-full" aria-hidden="true">
                  <rect x="20" y="16" width="180" height="78" rx="12" fill="#2563EB" fillOpacity="0.08" stroke="#2563EB" strokeOpacity="0.35" strokeWidth="1.5" />
                  <rect x="36" y="34" width="110" height="10" rx="5" fill="#2563EB" fillOpacity="0.2" />
                  <rect x="36" y="34" width="84" height="10" rx="5" fill="#2563EB" />
                  <rect x="36" y="54" width="110" height="10" rx="5" fill="#0D9488" fillOpacity="0.2" />
                  <rect x="36" y="54" width="38" height="10" rx="5" fill="#F59E0B" />
                  <rect x="36" y="74" width="70" height="6" rx="3" fill="#64748B" fillOpacity="0.35" />
                  <circle cx="170" cy="48" r="16" fill="#0D9488" />
                  <path d="M163 48L168 53L177 43" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <rect x="155" y="72" width="30" height="8" rx="4" fill="#0D9488" fillOpacity="0.3" />
                </svg>
              </div>
              <h3 className="font-display text-xl font-bold text-[#0B1026] dark:text-white">
                Track Goals &amp; Expenses
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Watch every goal fill up live, log expenses, and set read-only or editor access.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. LIVE INTERACTIVE PAYMENT PAGE SIMULATOR */}
      <section id="simulator" className="py-16 sm:py-24 relative">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div data-reveal="left" className="lg:col-span-6">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] dark:text-[#2DD4BF] mb-2">
                <Smartphone className="w-3.5 h-3.5" />
                Click-and-pay checkout preview
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1026] dark:text-white">
                One link where customers click and pay
              </h2>
              <p className="mt-3 text-slate-600 dark:text-slate-300 max-w-lg">
                Pick any business below and test an M-Pesa prompt inside the phone. See how your
                event tickets, branded receipts, and QR door passes work without fake M-Pesa screenshots.
              </p>
              <div className="mt-5 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 h-36 max-w-md bg-slate-100 dark:bg-slate-800">
                <img
                  src={siteContent.qrShowcaseImageUrl}
                  alt="Shareable M-Pesa payment link and printable QR counter poster"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="mt-6 flex flex-wrap gap-2">
                {simPresets.map((item) => {
                  const active = item.id === preset.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectPreset(item)}
                      className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#2563EB] dark:bg-[#3B82F6] text-white shadow-md shadow-blue-600/25'
                          : 'bg-white dark:bg-[#0F1629] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB]/50'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-2xl p-4 bg-white dark:bg-[#0F1629] border border-slate-200/80 dark:border-slate-800 flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#2563EB]/10 dark:bg-[#3B82F6]/15 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                    <Receipt className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-[#0B1026] dark:text-white">
                      Instant Verification
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      No screenshots or fake SMS checks
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl p-4 bg-white dark:bg-[#0F1629] border border-slate-200/80 dark:border-slate-800 flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#0D9488]/12 dark:bg-[#2DD4BF]/15 text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-[#0B1026] dark:text-white">
                      Optional WhatsApp Alerts
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Switch on or off anytime inside dashboard
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'publicOrg', slug: 'grace-chapel-karen' })}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Or open a full live organization page
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div data-reveal="right" data-reveal-delay="1" className="lg:col-span-6 flex justify-center">
              <div className="w-full max-w-[360px] rounded-[38px] p-2.5 bg-[#0B1026] dark:bg-[#1E293B] shadow-[0_30px_70px_-20px_rgba(11,16,38,0.45)] dark:shadow-[0_30px_70px_-20px_rgba(0,0,0,0.8)] border border-slate-700/60">
                <div className="rounded-[30px] overflow-hidden bg-[#F7F8FC] dark:bg-[#0B1122] min-h-[545px] flex flex-col">
                  <div className="px-5 pt-3 pb-2 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-white dark:bg-[#0F1629]">
                    <span className="font-mono-num">9:41</span>
                    <div className="w-16 h-4 rounded-full bg-[#0B1026] dark:bg-black/80" />
                    <span className="font-mono-num">5G</span>
                  </div>

                  <div className="relative h-28 overflow-hidden">
                    <img
                      src={preset.image}
                      alt={preset.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                    <div className={`absolute inset-0 bg-gradient-to-tr ${preset.accentClass} opacity-80`} />
                    <div className="absolute inset-0 p-4 flex flex-col justify-end text-white">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-white/85">
                        {preset.orgName} · {preset.category}
                      </span>
                      <div className="font-display text-lg font-bold leading-tight">
                        {preset.title}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-white dark:bg-[#0F1629] border-b border-slate-200/80 dark:border-slate-800">
                    {simCapacity > 0 ? (
                      <>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-mono-num font-semibold text-[#0B1026] dark:text-white">
                            {simSeatsLeft} of {simCapacity} passes left
                          </span>
                          <span className="font-mono-num text-[#0D9488] dark:text-[#2DD4BF] font-semibold">
                            {simSold} sold
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#0D9488] transition-all duration-700 ease-out"
                            style={{ width: `${simSeatsPct}%` }}
                          />
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#0B1026] dark:text-white">
                          Private direct M-Pesa checkout
                        </span>
                        <span className="font-mono-num text-[11px] font-semibold text-[#0D9488] dark:text-[#2DD4BF] shrink-0">
                          Totals hidden
                        </span>
                      </div>
                    )}
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 truncate">
                        <ShieldCheck className="w-3 h-3 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                        <span className="truncate">{preset.destination}</span>
                      </span>
                      <span className="text-[#0D9488] dark:text-[#2DD4BF] font-semibold shrink-0 ml-2">Direct</span>
                    </div>
                  </div>

                  <div className="flex-1 p-4 flex flex-col justify-between">
                    {simPhase === 'checkout' && (
                      <div className="space-y-3.5 animate-ft-fade">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                            Pick or enter amount (KES)
                          </label>
                          <div className="grid grid-cols-4 gap-1.5 mb-2">
                            {preset.quickAmounts.map((amt) => (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => setSimAmount(amt)}
                                className={`py-1.5 rounded-lg font-mono-num text-[11px] font-semibold transition-colors cursor-pointer ${
                                  simAmount === amt
                                    ? 'bg-[#2563EB] text-white'
                                    : 'bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {amt >= 1000 ? `${amt / 1000}k` : amt}
                              </button>
                            ))}
                          </div>
                          <input
                            type="number"
                            min={10}
                            value={simAmount}
                            onChange={(e) => setSimAmount(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-sm font-mono-num font-semibold text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {preset.unitLabel}
                          </label>
                          {preset.id === 'landlord' && (
                            <div className="flex flex-wrap gap-1 mb-1.5">
                              {['A-101', 'A-102', 'Apt B4', 'C-301'].map((u) => (
                                <button
                                  key={u}
                                  type="button"
                                  onClick={() => setSimUnit(u)}
                                  className={`px-2 py-0.5 rounded-md font-mono-num text-[10px] font-semibold cursor-pointer ${
                                    simUnit === u
                                      ? 'bg-[#2563EB] text-white'
                                      : 'bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {u}
                                </button>
                              ))}
                            </div>
                          )}
                          <input
                            type="text"
                            value={simUnit}
                            placeholder={preset.unitPlaceholder}
                            onChange={(e) => setSimUnit(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-xs text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            M-Pesa Phone Number
                          </label>
                          <input
                            type="tel"
                            value={simPhone}
                            onChange={(e) => setSimPhone(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-xs font-mono-num text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={triggerSimStk}
                          className="w-full py-3 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-bold shadow-md shadow-teal-600/20 transition-all cursor-pointer flex items-center justify-center gap-2"
                        >
                          <Smartphone className="w-4 h-4" />
                          Pay {formatKes(simAmount)} (Simulate)
                        </button>
                      </div>
                    )}

                    {simPhase === 'stk' && (
                      <div className="my-auto animate-ft-slide-up">
                        <div className="rounded-2xl bg-[#0B1026] text-white p-5 border border-slate-700 shadow-2xl">
                          <div className="text-[10px] font-bold uppercase tracking-widest text-[#2DD4BF] mb-2">
                            M-Pesa Prompt
                          </div>
                          <p className="text-xs text-slate-200 leading-relaxed">
                            Pay <span className="font-mono-num font-bold text-white">{formatKes(simAmount)}</span> to{' '}
                            <span className="font-semibold text-white">{preset.orgName}</span> ({preset.destination}).
                          </p>
                          <div className="mt-4">
                            <div className="text-[10px] text-slate-400 mb-2">Enter M-Pesa PIN</div>
                            <div className="flex items-center justify-center gap-3 py-2.5 rounded-xl bg-white/10">
                              {[0, 1, 2, 3].map((idx) => (
                                <span
                                  key={idx}
                                  className={`w-3 h-3 rounded-full transition-all duration-200 ${
                                    idx < simPinCount ? 'bg-[#2DD4BF] scale-110' : 'bg-white/25'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          <div className="mt-4 flex gap-2">
                            <button
                              type="button"
                              onClick={resetSim}
                              className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={confirmSimPayment}
                              className="flex-1 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
                            >
                              {simPinCount >= 4 ? 'Confirm OK' : 'Sending...'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {simPhase === 'done' && (
                      <div className="my-auto space-y-2.5 animate-ft-fade">
                        {/* Branded Simulator Receipt Header with Picture & Org Name */}
                        <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 shadow-xs">
                          <div className="relative h-20 w-full overflow-hidden bg-[#0B1026]">
                            <img
                              src={preset.image}
                              alt={preset.title}
                              className="h-full w-full object-cover opacity-75"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#070B19]/95 via-[#070B19]/55 to-transparent" />
                            <div className="absolute inset-x-3 top-2 flex items-center justify-between gap-2 text-[9px] font-bold">
                              <span className="text-blue-200 truncate">{preset.orgName}</span>
                              <span className="inline-flex items-center gap-1 text-[#2DD4BF] shrink-0">
                                <CheckCircle2 className="w-3 h-3 animate-ft-check" />
                                {preset.id === 'event' ? 'QR Pass' : 'Verified'}
                              </span>
                            </div>
                            <div className="absolute inset-x-3 bottom-2">
                              <div className="font-display text-xs font-bold text-white leading-tight truncate">
                                {preset.title}
                              </div>
                              <div className="text-[9px] text-white/75 truncate">
                                {preset.category} · {simUnit}
                              </div>
                            </div>
                          </div>

                          <div className="p-2.5 space-y-2">
                            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-dashed border-slate-200 dark:border-slate-700">
                              <span className="font-mono-num text-sm font-bold text-[#0D9488] dark:text-[#2DD4BF]">
                                {formatKes(simAmount)}
                              </span>
                              <span className="font-mono-num text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                Ref {simReceipt}
                              </span>
                            </div>

                            {preset.id === 'event' ? (
                              <div className="text-center space-y-1.5">
                                <div className="flex items-center justify-between text-[9px] font-bold">
                                  <span className="font-mono-num text-[#2563EB] dark:text-[#60A5FA]">
                                    TKT-{simReceipt.slice(-6) || 'SIM88'}
                                  </span>
                                  <span className="text-[#0D9488] dark:text-[#2DD4BF]">SINGLE-USE QR</span>
                                </div>
                                <div className="flex justify-center">
                                  <QrCodeGraphic value={`FTK-${simReceipt || 'DEMO'}`} size={76} />
                                </div>
                                <button
                                  type="button"
                                  onClick={handleSimDoorScan}
                                  className={`w-full py-1.5 rounded-xl text-[10px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                    simScanState === 'unscanned'
                                      ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                                      : simScanState === 'admitted'
                                      ? 'bg-[#0D9488] text-white'
                                      : 'bg-red-600 text-white'
                                  }`}
                                >
                                  {simScanState === 'unscanned' && (
                                    <>
                                      <ScanLine className="w-3 h-3" />
                                      Simulate Door Cam Scan (1st)
                                    </>
                                  )}
                                  {simScanState === 'admitted' && (
                                    <>
                                      <CheckCircle2 className="w-3 h-3" />
                                      VALID — Tap Again to Test Block
                                    </>
                                  )}
                                  {simScanState === 'blocked' && (
                                    <>
                                      <AlertTriangle className="w-3 h-3" />
                                      BLOCKED — Already Scanned!
                                    </>
                                  )}
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2.5 text-left">
                                <div className="shrink-0">
                                  <QrCodeGraphic value={`FTK-REC-${simReceipt || 'DEMO'}`} size={62} />
                                </div>
                                <div className="min-w-0 text-[10px] leading-snug text-slate-600 dark:text-slate-300 space-y-0.5">
                                  <p className="font-bold text-[#0F766E] dark:text-[#2DD4BF] flex items-center gap-1">
                                    <MessageCircle className="w-3 h-3 shrink-0" />
                                    Branded Receipt Ready
                                  </p>
                                  <p className="truncate font-semibold text-[#0B1026] dark:text-white">
                                    {preset.destination}
                                  </p>
                                  <p className="truncate">
                                    {simPhone} · {simUnit}
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={resetSim}
                          className="w-full py-2 rounded-xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0B1026] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Test Another Payment
                        </button>
                      </div>
                    )}

                    <div className="pt-3 text-center text-[10px] font-medium text-slate-400 dark:text-slate-500">
                      Interactive demo · Powered by FundTracka
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. BUILT FOR ANY BUSINESS OR ORGANIZATION */}
      <section
        id="businesses"
        className="py-16 sm:py-20 bg-white dark:bg-[#0B1122] border-y border-slate-200/70 dark:border-slate-800/80 transition-colors"
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div data-reveal="up" className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#2563EB] dark:text-[#3B82F6]">
                One Platform, Every Sector
              </span>
              <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1026] dark:text-white">
                Built for any business—not just one niche
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-sm">
              If you collect money via M-Pesa and want proof, order, and clear records, FundTracka fits right in.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {BUSINESS_TYPES.map((item, idx) => {
              const Icon = item.icon;
              const delay = ((idx % 4) + 1) as 1 | 2 | 3 | 4;
              return (
                <div
                  key={item.title}
                  data-reveal="card"
                  data-reveal-delay={delay}
                  className="ft-snap-card group rounded-2xl p-5 bg-[#F7F8FC] dark:bg-[#0F1629] border border-slate-200/80 dark:border-slate-800 hover:border-[#2563EB]/45 dark:hover:border-[#3B82F6]/50"
                >
                  <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#2563EB]/12 to-[#0D9488]/12 dark:from-[#3B82F6]/20 dark:to-[#2DD4BF]/15 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="font-display text-base font-bold text-[#0B1026] dark:text-white">
                    {item.title}
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {item.tag}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4B. EVENT TICKETING, STRICT DOOR CAM SCANNER & PUBLIC EVENTS SHOWCASE */}
      <section id="events" className="py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div data-reveal="left" className="lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#0D9488] dark:text-[#2DD4BF]">
                <Ticket className="w-3.5 h-3.5" />
                Event Ticketing + Built-In Door Scanner
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1026] dark:text-white">
                Flat Event Package. Zero per-ticket cut.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                List your event, accept instant M-Pesa checkouts straight to your own Till, and issue branded single-use QR ticket receipts. Your gate staff scans passes with any phone camera—duplicates are blocked on the spot.
              </p>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="rounded-2xl p-4 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0B1026] dark:text-white">
                    <ScanLine className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                    Zero Duplicate Entry
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    1st scan turns green &amp; locks the pass. Any 2nd screenshot flashes red with exact first scan time.
                  </p>
                </div>
                <div className="rounded-2xl p-4 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0B1026] dark:text-white">
                    <ShieldCheck className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
                    0% Ticket Cut · KES 0 Free RSVP
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Included in our flat {formatKes(eventPrice)} Event Pass package (or monthly plans). 100% of sales hit your Till immediately.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'onboarding' })}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
                >
                  List Your Event
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpTo('pricing')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white text-sm font-semibold cursor-pointer"
                >
                  See Event Packages
                </button>
              </div>
            </div>

            {/* Event Spotlight Image + Kenya Ticketing Pricing Comparison */}
            <div data-reveal="right" data-reveal-delay="1" className="lg:col-span-6 rounded-3xl overflow-hidden bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col">
              <div className="h-44 sm:h-52 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <img
                  src={siteContent.eventSpotlightImageUrl}
                  alt="Kenyan event attendees checking in with FundTracka single-use QR tickets"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                  Why Kenyan organizers switch to FundTracka
                </h3>
                <span className="font-mono-num text-xs font-bold text-[#0D9488] dark:text-[#2DD4BF]">
                  No 6%–10% ticket cuts
                </span>
              </div>

              <div className="space-y-2.5 text-xs sm:text-sm">
                <div className="rounded-2xl p-3.5 bg-[#0D9488]/10 dark:bg-[#0D9488]/20 border border-[#0D9488]/40 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-[#0B1026] dark:text-white">FundTracka QR Ticketing</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Included in package ({formatKes(eventPrice)} Event Pass) · 100% direct to Till · KES 0 Free RSVP
                    </p>
                  </div>
                  <span className="font-mono-num text-lg font-bold text-[#0D9488] dark:text-[#2DD4BF] shrink-0">
                    0% ticket cut
                  </span>
                </div>
                {[
                  { name: 'Typical Ticketing Apps (A)', fee: '6% + VAT (~6.96%)', note: 'Held until after event' },
                  { name: 'Creator Storefronts (B)', fee: '5.8%–6.9%', note: '+ KES 100–500 payout fee' },
                  { name: 'Legacy Ticket Portals (C)', fee: '10% fee', note: 'Delayed settlement cycles' },
                ].map((comp) => (
                  <div
                    key={comp.name}
                    className="rounded-2xl px-3.5 py-3 bg-[#F7F8FC] dark:bg-[#0B1122] border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-[#0B1026] dark:text-slate-200">{comp.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{comp.note}</p>
                    </div>
                    <span className="font-mono-num font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      {comp.fee}
                    </span>
                  </div>
                ))}
              </div>
              </div>
            </div>
          </div>

          {/* Live Listed Public Events */}
          {listedEvents.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0B1026] dark:text-white">
                  Upcoming Listed Events
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Instant M-Pesa checkout · Single-use QR receipt included
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {listedEvents.map((ev, idx) => (
                  <article
                    key={ev.campaignId}
                    data-reveal="card"
                    data-reveal-delay={((idx % 3) + 1) as 1 | 2 | 3}
                    className="ft-snap-card rounded-3xl overflow-hidden bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 flex flex-col hover:border-[#2563EB]/45"
                  >
                    <img
                      src={ev.imageUrl}
                      alt={ev.title}
                      loading="lazy"
                      decoding="async"
                      className="h-44 w-full object-cover bg-slate-100 dark:bg-slate-800"
                    />
                    <div className="p-5 flex-1 flex flex-col min-w-0">
                      <p className="text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] break-words">
                        {ev.orgName} · {ev.priceKes === 0 ? 'Free RSVP' : formatKes(ev.priceKes)}
                      </p>
                      <h4 className="font-display text-lg font-bold text-[#0B1026] dark:text-white mt-1 break-words">
                        {ev.title}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 flex-1 break-words">
                        {ev.summary}
                      </p>
                      <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                        {(ev.eventDateIso || ev.eventVenue) && (
                          <p className="flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
                            <span className="break-words leading-snug">
                              {ev.eventDateIso ? new Date(ev.eventDateIso).toLocaleDateString('en-KE', { month: 'short', day: 'numeric' }) : ''}
                              {ev.eventDateIso && ev.eventVenue ? ' · ' : ''}
                              {ev.eventVenue || ev.location}
                            </span>
                          </p>
                        )}
                        <p className="font-mono-num">
                          {ev.ticketCapacity
                            ? `${Math.max(0, ev.ticketCapacity - ev.ticketsSold)} of ${ev.ticketCapacity} tickets left`
                            : `${ev.ticketsSold} passes issued`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate({ name: 'publicOrg', slug: ev.orgSlug })}
                        className="mt-4 w-full py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Ticket className="w-4 h-4 shrink-0" />
                        Get QR Ticket
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. INTERACTIVE CONTROL SPOTLIGHT */}
      <section className="py-16 sm:py-24 bg-white dark:bg-[#0B1122] border-t border-slate-200/70 dark:border-slate-800/80 transition-colors">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div data-reveal="up" className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-semibold text-[#0D9488] dark:text-[#2DD4BF]">
              Private by default
            </span>
            <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1026] dark:text-white">
              Your revenue stays private unless you share it
            </h2>
            <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300">
              Public payment links show your items, ticket prices, and M-Pesa checkout—never your total sales or balance unless you opt in from Settings.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div data-reveal="card" data-reveal-delay="1" className="ft-snap-card rounded-3xl p-6 sm:p-8 bg-white dark:bg-[#0F1629] border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between gap-3 mb-6">
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#3B82F6]">
                    Live Goal &amp; Expense Balance
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0B1026] dark:text-white mt-0.5">
                    See net remaining at a glance
                  </h3>
                </div>
                <span className="px-3 py-1 rounded-lg bg-[#0D9488]/12 dark:bg-[#2DD4BF]/15 text-[#0F766E] dark:text-[#2DD4BF] text-xs font-bold font-mono-num shrink-0">
                  76% Goal
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1.5">
                    <span className="text-slate-600 dark:text-slate-300">Collected</span>
                    <span className="font-mono-num text-[#0D9488] dark:text-[#2DD4BF]">KES 382,500</span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full w-[76%] rounded-full bg-gradient-to-r from-[#2563EB] to-[#0D9488]" />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1.5">
                    <span className="text-slate-600 dark:text-slate-300">Logged Expenses</span>
                    <span className="font-mono-num text-amber-600 dark:text-amber-400">− KES 118,400</span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full w-[31%] rounded-full bg-amber-500" />
                  </div>
                </div>
                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    Net Remaining
                  </span>
                  <span className="font-mono-num text-2xl font-bold text-[#0B1026] dark:text-white">
                    KES 264,100
                  </span>
                </div>
              </div>
            </div>

            <div data-reveal="card" data-reveal-delay="2" className="ft-snap-card rounded-3xl p-6 sm:p-8 bg-white dark:bg-[#0F1629] border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between gap-3 mb-6">
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0D9488] dark:text-[#2DD4BF]">
                    Leader-Controlled Access
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0B1026] dark:text-white mt-0.5">
                    You decide what each role can do
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold shrink-0">
                  {permReadOnly ? <Eye className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {permReadOnly ? 'Read-Only' : 'Custom'}
                </span>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    label: 'Read-Only Mode (Treasurer / Auditor)',
                    checked: permReadOnly,
                    toggle: () => {
                      const next = !permReadOnly;
                      setPermReadOnly(next);
                      if (next) {
                        setPermExpenses(false);
                        setPermCampaigns(false);
                      }
                    },
                  },
                  {
                    label: 'Log & manage expenses',
                    checked: permExpenses,
                    toggle: () => {
                      setPermReadOnly(false);
                      setPermExpenses((v) => !v);
                    },
                  },
                  {
                    label: 'Export CSV & print reports',
                    checked: permReports,
                    toggle: () => setPermReports((v) => !v),
                  },
                  {
                    label: 'Create / edit payment links',
                    checked: permCampaigns,
                    toggle: () => {
                      setPermReadOnly(false);
                      setPermCampaigns((v) => !v);
                    },
                  },
                ].map((row) => (
                  <button
                    key={row.label}
                    type="button"
                    onClick={row.toggle}
                    className="w-full flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-[#F7F8FC] dark:bg-[#0B1122] border border-slate-200/70 dark:border-slate-800 hover:border-[#2563EB]/40 transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-medium text-[#0B1026] dark:text-slate-100 text-left">
                      {row.label}
                    </span>
                    <span
                      className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                        row.checked ? 'bg-[#2563EB] justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. RESEARCH-GROUNDED FAIR & PROFITABLE PACKAGES */}
      <section
        id="pricing"
        className="py-16 sm:py-24 bg-white dark:bg-[#0B1122] border-t border-slate-200/70 dark:border-slate-800/80 transition-colors"
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div data-reveal="up" className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#2563EB] dark:text-[#3B82F6]">
              Fair, Transparent Pricing
            </span>
            <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1026] dark:text-white">
              Flat packages. Keep 100% of every payout.
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Try FundTracka free for 7 days once you link your Till or Paybill. Plans start at KES 800, with promo coupons supported at checkout.
            </p>

            {/* Monthly / Annual Toggle */}
            <div className="mt-6 inline-flex items-center p-1 rounded-xl bg-[#F7F8FC] dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  billing === 'monthly'
                    ? 'bg-white dark:bg-[#2563EB] text-[#0B1026] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBilling('annual')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  billing === 'annual'
                    ? 'bg-white dark:bg-[#2563EB] text-[#0B1026] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Annual
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#0D9488]/15 text-[#0F766E] dark:bg-[#2DD4BF]/20 dark:text-[#2DD4BF]">
                  −20%
                </span>
              </button>
            </div>

            {publicCoupons.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Launch coupons:
                </span>
                {publicCoupons.slice(0, 4).map((c) => {
                  const benefit =
                    c.discountType === 'percent'
                      ? `${c.value}% off`
                      : c.discountType === 'fixed_kes'
                      ? `KES ${c.value} off`
                      : `+${c.value}d trial`;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => handleCopyCoupon(c.code)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0F1629] hover:border-[#2563EB] text-xs cursor-pointer"
                    >
                      <span className="font-mono-num font-bold text-[#2563EB] dark:text-[#60A5FA]">{c.code}</span>
                      <span className="text-slate-600 dark:text-slate-300">· {benefit}</span>
                      {copiedCoupon === c.code ? (
                        <Check className="w-3.5 h-3.5 text-[#0D9488]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {/* Tier 1: Event Pass */}
            <div data-reveal="card" data-reveal-delay="1" className="ft-snap-card rounded-3xl p-7 bg-[#F7F8FC] dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 flex flex-col">
              <div className="text-sm font-bold text-slate-600 dark:text-slate-300">Event Pass</div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="font-display text-4xl font-bold font-mono-num text-[#0B1026] dark:text-white">
                  {formatKes(eventPrice)}
                </span>
                <span className="text-sm text-slate-500 dark:text-slate-400">/ one-time event</span>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                For galas, fundraisers, trips, weddings, or single drives.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-200 flex-1">
                {[
                  'Public event listing & branded QR ticket receipts',
                  'Built-in cam door scanner (0% ticket cut · Free RSVP KES 0)',
                  'Expense & payout reconciliation CSV',
                  'Direct settlement to your Till/Paybill',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'onboarding' })}
                className="mt-7 w-full py-3 rounded-xl bg-white dark:bg-[#0B1122] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Launch an Event
              </button>
            </div>

            {/* Tier 2: Organization (Most Popular) */}
            <div data-reveal="card" data-reveal-delay="2" className="ft-snap-card rounded-3xl p-7 bg-[#0B1026] dark:bg-gradient-to-b dark:from-[#162344] dark:to-[#0F1629] text-white border-2 border-[#2563EB] dark:border-[#3B82F6] shadow-2xl shadow-blue-900/20 flex flex-col relative">
              <span className="absolute -top-3.5 left-7 px-3 py-1 rounded-full bg-gradient-to-r from-[#2563EB] to-[#0D9488] text-white text-[11px] font-bold uppercase tracking-wider shadow-md">
                Best Value
              </span>
              <div className="text-sm font-bold text-[#60A5FA]">Organization</div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="font-display text-4xl font-bold font-mono-num text-white">
                  {formatKes(orgDisplayPrice)}
                </span>
                <span className="text-sm text-slate-300">/ month</span>
              </div>
              <p className="mt-1 text-xs text-[#2DD4BF] font-mono-num">
                {billing === 'annual'
                  ? `Billed ${formatKes(orgDisplayPrice * 12)}/yr (save ${formatKes((orgMonthly - orgDisplayPrice) * 12)})`
                  : 'Unlimited seats · zero per-user charges'}
              </p>
              <p className="mt-2 text-sm text-slate-300">
                Built for churches, landlords, schools, chamas, and growing shops.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-slate-100 flex-1">
                {[
                  'Unlimited payment pages & QR posters',
                  'Unlimited team accounts & custom access',
                  'Full expense tracker & net balance ledger',
                  'Optional public transparency tracker',
                  'Printable PDF & CSV audit reports',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#2DD4BF] mt-0.5 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'onboarding' })}
                className="mt-7 w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold shadow-lg shadow-blue-600/30 transition-colors cursor-pointer"
              >
                Start Free Setup
              </button>
            </div>

            {/* Tier 3: Business Pro */}
            <div data-reveal="card" data-reveal-delay="3" className="ft-snap-card rounded-3xl p-7 bg-[#F7F8FC] dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 flex flex-col">
              <div className="text-sm font-bold text-[#0D9488] dark:text-[#2DD4BF]">Business Pro</div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="font-display text-4xl font-bold font-mono-num text-[#0B1026] dark:text-white">
                  {formatKes(bizDisplayPrice)}
                </span>
                <span className="text-sm text-slate-500 dark:text-slate-400">/ month</span>
              </div>
              <p className="mt-1 text-xs text-[#0D9488] dark:text-[#2DD4BF] font-mono-num">
                {billing === 'annual'
                  ? `Billed ${formatKes(bizDisplayPrice * 12)}/yr (save ${formatKes((bizMonthly - bizDisplayPrice) * 12)})`
                  : 'Still below KES 3,500–5,000 POS suites'}
              </p>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                For multi-branch businesses, clinics, agencies, and high-volume teams.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-200 flex-1">
                {[
                  'Everything in Organization plan',
                  'Custom branded WhatsApp receipt messages',
                  'Multi-category revenue & expense exports',
                  'Priority onboarding & support',
                  'Discounted acrylic QR counter stands',
                ].map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'onboarding' })}
                className="mt-7 w-full py-3 rounded-xl bg-white dark:bg-[#0B1122] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Choose Business Pro
              </button>
            </div>
          </div>

          <p className="mt-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Optional add-ons available inside your workspace: pay-as-you-go service wallet (min top-up KES 200), toggleable automated WhatsApp receipts (KES 1.50/msg), and printed QR counter stands.
          </p>
        </div>
      </section>

      {/* 7. FINAL CTA BANNER */}
      <section className="py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div data-reveal="scale" className="ft-snap-card rounded-3xl p-8 sm:p-12 bg-gradient-to-r from-[#2563EB] to-[#0D9488] text-white flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl shadow-blue-700/15">
            <div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight">
                {siteContent.ctaTitle}
              </h2>
              <p className="mt-2 text-blue-50 text-sm sm:text-base max-w-xl">
                {siteContent.ctaSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'onboarding' })}
              className="px-7 py-3.5 rounded-xl bg-white text-[#0B1026] hover:bg-slate-100 font-bold text-sm shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 self-start md:self-auto"
            >
              {siteContent.ctaButtonLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 8. SHARED MULTI-COLUMN FOOTER */}
      <SiteFooter
        supportEmail={siteContent.supportEmail}
        description={siteContent.footerDescription}
        onNavigate={onNavigate}
        onJumpSection={jumpTo}
      />
    </main>
  );
}
