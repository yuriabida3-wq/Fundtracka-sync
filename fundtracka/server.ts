import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  autoRegisterPayHeroChannel,
  dispatchPlatformWhatsApp,
  dispatchStkPush,
  dispatchWhatsAppReceipt,
  getIntegrationConfig,
  getNagatoSetupStatus,
  getNagatoWalletBalance,
  probeIntegrationHealth,
  queryNagatoPaymentStatus,
  registerPlatformBillingChannel,
  startNagatoSetupWizard,
  syncTransactionToNagato,
  verifyNagatoWebhookSignature,
} from './server/integrations';
import { buildOtpEmailTemplate } from './server/emailTemplates';
import { buildSeoPage } from './server/seoPages';
import { GUIDES } from './src/utils/guides';
import {
  activateOrgPlanFree,
  addExpense,
  addOrgMember,
  adjustOrgWallet,
  attachNagatoReference,
  buildCrmOverview,
  canAffordStkFee,
  canAffordWhatsAppReceipt,
  claimOperatorPassword,
  clearEmailOtp,
  consumeVerifiedEmailOtpToken,
  createEmailOtp,
  createPendingPlanPaymentTransaction,
  createPendingTransaction,
  createPendingWalletTopupTransaction,
  deleteCampaign,
  deleteCoupon,
  deleteExpense,
  evaluateCoupon,
  finalizeTransactionPaid,
  findTransactionByReference,
  getAvailableProductStock,
  getAvailableTicketSeats,
  getCampaignById,
  getDatabaseHealth,
  getDatabaseMode,
  getOperatorAuthStatus,
  getOrganizationById,
  getOrganizationBySlug,
  getOrgLiveState,
  getOrgUserById,
  getPlatformSettings,
  getPublicPlatformSettings,
  getPublicTrackedTotalKes,
  getTicketsForTransaction,
  getTransactionById,
  incrementCouponRedemption,
  initStore,
  isEmailRegistered,
  isOrgLive,
  isSlugAvailable,
  issueCrmApiKey,
  listCampaigns,
  listCoupons,
  listCrmApiKeys,
  listExpenses,
  listOrganizations,
  listOrgTeam,
  listPublicCoupons,
  listPublicEvents,
  listTicketsForOrg,
  listTransactions,
  listWalletLedger,
  listWhatsAppLogs,
  loginOperator,
  loginOrgUser,
  logPlatformWhatsAppMessage,
  markTransactionFailed,
  markTrialNoticeSent,
  recordWhatsAppCharge,
  registerOrganizationAndOwner,
  removeOrgMember,
  resetDatabaseToCleanLiveState,
  resolveSession,
  revokeCrmApiKey,
  revokeSession,
  scanEventTicket,
  serializePublicOrganization,
  shutdownStore,
  startOrExtendOrgTrial,
  updateOrganization,
  updateOrderFulfillmentStatus,
  updateOrgDestination,
  updateOrgMemberPermissions,
  updatePlatformBillingChannel,
  updatePlatformSettings,
  upsertCampaign,
  upsertCoupon,
  verifyCrmApiKey,
  verifyEmailOtp,
  voidEventTicket,
} from './server/store';
import type { FulfillmentMode, FulfillmentStatus, OrderItem } from './src/types/fundtracka';
import {
  calculateStkFeeBreakdown,
  isValidKenyanPhone,
  normalizeKenyanPhone,
} from './src/utils/fees';

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
      authToken?: string;
      sessionKind?: 'org' | 'operator';
      sessionUserId?: string;
      sessionOrgId?: string;
    }
  }
}

const PORT = Number(process.env.PORT || 3100);
const isProduction = process.env.NODE_ENV === 'production';

function extractBearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim() || undefined;
}

function attachAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractBearer(req);
  req.authToken = token;
  const session = resolveSession(token);
  if (session) {
    req.sessionKind = session.kind;
    req.sessionUserId = session.userId;
    req.sessionOrgId = session.orgId;
  }
  next();
}

function requireOrgAuth(req: Request, res: Response, next: NextFunction) {
  if (req.sessionKind !== 'org' || !req.sessionOrgId || !req.sessionUserId) {
    res.status(401).json({ error: 'Please sign in to your organization dashboard.' });
    return;
  }
  next();
}

function requireOperatorAuth(req: Request, res: Response, next: NextFunction) {
  if (req.sessionKind !== 'operator') {
    res.status(401).json({ error: 'Operator CRM sign-in required.' });
    return;
  }
  next();
}

function requireCrmApiKey(req: Request, res: Response, next: NextFunction) {
  const apiKey = String(req.headers['x-fundtracka-key'] || '').trim();
  if (!verifyCrmApiKey(apiKey) && req.sessionKind !== 'operator') {
    res.status(401).json({ error: 'Valid X-FundTracka-Key header or operator session required.' });
    return;
  }
  next();
}

function asyncRoute(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res)).catch(next);
  };
}

function isSafeImageUrl(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  if (s.startsWith('/images/') || s.startsWith('/uploads/')) return true;
  try {
    return new URL(s).protocol === 'https:';
  } catch {
    return false;
  }
}

export function inspectUploadedImage(
  rawBase64: unknown,
  claimedMimeType?: unknown
): { ok: true; buffer: Buffer; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; ext: '.jpg' | '.png' | '.webp' } | { ok: false; error: string } {
  if (typeof rawBase64 !== 'string' || !rawBase64.trim()) {
    return { ok: false, error: 'Upload a valid JPG, PNG, or WebP image.' };
  }
  const stripped = rawBase64
    .trim()
    .replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '')
    .replace(/\s+/g, '');

  if (!stripped || stripped.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
    return { ok: false, error: 'Invalid base64-encoded image payload.' };
  }

  const buf = Buffer.from(stripped, 'base64');
  if (buf.length < 12 || buf.length > 6 * 1024 * 1024) {
    return { ok: false, error: 'Image must be a valid file smaller than 6 MB.' };
  }

  const headSnippet = buf.subarray(0, Math.min(512, buf.length)).toString('utf8').toLowerCase();
  if (
    headSnippet.includes('<svg') ||
    headSnippet.includes('<?xml') ||
    headSnippet.includes('<html') ||
    headSnippet.includes('<script') ||
    headSnippet.includes('<!doctype')
  ) {
    return { ok: false, error: 'Active markup or SVG payloads are not permitted.' };
  }

  let detected: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; ext: '.jpg' | '.png' | '.webp' } | null = null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    detected = { mimeType: 'image/jpeg', ext: '.jpg' };
  } else if (
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    detected = { mimeType: 'image/png', ext: '.png' };
  } else if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    detected = { mimeType: 'image/webp', ext: '.webp' };
  }

  if (!detected) {
    return { ok: false, error: 'File content does not match a valid JPG, PNG, or WebP signature.' };
  }

  const claimed = typeof claimedMimeType === 'string' ? claimedMimeType.trim().toLowerCase() : '';
  if (claimed && claimed !== detected.mimeType) {
    return { ok: false, error: 'Uploaded image content does not match declared MIME type.' };
  }

  return { ok: true, buffer: buf, mimeType: detected.mimeType, ext: detected.ext };
}

const rateBuckets = new Map<string, { count: number; resetAtMs: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
      .split(',')[0]
      .trim();
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || now > existing.resetAtMs) {
      rateBuckets.set(key, { count: 1, resetAtMs: now + windowMs });
      next();
      return;
    }
    if (existing.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    existing.count += 1;
    next();
  };
}

async function deliverEmailOtpViaResend(email: string, code: string): Promise<boolean> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (process.env.OTP_FROM_EMAIL || 'noreply@fundtracka.store').trim();
  if (!apiKey) return false;
  const settings = getPlatformSettings();
  const supportEmail = settings.siteContent?.supportEmail || 'support@fundtracka.store';
  const appUrl = (process.env.APP_URL || 'https://fundtracka.store').trim();
  const template = buildOtpEmailTemplate({
    code,
    expiresMinutes: 10,
    recipientEmail: email,
    supportEmail,
    appUrl,
  });
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `FundTracka <${fromEmail}>`,
      to: [email],
      reply_to: supportEmail,
      subject: template.subject,
      text: template.text,
      html: template.html,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    console.warn(`[otp] Resend rejected email delivery (HTTP ${res.status})`);
  }
  return res.ok;
}

function escapeHtmlAttr(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function buildDynamicHtml(
  templateHtml: string,
  req: Request
): { html: string; statusCode: number } {
  const hostBase = (process.env.APP_URL || `${req.protocol}://${req.get('host') || 'fundtracka.store'}`).replace(
    /\/+$/,
    ''
  );
  let slug = '';
  if (req.path.startsWith('/c/')) {
    try {
      slug = decodeURIComponent(req.path.slice(3).split('/')[0] || '');
    } catch {
      slug = '';
    }
  }
  const org = slug ? getOrganizationBySlug(slug) : undefined;
  const orgCampaigns = org
    ? listCampaigns(org.id, false).map((c) => {
        const base = org.showPublicTotals ? c : { ...c, raisedAmountKes: 0, goalAmountKes: 0 };
        if (c.itemType === 'ticket' && c.ticketCapacity) {
          const seats = getAvailableTicketSeats(c.id);
          return {
            ...base,
            ticketsRemaining: seats.remaining ?? Math.max(0, c.ticketCapacity - (c.ticketsSold || 0)),
          };
        }
        if (c.itemType === 'product' && typeof c.stockQuantity === 'number') {
          const stock = getAvailableProductStock(c.id);
          return {
            ...base,
            stockRemaining: stock.remaining ?? Math.max(0, c.stockQuantity - (c.stockSold || 0)),
          };
        }
        return base;
      })
    : [];
  const publicOrgs = req.path === '/' ? listOrganizations() : [];

  const settings = getPlatformSettings();
  const seo = buildSeoPage({
    pathname: req.path,
    query: (req.query || {}) as Record<string, unknown>,
    baseUrl: hostBase,
    settings,
    org,
    orgCampaigns,
    publicOrgs,
  });

  const safeTitle = escapeHtmlAttr(seo.title);
  const safeDesc = escapeHtmlAttr(seo.description);
  const safeCanonical = escapeHtmlAttr(seo.canonical);
  const safeRobots = escapeHtmlAttr(seo.robots);
  const orgShareImg =
    org?.heroImageUrl && isSafeImageUrl(org.heroImageUrl)
      ? org.heroImageUrl
      : org?.logoUrl && isSafeImageUrl(org.logoUrl)
      ? org.logoUrl
      : '';
  const rawOgImg = orgShareImg || settings.siteContent?.ogShareImageUrl || '/images/event-gathering.jpg';
  const absoluteOgImg = rawOgImg.startsWith('http')
    ? rawOgImg
    : `${hostBase}${rawOgImg.startsWith('/') ? '' : '/'}${rawOgImg}`;
  const safeOgImg = escapeHtmlAttr(absoluteOgImg);

  const isHomeAlias =
    req.path === '/' ||
    req.path === '' ||
    req.path === '/simulator' ||
    req.path === '/journey' ||
    req.path === '/businesses';

  let html = templateHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${safeRobots}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${safeCanonical}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${safeCanonical}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeOgImg}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeOgImg}" />`
    );

  if (!isHomeAlias && seo.jsonLd) {
    html = html.replace(
      /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
      () =>
        `<script type="application/ld+json">${JSON.stringify(seo.jsonLd).replace(/<\//g, '<\\/')}</script>`
    );
  }

  html = html.replace('<div id="root"></div>', () => `<div id="root">${seo.bodyHtml}</div>`);

  return { html, statusCode: seo.statusCode };
}

