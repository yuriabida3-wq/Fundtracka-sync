import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Lock,
  Mail,
  QrCode,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import type { PlatformSettings } from '../types/fundtracka';
import { DEFAULT_MARKUP_TIERS, formatKes, PAYHERO_BASE_TIERS } from '../utils/fees';
import { resolveSiteContent } from '../utils/siteContent';
import { SiteFooter } from './SiteFooter';
import type { AppRoute } from './TopBar';

interface InfoPageProps {
  settings?: PlatformSettings | null;
  onNavigate: (route: AppRoute) => void;
}

export function AboutPage({ settings, onNavigate }: InfoPageProps) {
  const site = resolveSiteContent(settings?.siteContent);
  return (
    <div className="flex flex-col min-h-[calc(100vh-5rem)]">
      <main className="flex-1 max-w-5xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-16">
        <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          About FundTracka
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0B1026] dark:text-white">
          Simple M-Pesa payment links &amp; fund tracking for Kenya
        </h1>
        <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
          FundTracka turns any Kenyan M-Pesa Buy Goods Till, Paybill, or Bank account into a
          shareable payment link and printable QR poster—built for retail shops, salons, clinics,
          landlords, churches, schools, chamas, freelancers, and event organizers.
        </p>

        <section className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-5">
          {[
            {
              icon: ShieldCheck,
              title: 'Direct to Your Own Account',
              text: 'Payments are routed straight to your own registered Till, Paybill, or Bank account. FundTracka does not hold or pool your customer funds.',
            },
            {
              icon: Users,
              title: 'Team Access & Clear Records',
              text: 'Add team members with individual permissions—including read-only access for treasurers or auditors—alongside income, expense, and CSV audit exports.',
            },
            {
              icon: Ticket,
              title: 'Events, Tickets & Door Scanner',
              text: 'Issue fixed-price tickets or free RSVP passes with randomized single-use QR codes scanned right in your browser camera at the gate.',
            },
            {
              icon: Lock,
              title: 'Built-In Account Security',
              text: 'Every new account verifies its email address using a time-limited 6-digit OTP code. Passwords are stored with salted scrypt hashing and API keys with SHA-256.',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="p-6 rounded-3xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 shadow-xs min-w-0"
              >
                <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 dark:bg-[#3B82F6]/20 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                  {card.title}
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.text}
                </p>
              </div>
            );
          })}
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'onboarding' })}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
          >
            Create Your Page
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'qrTool' })}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white text-sm font-semibold cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-[#0D9488]" />
            Try Free M-Pesa QR Poster
          </button>
        </div>
      </main>
      <SiteFooter
        supportEmail={site.supportEmail}
        description={site.footerDescription}
        onNavigate={onNavigate}
      />
    </div>
  );
}

export function ContactPage({ settings, onNavigate }: InfoPageProps) {
  const site = resolveSiteContent(settings?.siteContent);
  return (
    <div className="flex flex-col min-h-[calc(100vh-5rem)]">
      <main className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-16">
        <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          Support
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0B1026] dark:text-white">
          Contact FundTracka
        </h1>
        <p className="mt-4 text-base text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
          Need help connecting a Till, Paybill, or Bank account, understanding billing, exporting
          your records, or deleting an account? Email our team directly.
        </p>

        <div className="mt-8 p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 shadow-xs max-w-xl">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-[#0D9488]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                Email Support
              </h2>
              <a
                href={`mailto:${site.supportEmail}`}
                className="text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline break-all"
              >
                {site.supportEmail}
              </a>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            When writing in, include your business or organization name, your FundTracka page link
            (if already created), and a short note describing your question.
          </p>
          <a
            href={`mailto:${site.supportEmail}`}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold"
          >
            Email {site.supportEmail}
          </a>
        </div>
      </main>
      <SiteFooter
        supportEmail={site.supportEmail}
        description={site.footerDescription}
        onNavigate={onNavigate}
      />
    </div>
  );
}

