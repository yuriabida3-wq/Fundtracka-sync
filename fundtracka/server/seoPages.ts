import type { Campaign, Organization, PlatformSettings } from '../src/types/fundtracka';
import { DEFAULT_MARKUP_TIERS, PAYHERO_BASE_TIERS } from '../src/utils/fees';
import { getGuideByPath, GUIDES } from '../src/utils/guides';

export interface SeoPageMeta {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  statusCode: number;
  bodyHtml: string;
  jsonLd?: Record<string, unknown>;
}

export function escHtml(input: string): string {
  return String(input ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatKes(amount: number, showDecimals = false): string {
  return `KES ${Number(amount || 0).toLocaleString('en-KE', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  })}`;
}

export function sanitizePayParams(query: Record<string, unknown>): {
  name: string;
  type: 'till' | 'paybill';
  code: string;
  acc: string;
} {
  const rawName = String(query.name ?? '').trim().replace(/[\r\n\t]+/g, ' ').slice(0, 80);
  const rawType = String(query.type ?? '').trim().toLowerCase();
  const type: 'till' | 'paybill' = rawType === 'paybill' ? 'paybill' : 'till';
  const code = String(query.code ?? '').replace(/[^\d]/g, '').slice(0, 12);
  const acc = String(query.acc ?? '').trim().replace(/[\r\n\t]+/g, ' ').slice(0, 40);
  return {
    name: rawName || 'Business',
    type,
    code,
    acc: type === 'paybill' ? acc : '',
  };
}

function renderShell(innerHtml: string): string {
  return `<div class="min-h-screen flex flex-col bg-[#F7F8FC] text-[#0B1026]">
  <header class="sticky top-0 z-40 border-b border-slate-200 bg-white/95 px-4 py-3">
    <div class="max-w-6xl mx-auto flex items-center justify-between gap-4">
      <a href="/" class="font-display text-lg font-extrabold tracking-tight text-[#0B1026]">Fund<span class="text-[#0D9488]">Tracka</span></a>
      <nav aria-label="Primary" class="hidden sm:flex items-center gap-4 text-sm font-medium text-slate-600">
        <a href="/about" class="hover:text-[#2563EB]">About</a>
        <a href="/pricing" class="hover:text-[#2563EB]">Pricing</a>
        <a href="/guides" class="hover:text-[#2563EB]">Guides</a>
        <a href="/tools/mpesa-qr-poster" class="hover:text-[#2563EB]">QR Poster Tool</a>
        <a href="/contact" class="hover:text-[#2563EB]">Contact</a>
        <a href="/login" class="hover:text-[#2563EB]">Sign In</a>
      </nav>
      <a href="/start" class="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold">Start Free</a>
    </div>
  </header>
  <main class="flex-1 max-w-5xl w-full mx-auto px-5 py-10">
    ${innerHtml}
  </main>
  <footer class="border-t border-slate-200 bg-white px-5 py-10">
    <div class="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm text-slate-600">
      <div>
        <a href="/" class="font-display text-base font-extrabold text-[#0B1026]">Fund<span class="text-[#0D9488]">Tracka</span></a>
        <p class="mt-2 leading-relaxed">Direct M-Pesa payment links, printable QR posters, expense tracking, and custom team permissions for businesses and communities in Kenya.</p>
        <p class="mt-2"><a href="mailto:support@fundtracka.store" class="text-[#2563EB] font-semibold">support@fundtracka.store</a></p>
      </div>
      <div>
        <h2 class="font-display font-bold text-[#0B1026] mb-2">Company</h2>
        <ul class="space-y-1.5">
          <li><a href="/" class="hover:text-[#2563EB]">Home</a></li>
          <li><a href="/about" class="hover:text-[#2563EB]">About</a></li>
          <li><a href="/pricing" class="hover:text-[#2563EB]">Pricing</a></li>
          <li><a href="/contact" class="hover:text-[#2563EB]">Contact</a></li>
        </ul>
      </div>
      <div>
        <h2 class="font-display font-bold text-[#0B1026] mb-2">Guides &amp; Tools</h2>
        <ul class="space-y-1.5">
          <li><a href="/tools/mpesa-qr-poster" class="hover:text-[#2563EB]">Free M-Pesa QR Poster</a></li>
          <li><a href="/guides" class="hover:text-[#2563EB]">All Guides</a></li>
          <li><a href="/guides/sell-event-tickets-mpesa-qr-kenya" class="hover:text-[#2563EB]">Event Tickets &amp; QR Guide</a></li>
          <li><a href="/guides/mpesa-payment-link-kenya" class="hover:text-[#2563EB]">M-Pesa Payment Link Guide</a></li>
          <li><a href="/guides/church-fundraising-mpesa-qr" class="hover:text-[#2563EB]">Church Fundraising QR Guide</a></li>
          <li><a href="/guides/track-rent-paid-by-mpesa" class="hover:text-[#2563EB]">Track M-Pesa Rent Guide</a></li>
        </ul>
      </div>
      <div>
        <h2 class="font-display font-bold text-[#0B1026] mb-2">Legal</h2>
        <ul class="space-y-1.5">
          <li><a href="/privacy" class="hover:text-[#2563EB]">Privacy Policy</a></li>
          <li><a href="mailto:support@fundtracka.store" class="hover:text-[#2563EB]">Support</a></li>
        </ul>
      </div>
    </div>
    <p class="max-w-6xl mx-auto mt-8 pt-4 border-t border-slate-100 text-xs text-slate-500">Powered by FundTracka · fundtracka.store</p>
  </footer>
</div>`;
}

export function buildSeoPage({
  pathname,
  query,
  baseUrl,
  settings,
  org,
  orgCampaigns = [],
  publicOrgs = [],
}: {
  pathname: string;
  query: Record<string, unknown>;
  baseUrl: string;
  settings: PlatformSettings;
  org?: Organization;
  orgCampaigns?: Campaign[];
  publicOrgs?: Organization[];
}): SeoPageMeta {
  const base = baseUrl.replace(/\/+$/, '');
  const eventKes = settings.eventPlanKes ?? 800;
  const monthlyKes = settings.monthlyPlanKes ?? 1200;
  const businessKes = settings.businessPlanKes ?? 2900;
  const waFee = (settings.whatsappUnitFeeKes ?? 1.5).toFixed(2);
  const supportEmail = settings.siteContent?.supportEmail || 'support@fundtracka.store';
  const indexRobots = 'index, follow, max-image-preview:large, max-snippet:-1';
  const noindexRobots = 'noindex, nofollow';

  // Home + homepage section aliases
  if (pathname === '/' || pathname === '' || pathname === '/simulator' || pathname === '/journey' || pathname === '/businesses') {
    const orgLinks = publicOrgs
      .slice(0, 8)
      .map(
        (o) =>
          `<li class="p-4 rounded-2xl bg-white border border-slate-200"><a href="/c/${encodeURIComponent(o.slug)}" class="font-bold text-[#2563EB] hover:underline">${escHtml(o.name)}</a><p class="text-sm text-slate-600 mt-1">${escHtml(o.tagline || o.location || '')}</p></li>`
      )
      .join('');
    const trialDays = settings.trialDays ?? 7;
    return {
      statusCode: 200,
      title: 'FundTracka – M-Pesa Payment Links & Event Ticketing Kenya',
      description:
        `Create click-and-pay M-Pesa links and sell event tickets with QR door check-in. Money goes straight to your own Till or Paybill. Start your ${trialDays}-day free trial.`,
      canonical: `${base}/`,
      robots: indexRobots,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'How do I sell event tickets online using M-Pesa in Kenya?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Connect your M-Pesa Buy Goods Till or Paybill via the FundTracka setup wizard, set your ticket capacity and pricing, and share your link. Buyers pay via M-Pesa STK push and receive single-use QR passes you scan at the door.',
            },
          },
          {
            '@type': 'Question',
            name: 'Does my public payment link show how much money I have collected?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'No. Collected money totals stay private in your dashboard analytics unless you explicitly turn on public totals. Ticket events show live remaining ticket counts cleanly.',
            },
          },
          {
            '@type': 'Question',
            name: 'Is there a free trial?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Yes. New workspaces get a ${trialDays}-day free launch trial once a Till or Paybill is connected. After day ${trialDays} without a paid plan or coupon extension, live payment links pause until renewed.`,
            },
          },
        ],
      },
      bodyHtml: renderShell(`
        <section class="py-6">
          <p class="text-sm font-medium text-[#2563EB]">Direct to your own M-Pesa Till or Paybill · ${trialDays}-day free trial</p>
          <h1 class="mt-2 font-display text-3xl sm:text-5xl font-bold tracking-tight">One link to get paid and sell event tickets.</h1>
          <p class="mt-4 text-base text-slate-600 max-w-2xl leading-relaxed">Share a single customizable link or printable QR poster so customers click and pay by M-Pesa straight into your own Till or Paybill. Track remaining event tickets live, issue single-use QR passes that block fake screenshots, send branded receipts with your logo, and keep revenue analytics private.</p>
          <div class="mt-6 flex flex-wrap gap-3">
            <a href="/start" class="px-5 py-3 rounded-xl bg-[#2563EB] text-white font-semibold text-sm">Start ${trialDays}-Day Free Trial</a>
            <a href="/tools/mpesa-qr-poster" class="px-5 py-3 rounded-xl bg-white border border-slate-300 text-[#0B1026] font-semibold text-sm">Free M-Pesa QR Poster</a>
          </div>
          <p class="mt-2.5 text-xs font-medium text-slate-500">${trialDays} days free once your Till or Paybill is connected. Paid plans start at ${escHtml(formatKes(eventKes))}.</p>
        </section>
        <section class="mt-8 grid sm:grid-cols-3 gap-4">
          <div class="p-5 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold">Event Pass</h2><p class="mt-1 font-mono-num text-xl font-bold">${escHtml(formatKes(eventKes))}</p><p class="mt-1 text-sm text-slate-600">One-time event or drive with QR tickets and door scanner.</p></div>
          <div class="p-5 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold">Organization</h2><p class="mt-1 font-mono-num text-xl font-bold">${escHtml(formatKes(monthlyKes))}/mo</p><p class="mt-1 text-sm text-slate-600">Unlimited payment links, events, team roles, and reports.</p></div>
          <div class="p-5 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold">Business Pro</h2><p class="mt-1 font-mono-num text-xl font-bold">${escHtml(formatKes(businessKes))}/mo</p><p class="mt-1 text-sm text-slate-600">Custom WhatsApp receipts, category exports, and priority setup.</p></div>
        </section>
        ${orgLinks ? `<section class="mt-10"><h2 class="font-display text-xl font-bold mb-3">Example Public Pages</h2><ul class="grid sm:grid-cols-2 gap-3">${orgLinks}</ul></section>` : ''}
      `),
    };
  }

  if (pathname === '/about') {
    return {
      statusCode: 200,
      title: 'About FundTracka – M-Pesa Links & Event Ticketing Kenya',
      description:
        'Learn how FundTracka turns Kenyan M-Pesa Buy Goods Till and Paybill accounts into click-and-pay links, QR event tickets, and branded receipts.',
      canonical: `${base}/about`,
      robots: indexRobots,
      bodyHtml: renderShell(`
        <h1 class="font-display text-3xl sm:text-4xl font-bold tracking-tight">About FundTracka</h1>
        <p class="mt-4 text-base text-slate-600 max-w-3xl leading-relaxed">FundTracka is a Kenyan M-Pesa payment link, event ticketing, and printable QR poster platform built for event hosts, shops, salons, freelancers, churches, and landlords.</p>
        <section class="mt-8 grid sm:grid-cols-2 gap-5">
          <div class="p-6 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-lg">Direct to Your Till or Paybill</h2><p class="mt-2 text-sm text-slate-600 leading-relaxed">Customer payments go straight into your own M-Pesa Buy Goods Till or Paybill connected via our setup wizard. FundTracka never holds or pools your revenue.</p></div>
          <div class="p-6 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-lg">Event Tickets &amp; Door Check-In</h2><p class="mt-2 text-sm text-slate-600 leading-relaxed">Sell fixed-price tickets or free RSVP passes with single-use QR codes scanned via your phone camera—eliminating fake M-Pesa screenshots at the door.</p></div>
          <div class="p-6 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-lg">Private Money Tracking</h2><p class="mt-2 text-sm text-slate-600 leading-relaxed">Public links stay clean and hide your collected totals unless you explicitly opt in. Inside your workspace, track income, expenses, CSV &amp; PDF reports, and team roles.</p></div>
          <div class="p-6 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-lg">Security Practices</h2><p class="mt-2 text-sm text-slate-600 leading-relaxed">New accounts verify their email with a 6-digit OTP code. Passwords are stored using salted scrypt hashing, and API keys are stored using SHA-256 hashes.</p></div>
        </section>
      `),
    };
  }

  if (pathname === '/contact') {
    return {
      statusCode: 200,
      title: 'Contact FundTracka – Support & Setup Help',
      description:
        'Contact FundTracka support at support@fundtracka.store for setup help, Till or Paybill wizard questions, event ticketing, or billing inquiries.',
      canonical: `${base}/contact`,
      robots: indexRobots,
      bodyHtml: renderShell(`
        <h1 class="font-display text-3xl sm:text-4xl font-bold tracking-tight">Contact FundTracka</h1>
        <p class="mt-4 text-base text-slate-600 max-w-2xl leading-relaxed">Reach our team by email for onboarding help, Till or Paybill setup questions, event ticketing, billing inquiries, CSV/PDF exports, or account deletion requests.</p>
        <div class="mt-8 p-6 rounded-2xl bg-white border border-slate-200 max-w-xl">
          <h2 class="font-bold text-lg">Email Support</h2>
          <p class="mt-2"><a href="mailto:${escHtml(supportEmail)}" class="text-lg font-semibold text-[#2563EB] hover:underline">${escHtml(supportEmail)}</a></p>
          <p class="mt-3 text-sm text-slate-600 leading-relaxed">Include your organization name, your FundTracka page link (if created), and whether your question is about a Till, Paybill, event ticket, or billing plan.</p>
        </div>
      `),
    };
  }

  if (pathname === '/pricing') {
    const annualOrg = Math.round(monthlyKes * 0.8);
    const annualBiz = Math.round(businessKes * 0.8);
    const markupRows = DEFAULT_MARKUP_TIERS.map(
      (t) => `<tr><td class="py-2 pr-4 border-b border-slate-100">${escHtml(t.label)}</td><td class="py-2 border-b border-slate-100 font-mono-num">${t.markupPercent}%</td></tr>`
    ).join('');
    const baseFeeSample = PAYHERO_BASE_TIERS.slice(0, 6)
      .map(
        (t) => `<tr><td class="py-2 pr-4 border-b border-slate-100">${escHtml(formatKes(t.min))}${t.max ? ` – ${escHtml(formatKes(t.max))}` : '+'}</td><td class="py-2 border-b border-slate-100 font-mono-num">${escHtml(formatKes(t.fee))}</td></tr>`
      )
      .join('');
    const trialDays = settings.trialDays ?? 7;
    return {
      statusCode: 200,
      title: `FundTracka Pricing – ${trialDays}-Day Free Trial & Simple KES Plans`,
      description: `Start free for ${trialDays} days. Event Pass ${formatKes(eventKes)}, Organization ${formatKes(monthlyKes)}/mo, Business Pro ${formatKes(businessKes)}/mo (20% off annually). Direct to your Till or Paybill.`,
      canonical: `${base}/pricing`,
      robots: indexRobots,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'How does the free trial work on FundTracka?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Once you connect your M-Pesa Till or Paybill, your public payment link goes live immediately for ${trialDays} days free. You can apply a promo coupon or select a KES package anytime.`,
            },
          },
          {
            '@type': 'Question',
            name: 'Does the Service Wallet include free starter credit?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Yes. Every account receives a free KES 150 starter Service Wallet credit to cover initial M-Pesa transaction fees and optional customer WhatsApp receipts during the 7-day trial. You can top up from KES 200 afterward.',
            },
          },
        ],
      },
      bodyHtml: renderShell(`
        <h1 class="font-display text-3xl sm:text-4xl font-bold tracking-tight">FundTracka Pricing</h1>
        <p class="mt-3 text-base text-slate-600 max-w-2xl">Start with a ${trialDays}-day free trial once your Till or Paybill is connected. Flat KES packages with direct M-Pesa settlement. Promo coupons supported at checkout.</p>
        <section class="mt-8 grid sm:grid-cols-3 gap-5">
          <div class="p-6 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-lg">Event Pass</h2><p class="mt-2 font-mono-num text-2xl font-bold">${escHtml(formatKes(eventKes))}</p><p class="text-xs text-slate-500">One-time event or campaign</p><ul class="mt-4 space-y-2 text-sm text-slate-600"><li>Shareable link &amp; QR tickets</li><li>Phone camera door scanner</li><li>Free RSVP passes (KES 0)</li><li>PDF &amp; CSV reports</li></ul></div>
          <div class="p-6 rounded-2xl bg-[#0B1026] text-white border border-[#2563EB]"><h2 class="font-bold text-lg text-[#60A5FA]">Organization</h2><p class="mt-2 font-mono-num text-2xl font-bold">${escHtml(formatKes(monthlyKes))}/mo</p><p class="text-xs text-[#2DD4BF]">${escHtml(formatKes(annualOrg))}/mo billed annually (−20%)</p><ul class="mt-4 space-y-2 text-sm text-slate-200"><li>Unlimited payment pages &amp; events</li><li>Unlimited team accounts &amp; permissions</li><li>Private income vs. expense ledger</li><li>Branded PDF &amp; CSV reports</li></ul></div>
          <div class="p-6 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-lg">Business Pro</h2><p class="mt-2 font-mono-num text-2xl font-bold">${escHtml(formatKes(businessKes))}/mo</p><p class="text-xs text-slate-500">${escHtml(formatKes(annualBiz))}/mo billed annually (−20%)</p><ul class="mt-4 space-y-2 text-sm text-slate-600"><li>Everything in Organization</li><li>Custom WhatsApp receipt messages</li><li>Multi-category exports</li><li>Priority onboarding &amp; support</li></ul></div>
        </section>
        <section class="mt-10 grid sm:grid-cols-2 gap-6">
          <div class="p-6 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-lg mb-3">Service Wallet &amp; Add-Ons</h2><ul class="space-y-2 text-sm text-slate-600"><li>Includes <strong>KES 150 free starter credit</strong> for your 7-day trial (top up from KES 200 afterward for transaction costs)</li><li>Optional customer WhatsApp receipts: <strong>KES ${escHtml(waFee)}</strong> per message</li><li>Account &amp; trial WhatsApp alerts are free from FundTracka</li></ul><h3 class="font-semibold text-sm mt-4 mb-2">Markup Tiers</h3><table class="w-full text-sm text-left">${markupRows}</table></div>
          <div class="p-6 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-lg mb-3">Sample Upstream Base Fee Tiers</h2><table class="w-full text-sm text-left">${baseFeeSample}</table><p class="mt-3 text-xs text-slate-500">Full tiered schedule continues up to KES 750,000+.</p></div>
        </section>
      `),
    };
  }

  if (pathname === '/privacy') {
    return {
      statusCode: 200,
      title: 'Privacy Policy & Data Handling – FundTracka',
      description:
        'Read how FundTracka handles account details, transaction references, optional WhatsApp updates, security hashing, and deletion requests.',
      canonical: `${base}/privacy`,
      robots: indexRobots,
      bodyHtml: renderShell(`
        <h1 class="font-display text-3xl sm:text-4xl font-bold tracking-tight">Privacy Policy</h1>
        <p class="mt-3 text-sm text-slate-500">Applies to fundtracka.store and hosted FundTracka payment pages.</p>
        <div class="mt-6 space-y-5 text-sm text-slate-700 leading-relaxed max-w-3xl">
          <section class="p-5 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-base text-[#0B1026]">What Data We Store</h2><p class="mt-2">FundTracka stores organization account contact details, M-Pesa Till or Paybill destination details, item/event records, expense logs, and transaction references required to display dashboards, issue tickets, and send WhatsApp receipts and trial updates.</p></section>
          <section class="p-5 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-base text-[#0B1026]">How Data Is Used</h2><p class="mt-2">We do not sell, rent, or share donor, attendee, or customer phone numbers with third parties. Public organization pages hide internal wallet balances, private contact emails, and revenue analytics unless the organizer opts in.</p></section>
          <section class="p-5 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-base text-[#0B1026]">Security</h2><p class="mt-2">New registrations require a time-limited 6-digit email OTP verification code. Passwords are hashed server-side using salted scrypt, and API keys are stored using SHA-256 hashes.</p></section>
          <section class="p-5 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-base text-[#0B1026]">Exports &amp; Account Deletion</h2><p class="mt-2">Organization owners can export their PDF/CSV ledger or request account deletion anytime by emailing <a href="mailto:${escHtml(supportEmail)}" class="text-[#2563EB] font-semibold">${escHtml(supportEmail)}</a>.</p></section>
        </div>
      `),
    };
  }

  if (pathname === '/tools/mpesa-qr-poster') {
    return {
      statusCode: 200,
      title: 'Free M-Pesa QR Poster Generator – FundTracka',
      description:
        'Enter your business name and Till or Paybill number to download a printable M-Pesa QR payment poster. Powered by FundTracka. Not an official Safaricom QR.',
      canonical: `${base}/tools/mpesa-qr-poster`,
      robots: indexRobots,
      bodyHtml: renderShell(`
        <h1 class="font-display text-3xl sm:text-4xl font-bold tracking-tight">Free M-Pesa QR Poster Generator</h1>
        <p class="mt-3 text-base text-slate-600 max-w-2xl leading-relaxed">Create a clean, printable payment poster for your shop counter, salon, clinic, apartment gate, or church desk. Enter your business name and M-Pesa Buy Goods Till or Paybill number, then download a PNG poster or print directly.</p>
        <p class="mt-3 text-sm text-slate-600 max-w-2xl">When a customer scans the QR code, it opens a simple mobile page showing your Till or Paybill number and step-by-step instructions on how to pay via M-Pesa.</p>
        <p class="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 max-w-2xl">Note: Posters generated by this tool are independent printable guides and are not official Safaricom M-Pesa QR codes. Powered by FundTracka.</p>
        <noscript><p class="mt-4 text-sm text-red-700 font-semibold">Enable JavaScript to enter your business details and download your printable QR poster PNG.</p></noscript>
      `),
    };
  }

  if (pathname === '/pay') {
    const p = sanitizePayParams(query);
    const label = p.type === 'paybill' ? 'Paybill Number' : 'Buy Goods Till Number';
    const steps =
      p.type === 'paybill'
        ? [
            'Open the M-Pesa app or dial *334# on your phone.',
            'Select Lipa na M-Pesa, then choose Pay Bill.',
            `Enter Business Number: ${p.code || 'shown on poster'}.`,
            `Enter Account Number: ${p.acc || 'your reference / invoice number'}.`,
            'Enter the amount and your M-Pesa PIN.',
            `Confirm the recipient name matches ${p.name}.`,
          ]
        : [
            'Open the M-Pesa app or dial *334# on your phone.',
            'Select Lipa na M-Pesa, then choose Buy Goods and Services.',
            `Enter Till Number: ${p.code || 'shown on poster'}.`,
            'Enter the amount and your M-Pesa PIN.',
            `Confirm the recipient name matches ${p.name}.`,
          ];
    return {
      statusCode: 200,
      title: `How to Pay ${p.name} via M-Pesa – FundTracka`,
      description: `Step-by-step M-Pesa ${p.type === 'paybill' ? 'Paybill' : 'Till'} instructions for paying ${p.name}.`,
      canonical: `${base}/pay`,
      robots: noindexRobots,
      bodyHtml: renderShell(`
        <div class="max-w-lg mx-auto">
          <p class="text-xs font-bold uppercase tracking-wider text-[#2563EB]">M-Pesa Payment Instructions</p>
          <h1 class="mt-1 font-display text-3xl font-bold tracking-tight">Pay ${escHtml(p.name)}</h1>
          <div class="mt-5 p-6 rounded-2xl bg-white border border-slate-200">
            <p class="text-xs font-semibold uppercase tracking-wider text-slate-500">${escHtml(label)}</p>
            <p class="mt-1 font-mono-num text-3xl font-bold text-[#0B1026]">${escHtml(p.code || 'Not provided')}</p>
            ${p.type === 'paybill' && p.acc ? `<p class="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Account Number</p><p class="mt-1 font-mono-num text-2xl font-bold text-[#0D9488]">${escHtml(p.acc)}</p>` : ''}
          </div>
          <ol class="mt-5 p-6 rounded-2xl bg-white border border-slate-200 space-y-2.5 text-sm text-slate-700 list-decimal list-inside">
            ${steps.map((s) => `<li>${escHtml(s)}</li>`).join('')}
          </ol>
          <p class="mt-4 text-xs text-slate-500 text-center">Independent payment guide — not an official Safaricom service. Powered by <a href="/" class="text-[#2563EB] font-semibold">FundTracka</a>.</p>
        </div>
      `),
    };
  }

  const cleanPath = pathname.replace(/\/+$/, '') || '/';

  if (cleanPath === '/guides') {
    const cardsHtml = GUIDES.map(
      (g) => `<li class="p-6 rounded-2xl bg-white border border-slate-200">
        <p class="text-xs font-bold uppercase tracking-wider text-[#2563EB]">${escHtml(g.kicker)}</p>
        <h2 class="mt-1.5 font-display text-xl font-bold"><a href="${escHtml(g.path)}" class="hover:text-[#2563EB]">${escHtml(g.title)}</a></h2>
        <p class="mt-2 text-sm text-slate-600 leading-relaxed">${escHtml(g.description)}</p>
        <p class="mt-4"><a href="${escHtml(g.path)}" class="text-sm font-semibold text-[#2563EB] hover:underline">Read guide &rarr;</a></p>
      </li>`
    ).join('');
    return {
      statusCode: 200,
      title: 'Guides for M-Pesa QR Payments in Kenya – FundTracka',
      description:
        'Simple step-by-step guides for Kenyan churches, landlords, and groups using M-Pesa QR posters, payment links, and clear tracking.',
      canonical: `${base}/guides`,
      robots: indexRobots,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'CollectionPage',
            name: 'FundTracka Guides',
            url: `${base}/guides`,
            description:
              'Simple step-by-step guides for Kenyan churches, landlords, and groups using M-Pesa QR posters and payment tracking.',
            hasPart: GUIDES.map((g) => ({
              '@type': 'Article',
              headline: g.title,
              url: `${base}${g.path}`,
            })),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` },
              { '@type': 'ListItem', position: 2, name: 'Guides', item: `${base}/guides` },
            ],
          },
        ],
      },
      bodyHtml: renderShell(`
        <nav aria-label="Breadcrumb" class="text-xs text-slate-500 mb-4"><a href="/" class="hover:text-[#2563EB]">Home</a> / <span class="text-[#0B1026] font-semibold">Guides</span></nav>
        <h1 class="font-display text-3xl sm:text-4xl font-bold tracking-tight">FundTracka Guides</h1>
        <p class="mt-3 text-base text-slate-600 max-w-2xl leading-relaxed">Simple, practical guides written for Kenyan churches, landlords, and teams collecting payments via M-Pesa on phones.</p>
        <ul class="mt-8 grid sm:grid-cols-2 gap-5">${cardsHtml}</ul>
        <div class="mt-10 p-6 rounded-2xl bg-white border border-slate-200 flex flex-wrap gap-3 items-center justify-between">
          <p class="text-sm text-slate-700 font-medium">Ready to try it right now? Start with a 7-day free trial. Paid plans start at ${escHtml(formatKes(eventKes))}.</p>
          <div class="flex flex-wrap gap-3">
            <a href="/tools/mpesa-qr-poster" class="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-[#0B1026]">Free M-Pesa QR Poster</a>
            <a href="/start" class="px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold">Start Free Trial</a>
          </div>
        </div>
      `),
    };
  }

  const guide = getGuideByPath(cleanPath);
  if (guide) {
    const related = GUIDES.find((g) => g.slug === guide.relatedSlug);
    const stepsHtml = guide.steps
      .map(
        (s, i) => `<li class="p-4 rounded-2xl bg-white border border-slate-200">
          <h3 class="font-bold text-base text-[#0B1026]">${i + 1}. ${escHtml(s.title)}</h3>
          <p class="mt-1 text-sm text-slate-600 leading-relaxed">${escHtml(s.body)}</p>
        </li>`
      )
      .join('');
    const faqsHtml = guide.faqs
      .map(
        (f) => `<div class="p-5 rounded-2xl bg-white border border-slate-200">
          <h3 class="font-bold text-base text-[#0B1026]">${escHtml(f.question)}</h3>
          <p class="mt-1.5 text-sm text-slate-600 leading-relaxed">${escHtml(f.answer)}</p>
        </div>`
      )
      .join('');
    return {
      statusCode: 200,
      title: guide.seoTitle,
      description: guide.description,
      canonical: `${base}${guide.path}`,
      robots: indexRobots,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Article',
            headline: guide.title,
            description: guide.description,
            mainEntityOfPage: `${base}${guide.path}`,
            inLanguage: 'en-KE',
            author: { '@type': 'Organization', name: 'FundTracka', url: base },
            publisher: { '@type': 'Organization', name: 'FundTracka', url: base },
          },
          {
            '@type': 'HowTo',
            name: guide.title,
            description: guide.directAnswer,
            step: guide.steps.map((s, idx) => ({
              '@type': 'HowToStep',
              position: idx + 1,
              name: s.title,
              text: s.body,
            })),
          },
          {
            '@type': 'FAQPage',
            mainEntity: guide.faqs.map((f) => ({
              '@type': 'Question',
              name: f.question,
              acceptedAnswer: { '@type': 'Answer', text: f.answer },
            })),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` },
              { '@type': 'ListItem', position: 2, name: 'Guides', item: `${base}/guides` },
              { '@type': 'ListItem', position: 3, name: guide.title, item: `${base}${guide.path}` },
            ],
          },
        ],
      },
      bodyHtml: renderShell(`
        <article class="max-w-3xl mx-auto">
          <nav aria-label="Breadcrumb" class="text-xs text-slate-500 mb-4"><a href="/" class="hover:text-[#2563EB]">Home</a> / <a href="/guides" class="hover:text-[#2563EB]">Guides</a> / <span class="text-[#0B1026] font-semibold">${escHtml(guide.kicker)}</span></nav>
          <p class="text-xs font-bold uppercase tracking-wider text-[#2563EB]">${escHtml(guide.kicker)}</p>
          <h1 class="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight">${escHtml(guide.title)}</h1>
          <section aria-label="Quick answer" class="mt-5 p-5 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0]">
            <p class="text-xs font-bold uppercase tracking-wider text-[#065F46]">Short Answer</p>
            <p class="mt-1.5 text-sm sm:text-base text-[#064E3B] leading-relaxed">${escHtml(guide.directAnswer)}</p>
          </section>
          <section class="mt-8">
            <h2 class="font-display text-xl font-bold mb-3">Why This Helps</h2>
            <ul class="space-y-2 text-sm text-slate-700 list-disc list-inside leading-relaxed">
              ${guide.whyItHelps.map((pt) => `<li>${escHtml(pt)}</li>`).join('')}
            </ul>
          </section>
          <section class="mt-8">
            <h2 class="font-display text-xl font-bold mb-3">Step-by-Step Setup</h2>
            <ol class="space-y-3">${stepsHtml}</ol>
          </section>
          <section class="mt-8 p-5 rounded-2xl bg-white border border-slate-200 flex flex-wrap gap-3 items-center justify-between">
            <div>
              <h2 class="font-bold text-base text-[#0B1026]">Try it on your phone</h2>
              <p class="text-sm text-slate-600">Print a quick QR poster or launch with a 7-day free trial. Paid plans start at ${escHtml(formatKes(eventKes))}.</p>
            </div>
            <div class="flex flex-wrap gap-2.5">
              <a href="/tools/mpesa-qr-poster" class="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-[#0B1026]">Free QR Poster Tool</a>
              <a href="/start" class="px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold">${escHtml(guide.ctaLabel)}</a>
            </div>
          </section>
          <section class="mt-8">
            <h2 class="font-display text-xl font-bold mb-3">Common Questions</h2>
            <div class="space-y-3">${faqsHtml}</div>
          </section>
          ${related ? `<section class="mt-8 pt-6 border-t border-slate-200 text-sm"><p class="text-slate-500">Next guide:</p><a href="${escHtml(related.path)}" class="font-bold text-[#2563EB] hover:underline">${escHtml(related.title)} &rarr;</a></section>` : ''}
        </article>
      `),
    };
  }

  if (pathname.startsWith('/c/')) {
    if (!org) {
      return {
        statusCode: 404,
        title: 'Page Not Found – FundTracka',
        description: 'This FundTracka payment page could not be found.',
        canonical: `${base}/`,
        robots: noindexRobots,
        bodyHtml: renderShell(`
          <h1 class="font-display text-3xl font-bold">Page not found</h1>
          <p class="mt-3 text-slate-600">This payment page does not exist or has been removed.</p>
          <p class="mt-5"><a href="/" class="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold">Back to FundTracka Home</a></p>
        `),
      };
    }
    const trialActive =
      org.planStatus === 'trial' && Boolean(org.trialEndsAtMs && Date.now() <= org.trialEndsAtMs);
    const isOrgLive =
      Boolean(org.destination.shortCode.trim()) && (org.planStatus === 'active' || trialActive);
    const isTrialExpired =
      org.planStatus === 'trial' && Boolean(org.trialEndsAtMs && Date.now() > org.trialEndsAtMs);
    const destText = org.destination.shortCode.trim()
      ? `${org.destination.type.toUpperCase()} ${org.destination.shortCode}${org.destination.accountNumber ? ` · Acc ${org.destination.accountNumber}` : ''}`
      : 'Setup preview · Till/Paybill pending';
    const eventItems = orgCampaigns.filter((c) => c.itemType === 'ticket' && c.published);
    const productItems = orgCampaigns.filter((c) => c.itemType === 'product' && c.published);
    const calcRemaining = (c: Campaign) => {
      if (!c.ticketCapacity || c.ticketCapacity <= 0) return null;
      return typeof c.ticketsRemaining === 'number'
        ? Math.max(0, c.ticketsRemaining)
        : Math.max(0, c.ticketCapacity - (c.ticketsSold || 0));
    };
    const calcProductRemaining = (c: Campaign) => {
      if (typeof c.stockQuantity !== 'number') return null;
      return typeof c.stockRemaining === 'number'
        ? Math.max(0, c.stockRemaining)
        : Math.max(0, c.stockQuantity - (c.stockSold || 0));
    };
    const eventNodes = eventItems.slice(0, 4).map((ev) => {
      const seatsLeft = calcRemaining(ev);
      const availability =
        seatsLeft === 0
          ? 'https://schema.org/SoldOut'
          : seatsLeft !== null && seatsLeft <= 15
          ? 'https://schema.org/LimitedAvailability'
          : 'https://schema.org/InStock';
      return {
        '@type': 'Event',
        name: ev.title,
        description: ev.summary || org.tagline,
        startDate: ev.eventDateIso || undefined,
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        eventStatus: 'https://schema.org/EventScheduled',
        ...(ev.ticketCapacity ? { maximumAttendeeCapacity: ev.ticketCapacity } : {}),
        ...(seatsLeft !== null ? { remainingAttendeeCapacity: seatsLeft } : {}),
        location: {
          '@type': 'Place',
          name: ev.eventVenue || org.location || 'Kenya',
        },
        organizer: {
          '@type': 'Organization',
          name: org.name,
          url: `${base}/c/${encodeURIComponent(org.slug)}`,
        },
        offers: {
          '@type': 'Offer',
          price: String(ev.unitAmountKes || 0),
          priceCurrency: 'KES',
          availability,
          url: `${base}/c/${encodeURIComponent(org.slug)}`,
        },
      };
    });
    const productNodes = productItems.slice(0, 6).map((prod) => {
      const left = calcProductRemaining(prod);
      const availability =
        left === 0
          ? 'https://schema.org/OutOfStock'
          : left !== null && left <= 5
          ? 'https://schema.org/LimitedAvailability'
          : 'https://schema.org/InStock';
      return {
        '@type': 'Product',
        name: prod.title,
        description: prod.summary || org.tagline,
        ...(prod.sku ? { sku: prod.sku } : {}),
        offers: {
          '@type': 'Offer',
          price: String(prod.unitAmountKes || 0),
          priceCurrency: 'KES',
          availability,
          url: `${base}/c/${encodeURIComponent(org.slug)}`,
        },
      };
    });
    const graphNodes = [...eventNodes, ...productNodes];
    const jsonLd =
      isOrgLive && graphNodes.length > 0
        ? {
            '@context': 'https://schema.org',
            '@graph': graphNodes,
          }
        : undefined;
    const showPublicTotals = Boolean(org.showPublicTotals);
    const itemsHtml = orgCampaigns
      .map((c) => {
        const seatsLeft = c.itemType === 'ticket' ? calcRemaining(c) : null;
        const stockLeft = c.itemType === 'product' ? calcProductRemaining(c) : null;
        const ticketBadge =
          seatsLeft !== null && c.ticketCapacity
            ? seatsLeft === 0
              ? '<p class="mt-2 font-mono-num text-xs font-bold text-rose-700">Sold out (0 remaining)</p>'
              : `<p class="mt-2 font-mono-num text-xs font-semibold text-[#0B1026]">${seatsLeft} of ${c.ticketCapacity} tickets remaining</p>`
            : stockLeft !== null
            ? stockLeft === 0
              ? '<p class="mt-2 font-mono-num text-xs font-bold text-rose-700">Out of stock</p>'
              : `<p class="mt-2 font-mono-num text-xs font-semibold text-[#0B1026]">${stockLeft} in stock</p>`
            : '';
        const totalsLine =
          showPublicTotals && c.goalAmountKes > 0 && c.itemType !== 'product'
            ? `<p class="mt-1.5 font-mono-num text-xs text-slate-500">${escHtml(formatKes(c.raisedAmountKes))} of ${escHtml(formatKes(c.goalAmountKes))}</p>`
            : '';
        const metaLine =
          c.itemType === 'ticket' && (c.eventDateIso || c.eventVenue)
            ? `<p class="mt-1 text-xs text-slate-500">${escHtml([c.eventDateIso, c.eventVenue].filter(Boolean).join(' · '))}</p>`
            : c.itemType === 'product'
            ? `<p class="mt-1 text-xs text-slate-500">${escHtml([c.allowPickup !== false ? 'Pickup' : '', c.allowDelivery !== false ? 'Delivery' : ''].filter(Boolean).join(' · '))}</p>`
            : '';
        return `<li class="p-5 rounded-2xl bg-white border border-slate-200"><h2 class="font-bold text-lg">${escHtml(c.title)}</h2><p class="mt-1 text-sm text-slate-600">${escHtml(c.summary)}</p>${metaLine}<p class="mt-2 font-mono-num text-sm font-bold text-[#0D9488]">${c.pricingMode === 'fixed' || c.itemType === 'product' ? (c.unitAmountKes === 0 ? 'Free RSVP' : escHtml(formatKes(c.unitAmountKes))) : `From ${escHtml(formatKes(c.unitAmountKes))}`}</p>${ticketBadge}${totalsLine}</li>`;
      })
      .join('');
    const headingLabel =
      productItems.length > 0 && eventItems.length === 0
        ? 'Store Products'
        : productItems.length > 0
        ? 'Products, Tickets &amp; Items'
        : 'Available Tickets &amp; Items';
    return {
      statusCode: 200,
      title: `${org.name} – Pay via M-Pesa | FundTracka`,
      description: isOrgLive
        ? `Pay ${org.name} via M-Pesa (${org.destination.type.toUpperCase()} ${org.destination.shortCode}). ${(org.tagline || org.description || '').slice(0, 90)} Powered by FundTracka.`.replace(/\s+/g, ' ').trim()
        : isTrialExpired
        ? `${org.name} payment link is temporarily paused on FundTracka.`
        : `${org.name} workspace preview on FundTracka. Setup in progress.`,
      canonical: `${base}/c/${encodeURIComponent(org.slug)}`,
      robots: isOrgLive ? indexRobots : noindexRobots,
      jsonLd,
      bodyHtml: renderShell(`
        <p class="text-sm font-medium text-[#2563EB]">${escHtml(org.category)} · ${escHtml(org.location)}</p>
        <h1 class="mt-1 font-display text-3xl sm:text-4xl font-bold tracking-tight">${escHtml(org.name)}</h1>
        <p class="mt-3 text-base text-slate-600 max-w-2xl">${escHtml(org.tagline || org.description || '')}</p>
        <p class="mt-3 font-mono-num text-sm font-semibold text-[#0D9488]">${escHtml(destText)}</p>
        ${!isOrgLive ? `<p class="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 max-w-xl">${isTrialExpired ? 'Payments paused: the organizer free trial ended. Renew to resume M-Pesa payments.' : 'Setup Preview Mode: live M-Pesa payments open once setup is finished.'}</p>` : ''}
        ${itemsHtml ? `<section class="mt-8"><h2 class="font-display text-xl font-bold mb-3">${headingLabel}</h2><ul class="grid sm:grid-cols-2 gap-4">${itemsHtml}</ul></section>` : ''}
      `),
    };
  }

  // Private app routes (noindex, nofollow)
  if (pathname === '/start' || pathname === '/onboarding' || pathname === '/login' || pathname === '/dashboard' || pathname === '/operator') {
    const map: Record<string, { title: string; heading: string; desc: string }> = {
      '/start': { title: 'Sign Up Free – FundTracka', heading: 'Create your free FundTracka account', desc: 'Create your account in seconds, then set up your page and choose a paid plan from KES 800 when ready to go live.' },
      '/onboarding': { title: 'Sign Up Free – FundTracka', heading: 'Create your free FundTracka account', desc: 'Create your account in seconds, then set up your page and choose a paid plan from KES 800 when ready to go live.' },
      '/login': { title: 'Sign In – FundTracka', heading: 'Sign in to your workspace', desc: 'Access your FundTracka organization dashboard.' },
      '/dashboard': { title: 'Dashboard – FundTracka', heading: 'Workspace dashboard', desc: 'Set up your page, manage items, expenses, tickets, and team members.' },
      '/operator': { title: 'Operator Console – FundTracka', heading: 'Operator console', desc: 'Private platform operator console.' },
    };
    const info = map[pathname];
    return {
      statusCode: 200,
      title: info.title,
      description: info.desc,
      canonical: `${base}${pathname}`,
      robots: noindexRobots,
      bodyHtml: renderShell(`<h1 class="font-display text-3xl font-bold">${escHtml(info.heading)}</h1><p class="mt-3 text-slate-600">${escHtml(info.desc)}</p>`),
    };
  }

  return {
    statusCode: 404,
    title: 'Page Not Found – FundTracka',
    description: 'The requested page could not be found on FundTracka.',
    canonical: `${base}/`,
    robots: noindexRobots,
    bodyHtml: renderShell(`
      <h1 class="font-display text-3xl font-bold">Page not found</h1>
      <p class="mt-3 text-slate-600">We could not find that page on FundTracka.</p>
      <p class="mt-5"><a href="/" class="px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold">Go to Home Page</a></p>
    `),
  };
}