async function sendLifecycleWhatsApp(
  kind: 'welcome' | 'trial_live' | 'trial_reminder' | 'trial_expired' | 'plan_activated',
  org: ReturnType<typeof getOrganizationById>,
  extra?: { ownerName?: string; planLabel?: string }
): Promise<void> {
  if (!org || !org.contactPhone?.trim()) return;
  const settings = getPlatformSettings();
  if (settings.lifecycleWhatsappEnabled === false) return;
  const base = (process.env.APP_URL || 'https://fundtracka.store').replace(/\/+$/, '');
  const link = `${base}/c/${org.slug}`;
  const trialDays = String(settings.trialDays ?? 7);
  const trialEnd = org.trialEndsAtMs
    ? new Date(org.trialEndsAtMs).toLocaleDateString('en-KE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : `${trialDays} days`;
  const templateMap: Record<typeof kind, string> = {
    welcome:
      settings.welcomeWhatsappTemplate ||
      'Welcome to FundTracka, {name}! Your workspace "{org}" ({link}) is ready. Connect your M-Pesa Till or Paybill inside Setup to unlock your {trialDays}-day free trial.',
    trial_live:
      settings.trialLiveWhatsappTemplate ||
      'Your FundTracka page "{org}" is now live! Share {link} so customers can click and pay via M-Pesa. Your {trialDays}-day free trial runs until {trialEnd}.',
    trial_reminder:
      settings.trialReminderWhatsappTemplate ||
      'Heads up {name}: your FundTracka free trial for "{org}" ends on {trialEnd}. Pick a plan inside your dashboard so {link} stays live without interruption.',
    trial_expired:
      settings.trialExpiredWhatsappTemplate ||
      'Your FundTracka free trial for "{org}" has ended and {link} is temporarily paused. Sign in to choose a plan (or apply a coupon) to resume payments right away.',
    plan_activated:
      settings.planActivatedWhatsappTemplate ||
      'Thank you {name}! Your {plan} for "{org}" is active. Your payment link {link} is live and ready for M-Pesa payments.',
  };
  const ownerName = extra?.ownerName || org.name;
  const messageText = templateMap[kind]
    .replaceAll('{name}', ownerName)
    .replaceAll('{org}', org.name)
    .replaceAll('{link}', link)
    .replaceAll('{trialDays}', trialDays)
    .replaceAll('{trialEnd}', trialEnd)
    .replaceAll('{plan}', extra?.planLabel || 'FundTracka Plan');

  const res = await dispatchPlatformWhatsApp({
    recipientPhone: org.contactPhone,
    messageText,
    idempotencyKey: `ft-life-${kind}-${org.id}-${org.trialEndsAtMs || 0}`,
  });
  logPlatformWhatsAppMessage({
    orgId: org.id,
    orgName: org.name,
    recipientPhone: org.contactPhone,
    eventTag: `lifecycle:${kind}`,
    messagePreview: messageText,
    status: res.status,
  });
}

async function sweepTrialNotifications(): Promise<void> {
  const now = Date.now();
  const twoDaysMs = 48 * 60 * 60 * 1000;
  for (const org of listOrganizations()) {
    if (org.planStatus !== 'trial' || !org.trialEndsAtMs) continue;
    const msLeft = org.trialEndsAtMs - now;
    if (msLeft <= 0 && !org.trialExpiredNotifiedAtMs) {
      markTrialNoticeSent(org.id, 'expired');
      await sendLifecycleWhatsApp('trial_expired', org).catch(() => undefined);
    } else if (msLeft > 0 && msLeft <= twoDaysMs && !org.trialReminderSentAtMs) {
      markTrialNoticeSent(org.id, 'reminder');
      await sendLifecycleWhatsApp('trial_reminder', org).catch(() => undefined);
    }
  }
}

async function startServer() {
  const dbMode = await initStore();
  console.log(`FundTracka store initialized (${dbMode})`);

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // Canonical domain redirect: www.fundtracka.store -> fundtracka.store
  app.use((req, res, next) => {
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const hostname = rawHost.replace(/:\d+$/, '');
    if (hostname === 'www.fundtracka.store') {
      res.redirect(301, `https://fundtracka.store${req.originalUrl || '/'}`);
      return;
    }
    next();
  });
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });
  app.use(
    express.json({
      limit: '12mb',
      verify: (req, _res, buf) => {
        (req as Request).rawBody = buf;
      },
    })
  );
  app.use(attachAuth);

  // Uploaded campaign photos directory
  const APP_ROOT = process.env.FUNDTRACKA_ROOT
    ? path.resolve(process.env.FUNDTRACKA_ROOT)
    : process.cwd();
  const UPLOADS_DIR = path.join(APP_ROOT, 'data', 'uploads');
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      maxAge: '14d',
      setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
    })
  );

  // Dynamic robots.txt, sitemap.xml, and llms.txt / llms-full.txt (SEO + AEO)
  app.get('/robots.txt', (_req, res) => {
    const base = (process.env.APP_URL || 'https://fundtracka.store').replace(/\/+$/, '');
    const disallowLines = [
      'Disallow: /api/',
      'Disallow: /operator',
      'Disallow: /dashboard',
      'Disallow: /login',
      'Disallow: /start',
      'Disallow: /onboarding',
      'Disallow: /pay',
    ];
    const txt = [
      'User-agent: *',
      'Allow: /',
      ...disallowLines,
      '',
      'User-agent: OAI-SearchBot',
      'Allow: /',
      ...disallowLines,
      '',
      'User-agent: ChatGPT-User',
      'Allow: /',
      ...disallowLines,
      '',
      'User-agent: PerplexityBot',
      'Allow: /',
      ...disallowLines,
      '',
      'User-agent: ClaudeBot',
      'Allow: /',
      ...disallowLines,
      '',
      'User-agent: Google-Extended',
      'Allow: /',
      ...disallowLines,
      '',
      `Sitemap: ${base}/sitemap.xml`,
      `LLMs-Txt: ${base}/llms.txt`,
    ].join('\n');
    res.type('text/plain').send(txt);
  });

  app.get('/sitemap.xml', (_req, res) => {
    const base = (process.env.APP_URL || 'https://fundtracka.store').replace(/\/+$/, '');
    const staticPages = [
      { path: '/', changefreq: 'weekly', priority: '1.0' },
      { path: '/pricing', changefreq: 'monthly', priority: '0.9' },
      { path: '/tools/mpesa-qr-poster', changefreq: 'monthly', priority: '0.9' },
      { path: '/guides', changefreq: 'weekly', priority: '0.8' },
      ...GUIDES.map((g) => ({ path: g.path, changefreq: 'monthly', priority: '0.8' })),
      { path: '/about', changefreq: 'monthly', priority: '0.7' },
      { path: '/contact', changefreq: 'monthly', priority: '0.6' },
      { path: '/privacy', changefreq: 'yearly', priority: '0.5' },
    ];
    const staticUrls = staticPages
      .map(
        (p) =>
          `  <url><loc>${escapeHtmlAttr(`${base}${p.path}`)}</loc><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`
      )
      .join('\n');
    const liveOrgs = listOrganizations().filter((o) => isOrgLive(o));
    const orgUrls = liveOrgs
      .map(
        (org) =>
          `  <url><loc>${escapeHtmlAttr(`${base}/c/${encodeURIComponent(org.slug)}`)}</loc><changefreq>daily</changefreq><priority>0.8</priority></url>`
      )
      .join('\n');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${staticUrls}\n${orgUrls}\n</urlset>`;
    res.type('application/xml').send(xml);
  });

  app.get(['/llms.txt', '/llms-full.txt'], (req, res) => {
    const base = (process.env.APP_URL || 'https://fundtracka.store').replace(/\/+$/, '');
    const s = getPublicPlatformSettings();
    const orgs = listOrganizations()
      .filter((o) => isOrgLive(o))
      .slice(0, 12)
      .map((o) => `- [${o.name}](${base}/c/${encodeURIComponent(o.slug)}): ${o.tagline} (${o.location})`)
      .join('\n');

    if (req.path === '/llms.txt') {
      res.type('text/markdown; charset=utf-8').send(
        [
          `# FundTracka (${base})`,
          '',
          `> Click-and-pay M-Pesa payment links and event ticketing with QR door check-in for Kenya. Payments settle directly to your own Buy Goods Till or Paybill. Free 7-day launch trial.`,
          '',
          '## Key Facts',
          '- **Direct Settlement**: Payments go directly into each organization’s own M-Pesa Buy Goods Till or Paybill.',
          '- **Teams & Governance**: Unlimited team accounts with granular leader-controlled permissions, including Read-Only mode for treasurers/auditors.',
          '- **Expenses & Reports**: Track raised income vs. expenses and export full CSV / print-ready accountability reports.',
          `- **Plans**: Event Pass KES ${s.eventPlanKes}/event, Organization KES ${s.monthlyPlanKes}/mo, Business Pro KES ${s.businessPlanKes}/mo (Annual billing saves 20%). 7-day free launch trial on new Till/Paybill setups + promo coupons at checkout.`,
          `- **Event Ticketing & Door Scanner**: Included inside packages with zero per-ticket percentage cut (Free RSVP passes KES 0), KES 0 withdrawal fees, live remaining ticket counts, instant direct M-Pesa settlement, and built-in single-use QR gate scanner.`,
          `- **Customizable & Private Links**: Choose custom colors, cover banners, and layout themes. Collected money totals stay private in owner analytics unless explicitly opted in.`,
          `- **Service Wallet & WhatsApp**: Prepaid service wallet starts at KES 0.00 (minimum top-up KES 200) for transaction fees and optional customer WhatsApp receipts at KES ${s.whatsappUnitFeeKes.toFixed(2)}/msg; account/trial alerts are free.`,
          '',
          '## Guides & Tools',
          `- [Free M-Pesa QR Poster Generator](${base}/tools/mpesa-qr-poster): Printable poster opening a mobile payment guide (not an official Safaricom QR).`,
          `- [Pricing](${base}/pricing): Exact KES plans and tiered processing fee schedule.`,
          ...GUIDES.map((g) => `- [${g.title}](${base}${g.path}): ${g.description}`),
          '',
          '## Public Directory Examples',
          orgs,
          '',
          `- Full Details: ${base}/llms-full.txt`,
          `- Sitemap: ${base}/sitemap.xml`,
        ].join('\n')
      );
      return;
    }

    res.type('text/markdown; charset=utf-8').send(
      [
        `# FundTracka Complete Reference (${base})`,
        '',
        '## What FundTracka Does',
        'FundTracka turns any Kenyan M-Pesa Buy Goods Till or Paybill into a customizable click-and-pay link and QR payment portal with instant M-Pesa STK checkout, branded digital receipts, single-use QR event tickets + live Door Cam Scanner, live remaining ticket counts, custom link themes & cover banners, landlord unit rosters, optional WhatsApp confirmations, expense logging, and multi-user access permissions. Payment links keep collected money totals private in dashboard analytics by default.',
        '',
        '## Pricing & Launch Trial',
        `- Free ${s.trialDays ?? 7}-day launch trial once you link your Till or Paybill (promo coupons supported at checkout).`,
        `- Event Pass: KES ${s.eventPlanKes} per event (includes public event listing, single-use QR tickets, live remaining pass counts & Door Cam Scanner — zero extra per-ticket percentage cut)`,
        `- Organization: KES ${s.monthlyPlanKes}/month (20% discount annually)`,
        `- Business Pro: KES ${s.businessPlanKes}/month (20% discount annually)`,
        `- Prepaid Service Wallet: Minimum top-up KES 200 (starts at KES 0.00); tiered per-transaction service fees (Free RSVP passes KES 0)`,
        `- Optional WhatsApp Receipts: KES ${s.whatsappUnitFeeKes.toFixed(2)} per delivered message (can be paused anytime in Overview, Wallet, or Settings); account & trial alerts are free.`,
        '',
        '## Security & Privacy',
        '- Registration requires 6-digit Email OTP verification.',
        '- Event QR tickets are cryptographically randomized and strictly single-use at gate scan.',
        '- Passwords hashed server-side with scrypt; API keys hashed with SHA-256.',
        '- Collected money totals stay private in dashboard analytics by default unless an organizer opts in.',
        '- Public responses never expose internal wholesale costs or private analytics.',
        '',
        '## Active Public Organizations',
        orgs,
      ].join('\n')
    );
  });

  const api = express.Router();

  /* ---------- Public Health & Pricing ---------- */
  api.get(
    '/health',
    asyncRoute(async (_req, res) => {
      const [status, dbHealth] = await Promise.all([
        probeIntegrationHealth(false, getPlatformSettings()),
        getDatabaseHealth(),
      ]);
      const overallOk = status.ok && dbHealth.healthy;
      res.status(overallOk ? 200 : 503).json({
        ...status,
        ok: overallOk,
        databaseMode: dbHealth.mode,
      });
    })
  );

  api.get('/pricing', (_req, res) => {
    res.json({
      settings: getPublicPlatformSettings(),
      publicCoupons: listPublicCoupons(),
    });
  });

  api.get('/pricing/calculate', (req, res) => {
    const amount = Number(req.query.amount || 0);
    const settings = getPlatformSettings();
    const breakdown = calculateStkFeeBreakdown(amount, settings.markupTiers);
    res.json({
      breakdown,
      whatsappUnitFeeKes: settings.whatsappUnitFeeKes,
    });
  });

  api.get('/slugs/check', (req, res) => {
    const slug = String(req.query.slug || '');
    res.json({ available: isSlugAvailable(slug) });
  });

  /* ---------- Public Stats, Showcase & Listed Events ---------- */
  api.get('/public/events', (_req, res) => {
    res.json({
      events: listPublicEvents(),
    });
  });

  api.get('/public/stats', (_req, res) => {
    res.json({
      totalTrackedKes: getPublicTrackedTotalKes(),
      settings: getPublicPlatformSettings(),
      publicCoupons: listPublicCoupons(),
    });
  });

  api.get('/public/showcase', (_req, res) => {
    const orgs = listOrganizations().filter(
      (o) => o.planStatus === 'active' && Boolean(o.destination.shortCode.trim())
    );
    const showcase = orgs.slice(0, 6).map((org) => {
      const campaigns = listCampaigns(org.id, false);
      const showTotals = Boolean(org.showPublicTotals);
      const totalRaisedKes = showTotals ? campaigns.reduce((sum, c) => sum + c.raisedAmountKes, 0) : 0;
      const totalContributors = campaigns.reduce((sum, c) => sum + c.contributorCount, 0);
      const rawFeatured = campaigns.find((c) => c.featured) || campaigns[0] || null;
      const featuredCampaign = rawFeatured
        ? {
            ...(showTotals ? rawFeatured : { ...rawFeatured, raisedAmountKes: 0, goalAmountKes: 0 }),
            ...(rawFeatured.itemType === 'ticket' && rawFeatured.ticketCapacity
              ? { ticketsRemaining: getAvailableTicketSeats(rawFeatured.id).remaining }
              : {}),
          }
        : null;
      return {
        org: serializePublicOrganization(org),
        featuredCampaign,
        totalRaisedKes,
        totalContributors,
        campaignCount: campaigns.length,
      };
    });
    res.json({
      showcase,
      totalTrackedKes: getPublicTrackedTotalKes(),
      settings: getPublicPlatformSettings(),
      publicCoupons: listPublicCoupons(),
    });
  });

  api.get('/public/orgs/:slug', (req, res) => {
    const org = getOrganizationBySlug(String(req.params.slug || ''));
    if (!org) {
      res.status(404).json({ error: 'Organization page not found.' });
      return;
    }
    const campaigns = listCampaigns(org.id, false);
    const paidTxs = listTransactions(org.id).filter(
      (t) => t.status === 'paid' && (!t.kind || t.kind === 'campaign_payment')
    );
    const orgExpenses = listExpenses(org.id);
    const showTotals = Boolean(org.showPublicTotals);
    const totalRaisedKes = campaigns.reduce((s, c) => s + c.raisedAmountKes, 0);
    const totalExpensesKes = orgExpenses.reduce((s, e) => s + e.amountKes, 0);
    const totalTicketsSold = campaigns
      .filter((c) => c.itemType === 'ticket')
      .reduce((s, c) => s + (c.ticketsSold ?? c.contributorCount), 0);
    const campaignsWithSeats = campaigns.map((c) => {
      const base = showTotals ? c : { ...c, raisedAmountKes: 0, goalAmountKes: 0 };
      if (c.itemType === 'ticket' && c.ticketCapacity) {
        const seats = getAvailableTicketSeats(c.id);
        return {
          ...base,
          ticketsRemaining: seats.remaining ?? Math.max(0, c.ticketCapacity - (c.ticketsSold || 0)),
        };
      }
      if (c.itemType === 'product' && typeof c.stockQuantity === 'number') {
        const stock = getAvailableProductStock(c.id);
        return {
          ...base,
          stockRemaining: stock.remaining ?? Math.max(0, c.stockQuantity - (c.stockSold || 0)),
        };
      }
      return base;
    });

    res.json({
      organization: serializePublicOrganization(org),
      campaigns: campaignsWithSeats,
      recentContributors: showTotals
        ? paidTxs.slice(0, 12).map((t) => ({
            id: t.id,
            payerName: t.payerName,
            campaignTitle: t.campaignTitle,
            amountKes: t.grossAmountKes,
            verifiedAtMs: t.verifiedAtMs || t.createdAtMs,
            unitRef: t.unitRef,
          }))
        : [],
      stats: showTotals
        ? {
            totalRaisedKes,
            totalExpensesKes,
            netBalanceKes: totalRaisedKes - totalExpensesKes,
            totalTransactions: paidTxs.length,
            totalContributors: campaigns.reduce((s, c) => s + c.contributorCount, 0),
            totalTicketsSold,
          }
        : {
            totalContributors: campaigns.reduce((s, c) => s + c.contributorCount, 0),
            totalTicketsSold,
          },
    });
  });

  /* ---------- Public Checkout & STK Push (plus Ticket QR Pass Issuance & Product Cart Orders) ---------- */
  api.post(
    '/payments/initiate',
    asyncRoute(async (req, res) => {
      const {
        orgSlug,
        campaignId,
        amountKes,
        payerName,
        payerPhone,
        unitRef,
        quantity,
        orderItems: rawOrderItems,
        fulfillmentMode: rawFulfillmentMode,
        deliveryAddress: rawDeliveryAddress,
        deliveryLat: rawDeliveryLat,
        deliveryLng: rawDeliveryLng,
        deliveryNotes: rawDeliveryNotes,
      } = req.body || {};
      const org = getOrganizationBySlug(String(orgSlug || ''));
      if (!org) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }
      const liveState = getOrgLiveState(org);
      if (!liveState.isLive) {
        const msg =
          liveState.pausedReason === 'trial_expired'
            ? 'This payment link is paused because the free trial ended. The organizer needs to choose a plan to resume M-Pesa payments.'
            : 'This page is still in setup mode. The owner needs to connect their Till or Paybill using the Setup Wizard before accepting live payments.';
        res.status(liveState.pausedReason === 'trial_expired' ? 402 : 403).json({ error: msg });
        return;
      }

      const hasMultiItems = Array.isArray(rawOrderItems) && rawOrderItems.length > 0;
      let campaign = hasMultiItems ? undefined : getCampaignById(String(campaignId || ''));
      let isProductOrder = false;
      let validatedOrderItems: OrderItem[] | undefined;
      let subtotalKes = 0;
      let deliveryFeeKes = 0;
      let fulfillmentMode: FulfillmentMode | undefined;
      let deliveryAddress: string | undefined;
      let deliveryLat: number | undefined;
      let deliveryLng: number | undefined;
      let deliveryNotes: string | undefined;

      if (hasMultiItems) {
        if (rawOrderItems.length > 25) {
          res.status(400).json({ error: 'Order cannot contain more than 25 distinct products.' });
          return;
        }
        isProductOrder = true;
        const merged = new Map<string, number>();
        for (const row of rawOrderItems) {
          const cid = String(row?.campaignId || '').trim();
          const q = Math.round(Number(row?.quantity || 0));
          if (!cid || !Number.isInteger(q) || q < 1 || q > 50) {
            res.status(400).json({ error: 'Each product order item must include a valid quantity (1–50).' });
            return;
          }
          merged.set(cid, Math.min(50, (merged.get(cid) || 0) + q));
        }

        const built: OrderItem[] = [];
        let allowPickupAll = org.storePickupEnabled ?? true;
        let allowDeliveryAll = org.storeDeliveryEnabled ?? true;
        for (const [cid, q] of merged.entries()) {
          const prod = getCampaignById(cid);
          if (!prod || prod.orgId !== org.id || !prod.published || prod.itemType !== 'product') {
            res.status(404).json({ error: 'One or more products in your bag are no longer available.' });
            return;
          }
          if (typeof prod.stockQuantity === 'number') {
            const stock = getAvailableProductStock(prod.id);
            if (stock.remaining !== null && q > stock.remaining) {
              res.status(409).json({
                error:
                  stock.remaining === 0
                    ? `${prod.title} is currently out of stock.`
                    : `Only ${stock.remaining} left in stock for ${prod.title}.`,
              });
              return;
            }
          }
          if (prod.allowPickup === false) allowPickupAll = false;
          if (prod.allowDelivery === false) allowDeliveryAll = false;
          const unitPrice = Math.max(0, Math.round(prod.unitAmountKes));
          if (unitPrice < 1) {
            res.status(400).json({ error: `${prod.title} does not have a valid price set.` });
            return;
          }
          const lineTotal = unitPrice * q;
          subtotalKes += lineTotal;
          built.push({
            campaignId: prod.id,
            title: prod.title,
            sku: prod.sku,
            unitPriceKes: unitPrice,
            quantity: q,
            lineTotalKes: lineTotal,
            imageUrl: prod.imageUrl,
          });
          if (!campaign) campaign = prod;
        }
        validatedOrderItems = built;
        if (rawFulfillmentMode !== 'pickup' && rawFulfillmentMode !== 'delivery') {
          res.status(400).json({ error: 'Choose either Pickup or Delivery for your order.' });
          return;
        }
        fulfillmentMode = rawFulfillmentMode;
        if (fulfillmentMode === 'pickup' && !allowPickupAll) {
          res.status(400).json({ error: 'Store pickup is not enabled for one or more items in your bag.' });
          return;
        }
        if (fulfillmentMode === 'delivery' && !allowDeliveryAll) {
          res.status(400).json({ error: 'Delivery is not enabled for one or more items in your bag.' });
          return;
        }
        if (fulfillmentMode === 'delivery') {
          const cleanAddr = String(rawDeliveryAddress || '').trim().slice(0, 240);
          if (cleanAddr.length < 3) {
            res.status(400).json({ error: 'Select your county and enter your delivery location.' });
            return;
          }
          deliveryAddress = cleanAddr;
          deliveryFeeKes = Math.max(0, Math.round(org.storeDeliveryFeeKes ?? 0));
          const hasLat = rawDeliveryLat !== undefined && rawDeliveryLat !== null && rawDeliveryLat !== '';
          const hasLng = rawDeliveryLng !== undefined && rawDeliveryLng !== null && rawDeliveryLng !== '';
          if (hasLat || hasLng) {
            const lat = Number(rawDeliveryLat);
            const lng = Number(rawDeliveryLng);
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
              res.status(400).json({ error: 'Invalid delivery GPS coordinates.' });
              return;
            }
            deliveryLat = Number(lat.toFixed(6));
            deliveryLng = Number(lng.toFixed(6));
          }
        }
        if (rawDeliveryNotes) {
          deliveryNotes = String(rawDeliveryNotes).trim().slice(0, 240) || undefined;
        }
      } else {
        if (!campaign || campaign.orgId !== org.id || !campaign.published) {
          res.status(404).json({ error: 'Campaign not found or unpublished.' });
          return;
        }
        if (campaign.itemType === 'product') {
          isProductOrder = true;
          const q = Math.max(1, Math.min(50, Math.round(Number(quantity) || 1)));
          if (typeof campaign.stockQuantity === 'number') {
            const stock = getAvailableProductStock(campaign.id);
            if (stock.remaining !== null && q > stock.remaining) {
              res.status(409).json({
                error:
                  stock.remaining === 0
                    ? `${campaign.title} is currently out of stock.`
                    : `Only ${stock.remaining} left in stock for ${campaign.title}.`,
              });
              return;
            }
          }
          const unitPrice = Math.max(0, Math.round(campaign.unitAmountKes));
          subtotalKes = unitPrice * q;
          validatedOrderItems = [
            {
              campaignId: campaign.id,
              title: campaign.title,
              sku: campaign.sku,
              unitPriceKes: unitPrice,
              quantity: q,
              lineTotalKes: subtotalKes,
              imageUrl: campaign.imageUrl,
            },
          ];
          const requestedMode: FulfillmentMode =
            rawFulfillmentMode === 'delivery' ? 'delivery' : 'pickup';
          const pickupOk = (org.storePickupEnabled ?? true) && campaign.allowPickup !== false;
          const deliveryOk = (org.storeDeliveryEnabled ?? true) && campaign.allowDelivery !== false;
          if (requestedMode === 'delivery') {
            if (!deliveryOk) {
              res.status(400).json({ error: 'Delivery is not enabled for this product.' });
              return;
            }
            const cleanAddr = String(rawDeliveryAddress || '').trim().slice(0, 240);
            if (cleanAddr.length < 3) {
              res.status(400).json({ error: 'Select your county and enter your delivery location.' });
              return;
            }
            deliveryAddress = cleanAddr;
            deliveryFeeKes = Math.max(0, Math.round(org.storeDeliveryFeeKes ?? 0));
            const hasLat = rawDeliveryLat !== undefined && rawDeliveryLat !== null && rawDeliveryLat !== '';
            const hasLng = rawDeliveryLng !== undefined && rawDeliveryLng !== null && rawDeliveryLng !== '';
            if (hasLat || hasLng) {
              const lat = Number(rawDeliveryLat);
              const lng = Number(rawDeliveryLng);
              if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
                res.status(400).json({ error: 'Invalid delivery GPS coordinates.' });
                return;
              }
              deliveryLat = Number(lat.toFixed(6));
              deliveryLng = Number(lng.toFixed(6));
            }
          } else if (!pickupOk) {
            res.status(400).json({ error: 'Store pickup is not enabled for this product.' });
            return;
          }
          fulfillmentMode = requestedMode;
          if (rawDeliveryNotes) {
            deliveryNotes = String(rawDeliveryNotes).trim().slice(0, 240) || undefined;
          }
        }
      }

      if (!campaign) {
        res.status(404).json({ error: 'Item not found.' });
        return;
      }

      const isTicket = !isProductOrder && campaign.itemType === 'ticket';
      const qty = isTicket
        ? Math.max(1, Math.min(10, Math.round(Number(quantity) || 1)))
        : isProductOrder && validatedOrderItems
        ? validatedOrderItems.reduce((s, item) => s + item.quantity, 0)
        : 1;
      if (isTicket && campaign.ticketCapacity) {
        const seats = getAvailableTicketSeats(campaign.id);
        if (seats.remaining !== null && qty > seats.remaining) {
          res.status(409).json({
            error:
              seats.remaining === 0
                ? 'Sorry, all remaining tickets are currently reserved or sold out!'
                : `Only ${seats.remaining} ticket(s) remaining.`,
          });
          return;
        }
      }

      const isFreeTicket = isTicket && campaign.unitAmountKes === 0;
      const cleanAmount = isProductOrder
        ? Math.round(subtotalKes + deliveryFeeKes)
        : isFreeTicket
        ? 0
        : campaign.pricingMode === 'fixed' && campaign.unitAmountKes > 0
        ? Math.round(campaign.unitAmountKes * qty)
        : Math.round(Number(amountKes || 0));

      if (!isFreeTicket && (!Number.isFinite(cleanAmount) || cleanAmount < 10 || cleanAmount > 500000)) {
        res.status(400).json({ error: 'Enter an amount between KES 10 and KES 500,000.' });
        return;
      }
      if (!isValidKenyanPhone(String(payerPhone || ''))) {
        res.status(400).json({ error: 'Enter a valid Kenyan M-Pesa number (07XX or 01XX).' });
        return;
      }

      // Check service wallet balance for transaction costs BEFORE making any external Nagato calls
      if (!isFreeTicket) {
        const feeEstimate = calculateStkFeeBreakdown(cleanAmount, getPlatformSettings().markupTiers);
        if (feeEstimate.totalWalletFeeKes > 0) {
          const walletCheck = canAffordStkFee(org.id, feeEstimate.totalWalletFeeKes);
          if (!walletCheck.ok) {
            res.status(402).json({
              error: `This organization's FundTracka service wallet needs a top-up for M-Pesa transaction costs (available KES ${Math.max(0, walletCheck.availableAfterHoldsKes).toFixed(2)}, fee needed KES ${walletCheck.requiredKes.toFixed(2)}).`,
            });
            return;
          }
        }
      }

      const cfg = getIntegrationConfig();
      // In Nagato mode, ensure org's PayHero channel mapping exists before sending STK push
      let activeOrg = org;
      if (
        !isFreeTicket &&
        cfg.paymentMode === 'nagato' &&
        (org.destination.channelStatus === 'pending' ||
          (org.destination.channelStatus !== 'verified' && !org.destination.payheroChannelId))
      ) {
        try {
          const reg = await autoRegisterPayHeroChannel(org, org.destination);
          const updatedDest = updateOrgDestination(org.id, {
            ...org.destination,
            payheroChannelId: reg.channelId || org.destination.payheroChannelId,
            channelStatus: reg.status,
            registeredAtMs: Date.now(),
          });
          activeOrg = updatedDest?.org || org;
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Could not register this business Till or Paybill with M-Pesa gateway. Please try again.';
          res.status(502).json({ error: msg });
          return;
        }
      }

      const tx = createPendingTransaction({
        org: activeOrg,
        campaign,
        payerName: String(payerName || 'Supporter'),
        payerPhone: normalizeKenyanPhone(String(payerPhone)),
        unitRef: unitRef ? String(unitRef).slice(0, 80) : undefined,
        quantity: qty,
        amountKes: cleanAmount,
        mode: cfg.paymentMode,
        ...(isProductOrder
          ? {
              isProductOrder: true,
              orderItems: validatedOrderItems,
              subtotalKes,
              deliveryFeeKes,
              fulfillmentMode,
              deliveryAddress,
              deliveryLat,
              deliveryLng,
              deliveryNotes,
            }
          : {}),
      });

      // Free RSVP event tickets issue an instant verified single-use QR pass with zero fee!
      if (isFreeTicket) {
        const finalized = finalizeTransactionPaid(tx.id, `FREE-RSVP-${tx.reference.slice(-6)}`);
        if (finalized?.capacityExceeded) {
          res.status(409).json({ error: finalized.tx.failureReason || 'Event ticket capacity reached.' });
          return;
        }
        let whatsappDetail: string | undefined;
        if (finalized && finalized.org.whatsappEnabled && canAffordWhatsAppReceipt(finalized.org.id)) {
          const wa = await dispatchWhatsAppReceipt({
            org: finalized.org,
            tx: finalized.tx,
            tickets: finalized.tickets,
          });
          recordWhatsAppCharge(finalized.tx.id, wa.status, wa.messageText);
          whatsappDetail = wa.detail;
        }
        res.status(201).json({
          transaction: finalized?.tx || tx,
          tickets: finalized?.tickets || [],
          whatsappDetail,
          stk: {
            ok: true,
            mode: cfg.paymentMode,
            reference: tx.reference,
            message: 'Free RSVP pass issued! Scan the QR ticket at the event gate.',
          },
        });
        return;
      }

      try {
        const stk = await dispatchStkPush({ org: activeOrg, tx });
        if (stk.nagatoReference) {
          attachNagatoReference(tx.id, stk.nagatoReference);
        }
        res.status(201).json({
          transaction: getTransactionById(tx.id) || tx,
          tickets: [],
          stk,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to initiate M-Pesa prompt.';
        const status =
          err instanceof Error && typeof (err as Error & { statusCode?: number }).statusCode === 'number'
            ? (err as Error & { statusCode: number }).statusCode
            : 502;
        markTransactionFailed(tx.id, msg);
        res.status(status).json({ error: msg });
      }
    })
  );

  const nagatoPollCache = new Map<string, number>();

  api.get(
    '/payments/:txId/status',
    asyncRoute(async (req, res) => {
      const txId = String(req.params.txId || '');
      let tx = getTransactionById(txId);
      if (!tx) {
        res.status(404).json({ error: 'Transaction not found.' });
        return;
      }

      // Poll Nagato GET /api/v1/gateway/payments/:reference (throttled >= 2.5s per tx to avoid loops)
      if (tx.status === 'pending' && tx.mode === 'nagato') {
        const lastPoll = nagatoPollCache.get(tx.id) || 0;
        if (Date.now() - lastPoll >= 2500) {
          nagatoPollCache.set(tx.id, Date.now());
          const remote = await queryNagatoPaymentStatus(tx.nagatoReference || tx.reference);
          if (remote?.nagatoReference) {
            attachNagatoReference(tx.id, remote.nagatoReference);
          }
          if (remote?.status === 'SUCCESS') {
            const receipt =
              remote.providerReference || remote.nagatoReference || `NGT-${tx.reference.slice(-6)}`;
            const finalized = finalizeTransactionPaid(tx.id, receipt);
            if (
              finalized &&
              !finalized.capacityExceeded &&
              !finalized.alreadyFinalized &&
              tx.kind !== 'wallet_topup' &&
              tx.kind !== 'plan_payment'
            ) {
              if (finalized.org.whatsappEnabled && canAffordWhatsAppReceipt(finalized.org.id)) {
                const wa = await dispatchWhatsAppReceipt({
                  org: finalized.org,
                  tx: finalized.tx,
                  tickets: finalized.tickets,
                });
                recordWhatsAppCharge(finalized.tx.id, wa.status, wa.messageText);
              }
              await syncTransactionToNagato(finalized.org, finalized.tx);
            }
            tx = getTransactionById(tx.id) || tx;
          } else if (remote?.status === 'FAILED' || remote?.status === 'CANCELLED') {
            const reason =
              remote.status === 'CANCELLED'
                ? 'M-Pesa prompt was cancelled or timed out before PIN entry.'
                : 'M-Pesa payment failed during processing.';
            tx = markTransactionFailed(tx.id, reason) || tx;
          }
        }
      }

      res.json({ transaction: tx, tickets: getTicketsForTransaction(tx.id) });
    })
  );

  // Sandbox confirmation only active when no live Nagato keys exist
  api.post(
    '/payments/:txId/confirm-sandbox',
    asyncRoute(async (req, res) => {
      const cfg = getIntegrationConfig();
      if (cfg.paymentMode !== 'sandbox') {
        res.status(403).json({ error: 'Sandbox confirmation is disabled while live Nagato gateway keys are active.' });
        return;
      }
      const receipt = `SBX${Date.now().toString(36).toUpperCase()}`;
      const result = finalizeTransactionPaid(String(req.params.txId || ''), receipt);
      if (!result) {
        res.status(404).json({ error: 'Transaction not found.' });
        return;
      }
      if (result.capacityExceeded) {
        res.status(409).json({ error: result.tx.failureReason || 'Event ticket capacity exceeded.' });
        return;
      }
      let whatsappDetail: string | undefined;
      if (
        !result.alreadyFinalized &&
        result.tx.kind !== 'wallet_topup' &&
        result.tx.kind !== 'plan_payment' &&
        result.org.whatsappEnabled &&
        canAffordWhatsAppReceipt(result.org.id)
      ) {
        const wa = await dispatchWhatsAppReceipt({
          org: result.org,
          tx: result.tx,
          tickets: result.tickets,
        });
        recordWhatsAppCharge(result.tx.id, wa.status, wa.messageText);
        whatsappDetail = wa.detail;
      }
      const updated = getTransactionById(result.tx.id);
      res.json({
        transaction: updated,
        tickets: result.tickets,
        whatsappDetail,
      });
    })
  );

  // Signed Nagato Outbound Webhook (verified via HMAC-SHA256 + 5-min replay window per Nagato Guide §5.3)
  api.post(
    ['/webhooks/nagato', '/webhooks/payhero'],
    asyncRoute(async (req, res) => {
      const sigCheck = verifyNagatoWebhookSignature(
        req.rawBody,
        req.headers as Record<string, string | string[] | undefined>
      );
      if (!sigCheck.ok) {
        res.status(sigCheck.status).json({ error: sigCheck.error });
        return;
      }

      const payload = (req.body || {}) as Record<string, unknown>;
      const txPayload =
        payload.transaction && typeof payload.transaction === 'object'
          ? (payload.transaction as Record<string, unknown>)
          : payload.data && typeof payload.data === 'object'
          ? (payload.data as Record<string, unknown>)
          : payload;
      const meta =
        txPayload.raw_metadata && typeof txPayload.raw_metadata === 'object'
          ? (txPayload.raw_metadata as Record<string, unknown>)
          : txPayload.metadata && typeof txPayload.metadata === 'object'
          ? (txPayload.metadata as Record<string, unknown>)
          : {};

      const candidates = [
        meta.transaction_id,
        txPayload.origin_external_reference,
        txPayload.external_reference,
        txPayload.nagato_reference,
        txPayload.reference,
        txPayload.transaction_id,
        payload.external_reference,
        payload.nagato_reference,
        payload.reference,
        payload.transaction_id,
      ]
        .map((v) => (v ? String(v).trim() : ''))
        .filter(Boolean);

      if (candidates.length === 0) {
        res.status(400).json({ error: 'Missing transaction reference in Nagato webhook.' });
        return;
      }

      let tx = undefined;
      for (const ref of candidates) {
        tx = findTransactionByReference(ref);
        if (tx) break;
      }
      if (!tx) {
        res.status(404).json({ error: 'Transaction reference not found.' });
        return;
      }

      const eventType = String(
        payload.eventType || payload.event || req.headers['x-nagato-event'] || ''
      ).toLowerCase();
      const remoteStatus = String(txPayload.status || '').toUpperCase();

      if (
        eventType === 'payment.succeeded' ||
        eventType === 'payment.success' ||
        remoteStatus === 'SUCCESS'
      ) {
        const receipt = String(
          txPayload.provider_reference ||
            txPayload.mpesa_receipt ||
            txPayload.nagato_reference ||
            tx.reference
        ).trim();
        const finalized = finalizeTransactionPaid(tx.id, receipt);
        if (finalized?.capacityExceeded) {
          res.status(409).json({
            ok: false,
            status: 'capacity_exceeded',
            error: finalized.tx.failureReason || 'Event ticket capacity exceeded.',
          });
          return;
        }
        if (
          finalized &&
          !finalized.alreadyFinalized &&
          finalized.tx.kind !== 'wallet_topup' &&
          finalized.tx.kind !== 'plan_payment'
        ) {
          if (finalized.org.whatsappEnabled && canAffordWhatsAppReceipt(finalized.org.id)) {
            const wa = await dispatchWhatsAppReceipt({
              org: finalized.org,
              tx: finalized.tx,
              tickets: finalized.tickets,
            });
            recordWhatsAppCharge(finalized.tx.id, wa.status, wa.messageText);
          }
          await syncTransactionToNagato(finalized.org, finalized.tx);
        }
        res.json({
          ok: true,
          status: 'paid',
          deduplicated: Boolean(finalized?.alreadyFinalized),
        });
        return;
      }

      if (
        eventType === 'payment.failed' ||
        eventType === 'payment.cancelled' ||
        remoteStatus === 'FAILED' ||
        remoteStatus === 'CANCELLED'
      ) {
        const reason =
          eventType === 'payment.cancelled' || remoteStatus === 'CANCELLED'
            ? 'M-Pesa payment was cancelled or timed out before PIN entry.'
            : 'M-Pesa payment failed.';
        markTransactionFailed(tx.id, reason);
        res.json({ ok: true, status: 'failed' });
        return;
      }

      res.json({ ok: true, status: 'ignored_event' });
    })
  );

  /* ---------- Org Auth, Email OTP & Onboarding ---------- */
  api.post(
    '/auth/send-otp',
    rateLimit(6, 60_000),
    asyncRoute(async (req, res) => {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Enter a valid email address first.' });
        return;
      }
      if (isEmailRegistered(email)) {
        res.status(409).json({ error: 'That email is already registered. Please sign in instead.' });
        return;
      }
      const { code, expiresInSec } = createEmailOtp(email);
      const sentLive = await deliverEmailOtpViaResend(email, code).catch(() => false);
      if (sentLive) {
        res.json({
          ok: true,
          deliveryMode: 'email',
          expiresInSec,
          message: `Verification code sent to ${email}. Check your inbox or spam folder.`,
        });
        return;
      }
      const allowPreviewOtp =
        process.env.NODE_ENV !== 'production' && process.env.ALLOW_PREVIEW_OTP !== 'false';
      if (!allowPreviewOtp) {
        clearEmailOtp(email);
        res.status(503).json({
          error:
            'Email verification service is unavailable. Configure RESEND_API_KEY and OTP_FROM_EMAIL before accepting public registrations.',
        });
        return;
      }
      res.json({
        ok: true,
        deliveryMode: 'preview',
        expiresInSec,
        previewOtp: code,
        message: `Preview mode (dev only): email delivery not configured yet. Use code ${code} to verify.`,
      });
    })
  );

  api.post('/auth/verify-otp', rateLimit(12, 60_000), (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    if (!email || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter the 6-digit verification code sent to your email.' });
      return;
    }
    const verificationToken = verifyEmailOtp(email, code);
    res.json({ ok: true, verificationToken });
  });

  api.post(
    '/auth/register',
    rateLimit(10, 60_000),
    asyncRoute(async (req, res) => {
      const b = req.body || {};
      if (!b.orgName || !b.email || !b.password || !b.ownerName) {
        res.status(400).json({ error: 'Please complete your name, workspace name, email, and password.' });
        return;
      }
      if (String(b.password).length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      if (!consumeVerifiedEmailOtpToken(String(b.email), b.otpVerificationToken ? String(b.otpVerificationToken) : undefined)) {
        res.status(403).json({ error: 'Please verify your email address with the 6-digit OTP code before registering.' });
        return;
      }
      const destType = b.destinationType === 'paybill' || b.destinationType === 'bank' ? b.destinationType : 'till';
      const rawShortCode = String(b.shortCode || '').trim();
      const created = registerOrganizationAndOwner({
        orgName: String(b.orgName),
        slug: String(b.slug || b.orgName),
        category: b.category === 'landlord' || b.category === 'event' || b.category === 'church' ? b.category : 'business',
        planType: b.planType === 'event_800' ? 'event_800' : b.planType === 'business_2500' ? 'business_2500' : 'monthly_1200',
        location: String(b.location || 'Kenya'),
        tagline: String(b.tagline || ''),
        ownerName: String(b.ownerName),
        email: String(b.email),
        phone: String(b.phone || ''),
        password: String(b.password),
        destination: {
          type: destType,
          providerName: String(
            b.providerName ||
              (destType === 'till'
                ? 'Safaricom M-Pesa Buy Goods'
                : destType === 'paybill'
                ? 'Safaricom M-Pesa Paybill'
                : 'Bank Account')
          ),
          shortCode: rawShortCode,
          accountNumber: b.accountNumber ? String(b.accountNumber).trim() : undefined,
          accountName: String(b.accountName || b.orgName).trim(),
          channelStatus: 'pending',
        },
      });

      let reg: { channelId: number; status: 'pending' | 'registered' | 'verified'; message: string } = {
        channelId: 0,
        status: 'pending',
        message: 'Account created! Complete your payout setup and pick a plan inside your dashboard when ready to go live.',
      };
      let updatedOrg: typeof created.org | null = null;
      if (rawShortCode) {
        try {
          reg = await autoRegisterPayHeroChannel(created.org, created.org.destination);
          const destRes = updateOrgDestination(created.org.id, {
            ...created.org.destination,
            payheroChannelId: reg.channelId,
            channelStatus: reg.status,
            registeredAtMs: Date.now(),
          });
          updatedOrg = destRes?.org || null;
        } catch (err) {
          console.warn(
            '[register] Nagato channel registration deferred:',
            err instanceof Error ? err.message : String(err)
          );
          reg = {
            channelId: 0,
            status: 'pending',
            message:
              'Account created and 7-day trial started! Your Till/Paybill channel will sync automatically on your first payment or when you re-save in Setup.',
          };
        }
        if (updatedOrg?.trialStartedAtMs || Boolean(created.org.trialStartedAtMs)) {
          void sendLifecycleWhatsApp('trial_live', updatedOrg || created.org, { ownerName: created.user.name }).catch(() => undefined);
        }
      } else {
        void sendLifecycleWhatsApp('welcome', created.org, { ownerName: created.user.name }).catch(() => undefined);
      }

      // Optionally create starter campaign only if explicitly supplied
      let firstCampaign = null;
      if (b.firstCampaignTitle) {
        const defaultCategoryLabel =
          created.org.category === 'landlord'
            ? 'Monthly Rent'
            : created.org.category === 'event'
            ? 'Event Ticket'
            : created.org.category === 'church'
            ? 'Building Project'
            : 'Featured Item';
        const defaultImage =
          created.org.category === 'landlord'
            ? '/images/landlord-apartments.jpg'
            : created.org.category === 'event'
            ? '/images/event-gathering.jpg'
            : created.org.category === 'church'
            ? '/images/church-project.jpg'
            : '/images/hero-qr.jpg';
        const parsedGoal =
          b.firstCampaignGoal !== undefined && b.firstCampaignGoal !== null && b.firstCampaignGoal !== ''
            ? Number(b.firstCampaignGoal)
            : b.firstCampaignPricingMode === 'fixed'
            ? 0
            : 250000;
        firstCampaign = upsertCampaign(created.org.id, {
          title: String(b.firstCampaignTitle),
          categoryLabel: String(b.firstCampaignCategory || defaultCategoryLabel),
          itemType: created.org.category === 'event' ? 'ticket' : created.org.category === 'landlord' ? 'unit_rent' : 'collection',
          listedOnPublicEvents: created.org.category === 'event',
          summary: String(b.firstCampaignSummary || `Quick M-Pesa payment for ${String(b.firstCampaignTitle)}.`),
          description: String(b.firstCampaignDescription || `Payments for ${String(b.firstCampaignTitle)} via ${created.org.name}.`),
          imageUrl: isSafeImageUrl(String(b.firstCampaignImage || ''))
            ? String(b.firstCampaignImage || defaultImage)
            : defaultImage,
          pricingMode: b.firstCampaignPricingMode === 'fixed' ? 'fixed' : 'flexible',
          unitAmountKes: Number(b.firstCampaignAmount || 1000),
          goalAmountKes: Number.isFinite(parsedGoal) ? Math.max(0, parsedGoal) : 0,
          published: true,
          featured: true,
        });
      }

      res.status(201).json({
        token: created.token,
        user: created.user,
        organization: updatedOrg || created.org,
        channelRegistration: reg,
        firstCampaign,
      });
    })
  );

  api.post('/auth/login', rateLimit(15, 60_000), (req, res) => {
    const email = String(req.body?.email || '').trim();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Please enter both your email address and password.' });
      return;
    }
    const result = loginOrgUser(email, password);
    if (!result) {
      res.status(401).json({ error: 'Incorrect email or password. Double-check your details and try again.' });
      return;
    }
    res.json({ ...result, organization: result.org });
  });

  api.post('/auth/logout', (req, res) => {
    revokeSession(req.authToken);
    res.json({ ok: true });
  });

  api.get('/auth/me', requireOrgAuth, (req, res) => {
    const org = getOrganizationById(req.sessionOrgId!);
    const user = getOrgUserById(req.sessionUserId!);
    if (!org || !user) {
      res.status(401).json({ error: 'Session expired.' });
      return;
    }
    res.json({ organization: org, user });
  });

  function requireActivePlan(orgId: string, res: express.Response): boolean {
    const org = getOrganizationById(orgId);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.' });
      return false;
    }
    const live = getOrgLiveState(org);
    if (org.planStatus === 'active' || live.trialActive) {
      return true;
    }
    res.status(403).json({
      error:
        live.pausedReason === 'trial_expired'
          ? 'Your free trial has ended. Choose and pay for a plan (or apply a coupon) in Setup to unlock your workspace and resume your payment links.'
          : 'Connect your M-Pesa Till or Paybill inside Setup to unlock your 7-day free trial, or choose a paid plan to go live.',
      code: 'PLAN_REQUIRED',
    });
    return false;
  }

  /* ---------- Org Dashboard Routes ---------- */
  api.get('/dashboard/overview', requireOrgAuth, (req, res) => {
    const org = getOrganizationById(req.sessionOrgId!);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }
    const live = getOrgLiveState(org);
    const hasAccess = org.planStatus === 'active' || live.trialActive;
    const campaigns = listCampaigns(org.id, true);
    const tickets = hasAccess ? listTicketsForOrg(org.id) : [];
    const expenses = hasAccess ? listExpenses(org.id) : [];
    const transactions = hasAccess ? listTransactions(org.id) : [];
    const ledger = hasAccess ? listWalletLedger(org.id) : [];
    const whatsappLogs = hasAccess ? listWhatsAppLogs(org.id) : [];
    const team = hasAccess ? listOrgTeam(org.id) : [];
    res.json({
      organization: org,
      campaigns,
      tickets,
      expenses,
      transactions,
      ledger,
      whatsappLogs,
      team,
      settings: getPublicPlatformSettings(),
    });
  });

  api.put('/dashboard/settings', requireOrgAuth, (req, res) => {
    const user = getOrgUserById(req.sessionUserId!);
    if (!user || user.permissions.readOnly || (!user.permissions.manageWallet && user.role !== 'owner' && user.role !== 'director')) {
      res.status(403).json({ error: 'Only Owner, Director, or authorized managers can update settings.' });
      return;
    }
    const patch = req.body && typeof req.body === 'object' ? req.body : {};
    if (patch.logoUrl !== undefined && String(patch.logoUrl).trim() !== '' && !isSafeImageUrl(String(patch.logoUrl))) {
      res.status(400).json({ error: 'Logo URL must use https:// or an uploaded image.' });
      return;
    }
    if (
      patch.category !== undefined &&
      !['church', 'landlord', 'event', 'business'].includes(String(patch.category))
    ) {
      res.status(400).json({ error: 'Invalid organization category.' });
      return;
    }
    if (typeof patch.logoUrl === 'string' && patch.logoUrl.trim() && !isSafeImageUrl(patch.logoUrl)) {
      res.status(400).json({ error: 'Logo URL must use https:// or an uploaded image.' });
      return;
    }
    if (typeof patch.heroImageUrl === 'string' && patch.heroImageUrl.trim() && !isSafeImageUrl(patch.heroImageUrl)) {
      res.status(400).json({ error: 'Cover banner URL must use https://, /images/, or an uploaded image.' });
      return;
    }
    const allowedPatch: Record<string, unknown> = {};
    for (const key of [
      'name',
      'category',
      'tagline',
      'description',
      'location',
      'brandColor',
      'logoUrl',
      'heroImageUrl',
      'linkStyle',
      'whatsappEnabled',
      'whatsappTemplate',
      'showPublicExpenses',
      'showPublicTotals',
      'contactPhone',
      'contactEmail',
      'lowBalanceThresholdKes',
      'storePickupEnabled',
      'storePickupAddress',
      'storePickupHours',
      'storeDeliveryEnabled',
      'storeDeliveryFeeKes',
      'storeDeliveryArea',
    ]) {
      if (patch[key] !== undefined) allowedPatch[key] = patch[key];
    }
    const updated = updateOrganization(req.sessionOrgId!, allowedPatch);
    res.json({ organization: updated });
  });

  api.post(
    '/dashboard/destination',
    requireOrgAuth,
    asyncRoute(async (req, res) => {
      const user = getOrgUserById(req.sessionUserId!);
      if (!user || (user.role !== 'owner' && user.role !== 'director')) {
        res.status(403).json({ error: 'Only Owner or Director accounts can change the payment destination.' });
        return;
      }
      const org = getOrganizationById(req.sessionOrgId!);
      if (!org) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }
      const b = req.body || {};
      const destType = b.type === 'paybill' ? 'paybill' : 'till';
      const destination = {
        type: destType as 'till' | 'paybill',
        providerName: String(
          b.providerName ||
            (destType === 'till' ? 'Safaricom M-Pesa Buy Goods' : 'Safaricom M-Pesa Paybill')
        ).trim(),
        shortCode: String(b.shortCode || '').trim(),
        accountNumber: destType === 'paybill' && b.accountNumber ? String(b.accountNumber).trim() : undefined,
        accountName: String(b.accountName || org.name).trim(),
        channelStatus: 'pending' as const,
      };
      if (!destination.shortCode) {
        res.status(400).json({ error: 'Enter a valid M-Pesa Till or Paybill number.' });
        return;
      }
      const reg = await autoRegisterPayHeroChannel(org, destination);
      const destRes = updateOrgDestination(org.id, {
        ...destination,
        payheroChannelId: reg.channelId,
        channelStatus: reg.status,
        registeredAtMs: Date.now(),
      });
      if (destRes?.trialJustStarted) {
        void sendLifecycleWhatsApp('trial_live', destRes.org, { ownerName: user.name }).catch(() => undefined);
      }
      res.json({
        organization: destRes?.org || org,
        trialJustStarted: Boolean(destRes?.trialJustStarted),
        channelRegistration: reg,
      });
    })
  );

  // Platform Nagato Orchestrator Setup Wizard is strictly Operator-only (/operator/nagato/setup/*)
  // because setup/complete writes the single app-wide payhero_channel_id_override in Nagato.
  // Tenant businesses connect their own Till/Paybill via per-org /dashboard/destination channel mapping.
  api.get('/dashboard/nagato/setup/status', requireOrgAuth, (_req, res) => {
    res.status(403).json({
      error: 'Connect your business Till or Paybill directly in the Setup form below.',
    });
  });

  api.post('/dashboard/nagato/setup/start', requireOrgAuth, (_req, res) => {
    res.status(403).json({
      error:
        'The platform setup wizard is restricted to FundTracka operators. Connect your business Till or Paybill directly in the Setup form below.',
    });
  });

  api.post('/dashboard/campaigns', requireOrgAuth, (req, res) => {
    const user = getOrgUserById(req.sessionUserId!);
    if (!user || user.permissions.readOnly || !user.permissions.manageCampaigns) {
      res.status(403).json({ error: 'Your leader has set your account without campaign editing access.' });
      return;
    }
    const body = req.body || {};
    if (!body.title) {
      res.status(400).json({ error: 'Campaign title is required.' });
      return;
    }
    if (body.imageUrl && !isSafeImageUrl(String(body.imageUrl))) {
      res.status(400).json({ error: 'Image URL must use https:// or an uploaded studio image.' });
      return;
    }
    if (Array.isArray(body.imageUrls)) {
      if (body.imageUrls.length > 3) {
        res.status(400).json({ error: 'You can upload up to 3 images per item.' });
        return;
      }
      for (const u of body.imageUrls) {
        if (u && !isSafeImageUrl(String(u))) {
          res.status(400).json({ error: 'Each image URL must use https:// or an uploaded image.' });
          return;
        }
      }
    }
    const campaign = upsertCampaign(req.sessionOrgId!, body);
    res.status(body.id ? 200 : 201).json({ campaign });
  });

  api.delete('/dashboard/campaigns/:id', requireOrgAuth, (req, res) => {
    const user = getOrgUserById(req.sessionUserId!);
    if (!user || user.permissions.readOnly || !user.permissions.manageCampaigns) {
      res.status(403).json({ error: 'You do not have permission to delete campaigns.' });
      return;
    }
    const ok = deleteCampaign(req.sessionOrgId!, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Campaign not found.' });
      return;
    }
    res.json({ ok: true });
  });

  /* ---------- Expenses CRUD ---------- */
  api.post('/dashboard/expenses', requireOrgAuth, (req, res) => {
    if (!requireActivePlan(req.sessionOrgId!, res)) return;
    const user = getOrgUserById(req.sessionUserId!);
    if (!user || user.permissions.readOnly || !user.permissions.recordExpenses) {
      res.status(403).json({ error: 'Your leader has not granted permission to record expenses.' });
      return;
    }
    const b = req.body || {};
    if (!b.title || Number(b.amountKes) <= 0) {
      res.status(400).json({ error: 'Provide an expense description and a positive amount.' });
      return;
    }
    const expense = addExpense(req.sessionOrgId!, {
      campaignId: b.campaignId ? String(b.campaignId) : undefined,
      category: String(b.category || 'Operations'),
      title: String(b.title),
      vendorName: String(b.vendorName || 'Vendor'),
      receiptRef: b.receiptRef ? String(b.receiptRef) : undefined,
      amountKes: Number(b.amountKes),
      recordedBy: user.name,
    });
    res.status(201).json({ expense });
  });

  api.delete('/dashboard/expenses/:id', requireOrgAuth, (req, res) => {
    if (!requireActivePlan(req.sessionOrgId!, res)) return;
    const user = getOrgUserById(req.sessionUserId!);
    if (!user || user.permissions.readOnly || !user.permissions.recordExpenses) {
      res.status(403).json({ error: 'You do not have permission to delete expenses.' });
      return;
    }
    const ok = deleteExpense(req.sessionOrgId!, String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Upload campaign photo (strict base64 + binary magic-byte validated)
  api.post('/dashboard/media/upload', requireOrgAuth, (req, res) => {
    const user = getOrgUserById(req.sessionUserId!);
    const canUpload =
      user &&
      !user.permissions.readOnly &&
      (user.permissions.manageCampaigns || user.permissions.manageWallet || user.role === 'owner' || user.role === 'director');
    if (!canUpload) {
      res.status(403).json({ error: 'Read-only account cannot upload images.' });
      return;
    }
    const { mimeType, dataBase64 } = req.body || {};
    const check = inspectUploadedImage(dataBase64, mimeType);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const fileName = `cmp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}${check.ext}`;
    const fullPath = path.resolve(UPLOADS_DIR, fileName);
    if (!fullPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(fullPath, check.buffer);
    res.status(201).json({ url: `/uploads/${fileName}` });
  });

  /* ---------- Door Scanner & Event Ticket Management (Strict Single-Use) ---------- */
  api.post('/dashboard/tickets/scan', requireOrgAuth, rateLimit(90, 60_000), (req, res) => {
    if (!requireActivePlan(req.sessionOrgId!, res)) return;
    const user = getOrgUserById(req.sessionUserId!);
    if (
      !user ||
      user.permissions.readOnly ||
      (!user.permissions.scanTickets && user.role !== 'owner' && user.role !== 'director')
    ) {
      res.status(403).json({ error: 'You do not have Door Scanner permission.' });
      return;
    }
    const rawCode = String(req.body?.code || '');
    const result = scanEventTicket(req.sessionOrgId!, rawCode, {
      id: user.id,
      name: user.name,
    });
    if (result.outcome === 'already_used') {
      res.status(409).json(result);
      return;
    }
    if (result.outcome === 'voided') {
      res.status(403).json(result);
      return;
    }
    if (result.outcome === 'not_found') {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  });

  api.post('/dashboard/tickets/:ticketId/void', requireOrgAuth, (req, res) => {
    if (!requireActivePlan(req.sessionOrgId!, res)) return;
    const user = getOrgUserById(req.sessionUserId!);
    if (
      !user ||
      user.permissions.readOnly ||
      (!user.permissions.manageCampaigns && user.role !== 'owner' && user.role !== 'director')
    ) {
      res.status(403).json({ error: 'Only authorized organizers can void unused tickets.' });
      return;
    }
    const ticket = voidEventTicket(req.sessionOrgId!, String(req.params.ticketId || ''));
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    res.json({ ticket });
  });

  /* ---------- Store Order Fulfillment Status Management ---------- */
  api.patch('/dashboard/orders/:txId/fulfillment', requireOrgAuth, (req, res) => {
    if (!requireActivePlan(req.sessionOrgId!, res)) return;
    const user = getOrgUserById(req.sessionUserId!);
    if (
      !user ||
      user.permissions.readOnly ||
      (!user.permissions.manageCampaigns &&
        !user.permissions.manageWallet &&
        user.role !== 'owner' &&
        user.role !== 'director')
    ) {
      res.status(403).json({ error: 'You do not have permission to update order fulfillment status.' });
      return;
    }
    const rawStatus = String(req.body?.status || '').trim();
    const allowed: FulfillmentStatus[] = [
      'pending',
      'preparing',
      'ready_for_pickup',
      'out_for_delivery',
      'completed',
    ];
    if (!allowed.includes(rawStatus as FulfillmentStatus)) {
      res.status(400).json({ error: 'Invalid fulfillment status.' });
      return;
    }
    const updated = updateOrderFulfillmentStatus(
      req.sessionOrgId!,
      String(req.params.txId || ''),
      rawStatus as FulfillmentStatus
    );
    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ transaction: updated });
  });

  // Team management (leader controls exact read-only / granular permissions)
  api.post('/dashboard/team', requireOrgAuth, (req, res) => {
    if (!requireActivePlan(req.sessionOrgId!, res)) return;
    const user = getOrgUserById(req.sessionUserId!);
    if (!user || (!user.permissions.manageTeam && user.role !== 'owner')) {
      res.status(403).json({ error: 'Only authorized leaders can add team accounts.' });
      return;
    }
    const b = req.body || {};
    if (!b.name || !b.email || !b.password) {
      res.status(400).json({ error: 'Name, email, and initial password are required.' });
      return;
    }
    if (String(b.password).length < 6) {
      res.status(400).json({ error: 'Initial password must be at least 6 characters.' });
      return;
    }
    const role =
      b.role === 'director' || b.role === 'treasurer' || b.role === 'auditor' || b.role === 'scanner'
        ? b.role
        : 'treasurer';
    const member = addOrgMember(req.sessionOrgId!, {
      name: String(b.name),
      email: String(b.email),
      phone: String(b.phone || ''),
      role,
      password: String(b.password),
      permissions: b.permissions,
    });
    res.status(201).json({ member });
  });

  api.patch('/dashboard/team/:userId/permissions', requireOrgAuth, (req, res) => {
    if (!requireActivePlan(req.sessionOrgId!, res)) return;
    const user = getOrgUserById(req.sessionUserId!);
    if (!user || (!user.permissions.manageTeam && user.role !== 'owner')) {
      res.status(403).json({ error: 'Only the leader/owner can modify member access permissions.' });
      return;
    }
    const b = req.body || {};
    const updated = updateOrgMemberPermissions(
      req.sessionOrgId!,
      String(req.params.userId),
      b.role,
      b.permissions || {}
    );
    if (!updated) {
      res.status(404).json({ error: 'Team member not found.' });
      return;
    }
    res.json({ member: updated });
  });

  api.delete('/dashboard/team/:userId', requireOrgAuth, (req, res) => {
    if (!requireActivePlan(req.sessionOrgId!, res)) return;
    const user = getOrgUserById(req.sessionUserId!);
    if (!user || (!user.permissions.manageTeam && user.role !== 'owner')) {
      res.status(403).json({ error: 'Only the primary Owner or authorized Director can remove team members.' });
      return;
    }
    const removed = removeOrgMember(req.sessionOrgId!, String(req.params.userId));
    if (!removed) {
      res.status(404).json({ error: 'Team member not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Service Wallet Top-Up (minimum KES 200)
  api.post(
    '/dashboard/wallet/topup',
    requireOrgAuth,
    asyncRoute(async (req, res) => {
      if (!requireActivePlan(req.sessionOrgId!, res)) return;
      const user = getOrgUserById(req.sessionUserId!);
      const org = getOrganizationById(req.sessionOrgId!);
      if (!org || !user || user.permissions.readOnly || !user.permissions.manageWallet) {
        res.status(403).json({ error: 'You do not have permission to top up the service wallet.' });
        return;
      }
      const amount = Math.round(Number(req.body?.amountKes || 0));
      if (!Number.isFinite(amount) || amount < 200 || amount > 100000) {
        res.status(400).json({ error: 'Minimum wallet top-up is KES 200 (max KES 100,000).' });
        return;
      }
      const cfg = getIntegrationConfig();
      if (cfg.paymentMode === 'nagato') {
        const rawPhone = String(req.body?.phone || org.contactPhone || '').trim();
        if (!isValidKenyanPhone(rawPhone)) {
          res.status(400).json({ error: 'Enter a valid Kenyan M-Pesa phone number (07XX or 01XX) for wallet top-up.' });
          return;
        }
        const tx = createPendingWalletTopupTransaction({
          org,
          payerName: user.name || org.name,
          payerPhone: normalizeKenyanPhone(rawPhone),
          amountKes: amount,
          mode: 'nagato',
        });
        try {
          const stk = await dispatchStkPush({
            org,
            tx,
            platformBillingChannel: getPlatformSettings().platformBillingChannel,
          });
          if (stk.nagatoReference) attachNagatoReference(tx.id, stk.nagatoReference);
          res.status(202).json({
            mode: 'nagato',
            transaction: getTransactionById(tx.id) || tx,
            stk,
            message: stk.message,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to send wallet top-up STK push.';
          const status =
            err instanceof Error && typeof (err as Error & { statusCode?: number }).statusCode === 'number'
              ? (err as Error & { statusCode: number }).statusCode
              : 502;
          markTransactionFailed(tx.id, msg);
          res.status(status).json({ error: msg });
        }
        return;
      }
      if (isProduction) {
        res.status(503).json({
          error: 'Live M-Pesa billing gateway is not configured yet. Please configure Nagato credentials before topping up.',
        });
        return;
      }
      const updated = adjustOrgWallet(
        req.sessionOrgId!,
        amount,
        'topup',
        `Service wallet top-up (sandbox M-Pesa confirmation)`
      );
      res.json({ mode: 'sandbox', organization: updated?.org, entry: updated?.entry });
    })
  );

  // Pay / Upgrade Organization Plan (Event Pass, Organization, or Business Pro) via FundTracka Billing Channel
  api.post(
    '/dashboard/plan/pay',
    requireOrgAuth,
    asyncRoute(async (req, res) => {
      const user = getOrgUserById(req.sessionUserId!);
      const org = getOrganizationById(req.sessionOrgId!);
      if (
        !org ||
        !user ||
        user.permissions.readOnly ||
        (!user.permissions.manageWallet && user.role !== 'owner' && user.role !== 'director')
      ) {
        res.status(403).json({ error: 'Only Owner, Director, or Wallet managers can pay or upgrade the organization plan.' });
        return;
      }

      const rawPlan = String(req.body?.planType || org.planType);
      const planType =
        rawPlan === 'event_800'
          ? 'event_800'
          : rawPlan === 'business_2500'
          ? 'business_2500'
          : 'monthly_1200';
      const billing = req.body?.billing === 'annual' && planType !== 'event_800' ? 'annual' : 'monthly';
      const settings = getPlatformSettings();
      const baseKes =
        planType === 'event_800'
          ? settings.eventPlanKes
          : planType === 'business_2500'
          ? settings.businessPlanKes
          : settings.monthlyPlanKes;
      const originalAmountKes =
        billing === 'annual' ? Math.round(baseKes * 12 * 0.8) : Math.round(baseKes);

      const rawCoupon = String(req.body?.couponCode || '').trim();
      let amountKes = originalAmountKes;
      let appliedCoupon: ReturnType<typeof evaluateCoupon> | null = null;
      if (rawCoupon) {
        appliedCoupon = evaluateCoupon(rawCoupon, planType, originalAmountKes);
        if (!appliedCoupon.valid) {
          res.status(400).json({ error: appliedCoupon.message });
          return;
        }
        if (appliedCoupon.discountType === 'trial_days' && appliedCoupon.extraTrialDays) {
          const updatedOrg = startOrExtendOrgTrial(org.id, appliedCoupon.extraTrialDays);
          incrementCouponRedemption(appliedCoupon.code);
          if (updatedOrg) {
            void sendLifecycleWhatsApp('trial_live', updatedOrg, { ownerName: user.name }).catch(() => undefined);
          }
          res.json({
            mode: 'coupon_trial',
            organization: updatedOrg || org,
            message: `Coupon ${appliedCoupon.code} applied! Added ${appliedCoupon.extraTrialDays} free trial days.`,
          });
          return;
        }
        amountKes = appliedCoupon.finalAmountKes;
        if (amountKes === 0) {
          const activated = activateOrgPlanFree(org.id, planType, appliedCoupon.code);
          incrementCouponRedemption(appliedCoupon.code);
          if (activated) {
            void sendLifecycleWhatsApp('plan_activated', activated, {
              ownerName: user.name,
              planLabel: planType,
            }).catch(() => undefined);
          }
          res.json({
            mode: 'coupon_free',
            organization: activated || org,
            message: `Coupon ${appliedCoupon.code} applied — your plan is now active at KES 0!`,
          });
          return;
        }
      }

      if (!Number.isFinite(amountKes) || amountKes < 10) {
        res.status(400).json({ error: 'Final plan price must be at least KES 10 (or KES 0 with a 100% coupon).' });
        return;
      }

      const cfg = getIntegrationConfig();
      const rawPhone = String(req.body?.phone || org.contactPhone || '').trim();
      const normalizedPhone = isValidKenyanPhone(rawPhone)
        ? normalizeKenyanPhone(rawPhone)
        : org.contactPhone || '254700000000';

      if (cfg.paymentMode === 'nagato') {
        if (!isValidKenyanPhone(rawPhone)) {
          res.status(400).json({ error: 'Enter a valid Kenyan M-Pesa number (07XX or 01XX) to pay for your package.' });
          return;
        }
        const tx = createPendingPlanPaymentTransaction({
          org,
          planType,
          billing,
          amountKes,
          payerName: user.name || org.name,
          payerPhone: normalizedPhone,
          mode: 'nagato',
        });
        try {
          const stk = await dispatchStkPush({
            org,
            tx,
            platformBillingChannel: settings.platformBillingChannel,
          });
          if (stk.nagatoReference) attachNagatoReference(tx.id, stk.nagatoReference);
          if (appliedCoupon?.valid) incrementCouponRedemption(appliedCoupon.code);
          res.status(202).json({
            mode: 'nagato',
            transaction: getTransactionById(tx.id) || tx,
            stk,
            message: stk.message,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to send package payment STK push.';
          const status =
            err instanceof Error && typeof (err as Error & { statusCode?: number }).statusCode === 'number'
              ? (err as Error & { statusCode: number }).statusCode
              : 502;
          markTransactionFailed(tx.id, msg);
          res.status(status).json({ error: msg });
        }
        return;
      }

      if (isProduction) {
        res.status(503).json({
          error: 'Live M-Pesa billing gateway is not configured yet. Please configure Nagato credentials before activating plans.',
        });
        return;
      }

      const tx = createPendingPlanPaymentTransaction({
        org,
        planType,
        billing,
        amountKes,
        payerName: user.name || org.name,
        payerPhone: normalizedPhone,
        mode: 'sandbox',
      });
      const finalized = finalizeTransactionPaid(tx.id, `SBX-PLAN-${Date.now().toString(36).toUpperCase()}`);
      if (appliedCoupon?.valid) incrementCouponRedemption(appliedCoupon.code);
      if (finalized?.org) {
        void sendLifecycleWhatsApp('plan_activated', finalized.org, {
          ownerName: user.name,
          planLabel: tx.campaignTitle,
        }).catch(() => undefined);
      }
      res.json({
        mode: 'sandbox',
        organization: finalized?.org || org,
        transaction: finalized?.tx || tx,
        message: `${tx.campaignTitle} activated (${billing}) in sandbox preview.`,
      });
    })
  );

  api.post('/dashboard/coupon/preview', requireOrgAuth, (req, res) => {
    const rawPlan = String(req.body?.planType || 'monthly_1200');
    const planType =
      rawPlan === 'event_800'
        ? 'event_800'
        : rawPlan === 'business_2500'
        ? 'business_2500'
        : 'monthly_1200';
    const billing = req.body?.billing === 'annual' && planType !== 'event_800' ? 'annual' : 'monthly';
    const settings = getPlatformSettings();
    const baseKes =
      planType === 'event_800'
        ? settings.eventPlanKes
        : planType === 'business_2500'
        ? settings.businessPlanKes
        : settings.monthlyPlanKes;
    const originalAmountKes =
      billing === 'annual' ? Math.round(baseKes * 12 * 0.8) : Math.round(baseKes);
    const evaluation = evaluateCoupon(String(req.body?.code || ''), planType, originalAmountKes);
    res.json(evaluation);
  });

  /* ---------- Operator CRM Auth & Nagato Middleman Hub ---------- */
  api.get('/operator/auth/status', (req, res) => {
    res.json({
      ...getOperatorAuthStatus(),
      authenticated: req.sessionKind === 'operator',
    });
  });

  api.post('/operator/auth/claim', (req, res) => {
    const token = claimOperatorPassword(String(req.body?.password || ''));
    res.status(201).json({ token });
  });

  api.post('/operator/auth/login', (req, res) => {
    const password = String(req.body?.password || '');
    if (!password) {
      res.status(400).json({ error: 'Please enter the operator password.' });
      return;
    }
    const token = loginOperator(password);
    if (!token) {
      res.status(401).json({ error: 'Incorrect operator password. Double-check and try again.' });
      return;
    }
    res.json({ token });
  });

  api.post(
    '/operator/nagato/ping',
    requireOperatorAuth,
    asyncRoute(async (_req, res) => {
      const [status, dbHealth] = await Promise.all([
        probeIntegrationHealth(true, getPlatformSettings()),
        getDatabaseHealth(),
      ]);
      res.json({ ...status, databaseMode: dbHealth.mode });
    })
  );

  api.get(
    '/operator/nagato/setup/status',
    requireOperatorAuth,
    asyncRoute(async (_req, res) => {
      const status = await getNagatoSetupStatus();
      res.json(status);
    })
  );

  api.post(
    '/operator/nagato/setup/start',
    requireOperatorAuth,
    asyncRoute(async (_req, res) => {
      const result = await startNagatoSetupWizard();
      res.json(result);
    })
  );

  api.get(
    '/operator/nagato/wallet/balance',
    requireOperatorAuth,
    asyncRoute(async (_req, res) => {
      const balance = await getNagatoWalletBalance();
      res.json(balance);
    })
  );

  api.post(
    '/operator/platform-channel',
    requireOperatorAuth,
    asyncRoute(async (req, res) => {
      const b = req.body || {};
      const channelType =
        b.channelType === 'paybill' || b.channelType === 'bank' ? b.channelType : 'till';
      const shortCode = String(b.shortCode || '').trim();
      const accountNumber = b.accountNumber ? String(b.accountNumber).trim() : undefined;
      const accountName = String(b.accountName || 'FundTracka Platform').trim();
      const rawId = Number(b.payheroChannelId || 0);
      const payheroChannelId = Number.isInteger(rawId) && rawId > 0 ? rawId : undefined;

      if (!shortCode && !payheroChannelId) {
        res.status(400).json({ error: 'Provide either your PayHero Channel ID or your Till/Paybill number.' });
        return;
      }

      const reg = await registerPlatformBillingChannel({
        channelType,
        shortCode,
        accountNumber,
        accountName,
        payheroChannelId,
      });
      const settings = updatePlatformBillingChannel(reg.channel);
      res.json({
        ok: true,
        settings,
        message: reg.message,
      });
    })
  );

  api.post(
    '/operator/db/reset-fresh',
    requireOperatorAuth,
    asyncRoute(async (req, res) => {
      const confirmText = String(req.body?.confirmText || '').trim();
      if (confirmText !== 'CLEAR LIVE') {
        res.status(400).json({
          error: 'Type exact confirmation text "CLEAR LIVE" before resetting the database.',
        });
        return;
      }
      const cleared = await resetDatabaseToCleanLiveState();
      res.json({
        ok: true,
        cleared,
        message: `Clean live database ready (${cleared.clearedOrgs} test orgs, ${cleared.clearedTransactions} transactions, ${cleared.clearedTickets} tickets cleared). Settings, API keys & operator login preserved.`,
      });
    })
  );

  api.post(
    '/operator/nagato/sync-channel/:orgId',
    requireOperatorAuth,
    asyncRoute(async (req, res) => {
      const org = getOrganizationById(String(req.params.orgId || ''));
      if (!org) {
        res.status(404).json({ error: 'Organization not found.' });
        return;
      }
      const reg = await autoRegisterPayHeroChannel(org, org.destination);
      const destRes = updateOrgDestination(org.id, {
        ...org.destination,
        payheroChannelId: reg.channelId || org.destination.payheroChannelId,
        channelStatus: reg.status,
        registeredAtMs: Date.now(),
      });
      res.json({ organization: destRes?.org || org, channelRegistration: reg });
    })
  );

  api.post('/operator/orgs/:orgId/extend-trial', requireOperatorAuth, (req, res) => {
    const days = Math.max(1, Math.min(365, Math.round(Number(req.body?.days) || 7)));
    const updated = startOrExtendOrgTrial(String(req.params.orgId || ''), days);
    if (!updated) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }
    void sendLifecycleWhatsApp('trial_live', updated).catch(() => undefined);
    res.json({ organization: updated, message: `Extended trial by ${days} days.` });
  });

  api.get('/operator/coupons', requireOperatorAuth, (_req, res) => {
    res.json({ coupons: listCoupons() });
  });

  api.post('/operator/coupons', requireOperatorAuth, (req, res) => {
    const b = req.body || {};
    const discountType =
      b.discountType === 'fixed_kes' || b.discountType === 'trial_days'
        ? b.discountType
        : 'percent';
    const appliesTo =
      b.appliesTo === 'event_800' ||
      b.appliesTo === 'monthly_1200' ||
      b.appliesTo === 'business_2500'
        ? b.appliesTo
        : 'all';
    const coupon = upsertCoupon({
      id: b.id ? String(b.id) : undefined,
      code: String(b.code || ''),
      description: b.description ? String(b.description) : undefined,
      discountType,
      value: Number(b.value),
      appliesTo,
      maxRedemptions: b.maxRedemptions !== undefined ? Number(b.maxRedemptions) : 0,
      expiresAtMs:
        b.expiresAtMs === null
          ? null
          : b.expiresAtMs
          ? Number(b.expiresAtMs)
          : undefined,
      active: typeof b.active === 'boolean' ? b.active : true,
      showOnSite: typeof b.showOnSite === 'boolean' ? b.showOnSite : false,
    });
    res.json({ coupon });
  });

  api.delete('/operator/coupons/:id', requireOperatorAuth, (req, res) => {
    const ok = deleteCoupon(String(req.params.id || ''));
    if (!ok) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    res.json({ ok: true });
  });

  api.get('/operator/api-keys', requireOperatorAuth, (_req, res) => {
    res.json({ keys: listCrmApiKeys() });
  });

  api.post('/operator/api-keys', requireOperatorAuth, (req, res) => {
    const issued = issueCrmApiKey(
      String(req.body?.label || 'Nagato CRM Hub'),
      Array.isArray(req.body?.scopes) ? req.body.scopes : []
    );
    res.status(201).json(issued);
  });

  api.delete('/operator/api-keys/:id', requireOperatorAuth, (req, res) => {
    revokeCrmApiKey(String(req.params.id));
    res.json({ ok: true });
  });

  // Admin website picture upload (strict binary magic-byte + MIME validated)
  api.post('/operator/media/upload', requireOperatorAuth, (req, res) => {
    const { mimeType, dataBase64 } = req.body || {};
    const check = inspectUploadedImage(dataBase64, mimeType);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const fileName = `site_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}${check.ext}`;
    const fullPath = path.resolve(UPLOADS_DIR, fileName);
    if (!fullPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(fullPath, check.buffer);
    res.status(201).json({ url: `/uploads/${fileName}` });
  });

  // Admin website copy & pictures editor
  api.put('/operator/site-content', requireOperatorAuth, (req, res) => {
    const patch = req.body?.siteContent ?? req.body ?? {};
    if (!patch || typeof patch !== 'object') {
      res.status(400).json({ error: 'Invalid site content payload.' });
      return;
    }
    const imageKeys = [
      'heroImageUrl',
      'simChurchImageUrl',
      'simShopImageUrl',
      'simLandlordImageUrl',
      'simEventImageUrl',
      'simFreelanceImageUrl',
      'eventSpotlightImageUrl',
      'qrShowcaseImageUrl',
      'aboutBannerImageUrl',
      'guidesBannerImageUrl',
      'ogShareImageUrl',
    ];
    for (const key of imageKeys) {
      const val = (patch as Record<string, unknown>)[key];
      if (typeof val === 'string' && val.trim() && !isSafeImageUrl(val)) {
        res.status(400).json({
          error: `Image URL for ${key} must use https://, /images/, or an uploaded image.`,
        });
        return;
      }
    }
    const settings = updatePlatformSettings({ siteContent: patch });
    res.json({ ok: true, settings, siteContent: settings.siteContent || {} });
  });

  /* ---------- Inbound CRM API (Authenticated by X-FundTracka-Key OR Operator Session) ---------- */
  api.get(
    '/crm/overview',
    requireCrmApiKey,
    asyncRoute(async (_req, res) => {
      const settings = getPlatformSettings();
      const [health, dbHealth] = await Promise.all([
        probeIntegrationHealth(false, settings),
        getDatabaseHealth(),
      ]);
      res.json({
        ...buildCrmOverview(),
        health: {
          ...health,
          databaseMode: dbHealth.mode,
        },
      });
    })
  );

  api.get('/crm/organizations', requireCrmApiKey, (_req, res) => {
    res.json({ organizations: listOrganizations() });
  });

  api.get('/crm/transactions', requireCrmApiKey, (req, res) => {
    const orgId = req.query.orgId ? String(req.query.orgId) : undefined;
    res.json({ transactions: listTransactions(orgId) });
  });

  api.get('/crm/whatsapp-log', requireCrmApiKey, (req, res) => {
    const orgId = req.query.orgId ? String(req.query.orgId) : undefined;
    res.json({ logs: listWhatsAppLogs(orgId) });
  });

  api.patch('/crm/settings', requireCrmApiKey, (req, res) => {
    const settings = updatePlatformSettings(req.body || {});
    res.json({ settings });
  });

  api.post('/crm/organizations/:orgId/wallet/adjust', requireCrmApiKey, (req, res) => {
    const amountKes = Number(req.body?.amountKes || 0);
    const note = String(req.body?.note || 'Nagato CRM adjustment');
    if (!Number.isFinite(amountKes) || amountKes === 0) {
      res.status(400).json({ error: 'Provide a non-zero amountKes.' });
      return;
    }
    const result = adjustOrgWallet(String(req.params.orgId), amountKes, 'adjustment', note);
    if (!result) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }
    res.json(result);
  });

  api.post('/crm/organizations/:orgId/channel/verify', requireCrmApiKey, (req, res) => {
    const org = getOrganizationById(String(req.params.orgId));
    if (!org) {
      res.status(404).json({ error: 'Organization not found.' });
      return;
    }
    const channelId = Number(req.body?.payheroChannelId || org.destination.payheroChannelId || 0);
    const destRes = updateOrgDestination(org.id, {
      ...org.destination,
      payheroChannelId: channelId || undefined,
      channelStatus: 'verified',
      registeredAtMs: Date.now(),
    });
    res.json({ organization: destRes?.org || org });
  });

  app.use('/api/v1', api);

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON payload.' });
      return;
    }
    const explicitStatus =
      err instanceof Error && typeof (err as Error & { statusCode?: number }).statusCode === 'number'
        ? (err as Error & { statusCode: number }).statusCode
        : undefined;
    if (explicitStatus && explicitStatus >= 400 && explicitStatus < 500) {
      res.status(explicitStatus).json({ error: err instanceof Error ? err.message : 'Request rejected.' });
      return;
    }
    if (err instanceof Error && (err.message.includes('already') || err.message.includes('not found') || err.message.includes('Cannot remove') || err.message.includes('Primary owner'))) {
      res.status(400).json({ error: err.message });
      return;
    }
    console.error('[FundTracka API Error]', err);
    const statusCode = explicitStatus || 500;
    const message = statusCode >= 500 ? 'Unexpected server error. Please try again.' : err instanceof Error ? err.message : 'Request failed.';
    res.status(statusCode).json({ error: message });
  });

  // Dev Vite middleware or production static SPA
  const distDir = process.env.FUNDTRACKA_DIST_DIR
    ? path.resolve(process.env.FUNDTRACKA_DIST_DIR)
    : path.join(APP_ROOT, 'dist');
  const serveBuiltOnly = Boolean(process.env.FUNDTRACKA_DIST_DIR) || isProduction;
  if (!serveBuiltOnly) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: APP_ROOT,
      configFile: path.join(APP_ROOT, 'vite.config.ts'),
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    const indexFile = path.join(distDir, 'index.html');
    const cachedTemplate = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : '';
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      if (req.path.startsWith('/assets/')) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).type('text/plain').send('Asset not found.');
        return;
      }
      if (cachedTemplate) {
        const rendered = buildDynamicHtml(cachedTemplate, req);
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.status(rendered.statusCode).type('html').send(rendered.html);
      } else if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  const trialTimer = setInterval(() => {
    void sweepTrialNotifications().catch(() => undefined);
  }, 15 * 60 * 1000);
  trialTimer.unref?.();
  void sweepTrialNotifications().catch(() => undefined);

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`FundTracka server listening on http://localhost:${PORT} (db=${getDatabaseMode()})`);
  });

  const handleShutdown = () => {
    clearInterval(trialTimer);
    server.close(async () => {
      await shutdownStore();
      process.exit(0);
    });
  };
  process.on('SIGTERM', handleShutdown);
  process.on('SIGINT', handleShutdown);
}

startServer().catch((err) => {
  console.error('FundTracka startup failed:', err);
  process.exit(1);
});