export function PricingPage({ settings, onNavigate }: InfoPageProps) {
  const site = resolveSiteContent(settings?.siteContent);
  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly');

  const eventPrice = settings?.eventPlanKes ?? 800;
  const orgMonthly = settings?.monthlyPlanKes ?? 1200;
  const bizMonthly = settings?.businessPlanKes ?? 2900;
  const waFee = settings?.whatsappUnitFeeKes ?? 1.5;

  const orgDisplay = billing === 'annual' ? Math.round(orgMonthly * 0.8) : orgMonthly;
  const bizDisplay = billing === 'annual' ? Math.round(bizMonthly * 0.8) : bizMonthly;

  return (
    <div className="flex flex-col min-h-[calc(100vh-5rem)]">
      <main className="flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-16">
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
            Simple KES Pricing
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0B1026] dark:text-white">
            FundTracka Pricing
          </h1>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
            Free to sign up (KES 0.00 starting wallet — no free credit). Paid plans start at KES 800,
            plus prepaid service wallet top-ups (from KES 200) strictly for M-Pesa transaction costs
            and optional WhatsApp receipts.
          </p>

          <div className="mt-6 inline-flex items-center p-1 rounded-xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                billing === 'monthly'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBilling('annual')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                billing === 'annual'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Annual (−20%)
            </button>
          </div>
        </div>

        <section className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          <div className="rounded-3xl p-7 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 flex flex-col">
            <h2 className="text-sm font-bold text-slate-600 dark:text-slate-300">Event Pass</h2>
            <p className="mt-3 font-display text-4xl font-bold font-mono-num text-[#0B1026] dark:text-white">
              {formatKes(eventPrice)}
            </p>
            <p className="text-xs text-slate-500 mt-1">One-time event or fundraiser</p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-slate-200 flex-1">
              {[
                'Public event listing & QR tickets',
                'Built-in browser door cam scanner',
                'Free RSVP passes (KES 0)',
                'CSV reconciliation export',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'onboarding' })}
              className="mt-7 w-full py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
            >
              Launch an Event
            </button>
          </div>

          <div className="rounded-3xl p-7 bg-[#0B1026] text-white border-2 border-[#2563EB] shadow-xl flex flex-col">
            <h2 className="text-sm font-bold text-[#60A5FA]">Organization</h2>
            <p className="mt-3 font-display text-4xl font-bold font-mono-num">
              {formatKes(orgDisplay)}
              <span className="text-sm font-normal text-slate-300"> / mo</span>
            </p>
            <p className="text-xs text-[#2DD4BF] mt-1 font-mono-num">
              {billing === 'annual'
                ? `Billed ${formatKes(orgDisplay * 12)}/year`
                : 'Unlimited team seats'}
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-100 flex-1">
              {[
                'Unlimited payment pages & QR posters',
                'Unlimited team accounts & custom permissions',
                'Income vs. expense ledger',
                'Optional public transparency tracker',
                'Printable PDF & CSV audit reports',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2DD4BF] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'onboarding' })}
              className="mt-7 w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold cursor-pointer"
            >
              Start Free Setup
            </button>
          </div>

          <div className="rounded-3xl p-7 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 flex flex-col">
            <h2 className="text-sm font-bold text-[#0D9488] dark:text-[#2DD4BF]">Business Pro</h2>
            <p className="mt-3 font-display text-4xl font-bold font-mono-num text-[#0B1026] dark:text-white">
              {formatKes(bizDisplay)}
              <span className="text-sm font-normal text-slate-500"> / mo</span>
            </p>
            <p className="text-xs text-[#0D9488] dark:text-[#2DD4BF] mt-1 font-mono-num">
              {billing === 'annual'
                ? `Billed ${formatKes(bizDisplay * 12)}/year`
                : 'Custom receipts & priority'}
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-slate-200 flex-1">
              {[
                'Everything in Organization plan',
                'Custom branded WhatsApp receipt messages',
                'Multi-category revenue & expense exports',
                'Priority onboarding & support',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'onboarding' })}
              className="mt-7 w-full py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
            >
              Choose Business Pro
            </button>
          </div>
        </section>

        <section className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-3xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 min-w-0">
            <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
              Service Wallet &amp; WhatsApp Receipts
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              The prepaid service wallet starts at a minimum top-up of <strong>KES 200</strong>. It
              covers tiered per-payment processing fees (upstream PayHero base tier + FundTracka
              tier below) and optional WhatsApp receipts at{' '}
              <strong>KES {waFee.toFixed(2)} per message</strong>, which can be toggled off anytime.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-700">
                    <th className="py-2 pr-3">Payment Amount</th>
                    <th className="py-2">FundTracka Tier</th>
                  </tr>
                </thead>
                <tbody>
                  {DEFAULT_MARKUP_TIERS.map((t) => (
                    <tr key={t.id} className="border-b border-slate-100 dark:border-slate-800">
                      <td className="py-2 pr-3 font-mono-num">{t.label}</td>
                      <td className="py-2 font-mono-num font-semibold">{t.markupPercent}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-6 rounded-3xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 min-w-0">
            <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
              Upstream PayHero Base Fee Schedule
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Reference M-Pesa STK processing fee tiers deducted from the prepaid service wallet.
            </p>
            <div className="mt-4 overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-700">
                    <th className="py-2 pr-3">Amount Range (KES)</th>
                    <th className="py-2">Base Fee</th>
                  </tr>
                </thead>
                <tbody>
                  {PAYHERO_BASE_TIERS.map((t) => (
                    <tr
                      key={`${t.min}-${t.max ?? 'max'}`}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="py-1.5 pr-3 font-mono-num">
                        {t.min.toLocaleString('en-KE')}
                        {t.max === null ? '+' : ` – ${t.max.toLocaleString('en-KE')}`}
                      </td>
                      <td className="py-1.5 font-mono-num font-semibold">{formatKes(t.fee)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter
        supportEmail={site.supportEmail}
        description={site.footerDescription}
        onNavigate={onNavigate}
      />
    </div>
  );
}

export function PrivacyPage({ settings, onNavigate }: InfoPageProps) {
  const site = resolveSiteContent(settings?.siteContent);
  return (
    <div className="flex flex-col min-h-[calc(100vh-5rem)]">
      <main className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-16">
        <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          Legal
        </p>
        <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0B1026] dark:text-white">
          Privacy Policy
        </h1>
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
          Applies to fundtracka.store and hosted FundTracka payment pages.
        </p>

        <div className="mt-8 space-y-5">
          {[
            {
              title: 'Information We Store',
              body: 'FundTracka stores account contact details, registered payment destination details (Till, Paybill, or Bank number), campaign or item records, expense entries, ticket codes, and transaction references needed to display dashboards and send optional WhatsApp receipts.',
            },
            {
              title: 'How Information Is Used',
              body: 'We do not sell, rent, or share donor, tenant, or customer phone numbers with third parties. Public organization pages strip internal service wallet balances, private contact emails, and internal payment channel IDs.',
            },
            {
              title: 'Public Visibility Controls',
              body: 'Organization owners decide whether collected totals, target goal progress bars, and expenses appear publicly on their payment page.',
            },
            {
              title: 'Security Practices',
              body: 'Account registration verifies email ownership with a time-limited 6-digit OTP code. Passwords are stored using salted scrypt hashing, API keys are hashed with SHA-256, and uploaded images are validated on the server.',
            },
            {
              title: 'Data Exports & Account Deletion',
              body: `Organization owners can export their complete CSV ledger from the dashboard or request account deletion anytime by emailing ${site.supportEmail}.`,
            },
          ].map((sec) => (
            <section
              key={sec.title}
              className="p-6 rounded-3xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800"
            >
              <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                {sec.title}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {sec.body}
              </p>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter
        supportEmail={site.supportEmail}
        description={site.footerDescription}
        onNavigate={onNavigate}
      />
    </div>
  );
}
