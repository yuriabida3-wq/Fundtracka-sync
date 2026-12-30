import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSeoPage, sanitizePayParams } from '../seoPages';
import type { Organization, PlatformSettings } from '../../src/types/fundtracka';

const settings: PlatformSettings = {
  eventPlanKes: 800,
  monthlyPlanKes: 1200,
  businessPlanKes: 2900,
  whatsappUnitFeeKes: 1.5,
  payheroWhatsappWholesaleKes: 0.7,
  markupTiers: [],
  siteContent: { supportEmail: 'support@fundtracka.store' },
  updatedAtMs: 0,
};

const sampleOrg: Organization = {
  id: 'org_1',
  slug: 'karibu-shop',
  name: 'Karibu Shop',
  category: 'business',
  tagline: 'Fresh local groceries',
  description: 'Order and pay with M-Pesa.',
  location: 'Nairobi',
  planType: 'monthly_1200',
  planStatus: 'active',
  brandColor: '#2563EB',
  destination: {
    type: 'till',
    providerName: 'Safaricom M-Pesa Buy Goods',
    shortCode: '5482910',
    accountName: 'Karibu Shop',
    channelStatus: 'verified',
  },
  walletBalanceKes: 500,
  lowBalanceThresholdKes: 100,
  whatsappEnabled: false,
  whatsappTemplate: '',
  contactPhone: '0712345678',
  contactEmail: 'secret@example.ke',
  showPublicExpenses: false,
  createdAtMs: 0,
};

test('Every public page renders real HTML with exactly one H1, unique title, description, and canonical', () => {
  const routes = [
    '/',
    '/about',
    '/contact',
    '/pricing',
    '/privacy',
    '/guides',
    '/guides/church-fundraising-mpesa-qr',
    '/guides/track-rent-paid-by-mpesa',
    '/tools/mpesa-qr-poster',
    '/c/karibu-shop',
  ];
  const titles = new Set<string>();
  const canonicals = new Set<string>();

  for (const pathname of routes) {
    const page = buildSeoPage({
      pathname,
      query: {},
      baseUrl: 'https://fundtracka.store',
      settings,
      org: pathname.startsWith('/c/') ? sampleOrg : undefined,
      orgCampaigns: [],
      publicOrgs: [sampleOrg],
    });
    assert.equal(page.statusCode, 200, pathname);
    assert.match(page.robots, /^index, follow/);
    const h1Matches = page.bodyHtml.match(/<h1\b/gi) || [];
    assert.equal(h1Matches.length, 1, `Expected 1 H1 on ${pathname}, got ${h1Matches.length}`);
    assert.ok(page.description.length >= 60, `Description too short on ${pathname}`);
    assert.equal(titles.has(page.title), false, `Duplicate title on ${pathname}`);
    assert.equal(canonicals.has(page.canonical), false, `Duplicate canonical on ${pathname}`);
    titles.add(page.title);
    canonicals.add(page.canonical);
  }
});

test('Guide pages include direct answer, steps, FAQs, tool & /start links, and AEO JSON-LD', () => {
  const pricing = buildSeoPage({ pathname: '/pricing', query: {}, baseUrl: 'https://fundtracka.store', settings });
  assert.match(pricing.bodyHtml, /7-day free trial/);

  const home = buildSeoPage({ pathname: '/', query: {}, baseUrl: 'https://fundtracka.store', settings });
  assert.match(home.bodyHtml, /7-Day Free Trial/);
  assert.match(home.bodyHtml, /event tickets/i);

  for (const pathname of [
    '/guides/sell-event-tickets-mpesa-qr-kenya',
    '/guides/mpesa-payment-link-kenya',
    '/guides/church-fundraising-mpesa-qr',
    '/guides/track-rent-paid-by-mpesa',
  ]) {
    const page = buildSeoPage({ pathname, query: {}, baseUrl: 'https://fundtracka.store', settings });
    assert.match(page.bodyHtml, /Short Answer/);
    assert.match(page.bodyHtml, /Common Questions/);
    assert.match(page.bodyHtml, /href="\/tools\/mpesa-qr-poster"/);
    assert.match(page.bodyHtml, /href="\/start"/);
    assert.ok(page.jsonLd);
    const graph = (page.jsonLd as { '@graph': Array<{ '@type': string }> })['@graph'];
    const types = graph.map((item) => item['@type']);
    assert.ok(types.includes('Article'));
    assert.ok(types.includes('HowTo'));
    assert.ok(types.includes('FAQPage'));
    assert.ok(types.includes('BreadcrumbList'));
  }
});

test('Private routes and unknown pages return noindex, and unknown org returns 404', () => {
  for (const pathname of ['/dashboard', '/operator', '/login', '/start', '/onboarding', '/pay']) {
    const page = buildSeoPage({ pathname, query: {}, baseUrl: 'https://fundtracka.store', settings });
    assert.equal(page.robots, 'noindex, nofollow', pathname);
  }
  const missing = buildSeoPage({
    pathname: '/c/does-not-exist',
    query: {},
    baseUrl: 'https://fundtracka.store',
    settings,
  });
  assert.equal(missing.statusCode, 404);
  assert.equal(missing.robots, 'noindex, nofollow');

  const draftOrg: Organization = {
    ...sampleOrg,
    slug: 'draft-shop',
    planStatus: 'trial',
    destination: { ...sampleOrg.destination, shortCode: '' },
  };
  const draftPage = buildSeoPage({
    pathname: '/c/draft-shop',
    query: {},
    baseUrl: 'https://fundtracka.store',
    settings,
    org: draftOrg,
    orgCampaigns: [],
  });
  assert.equal(draftPage.statusCode, 200);
  assert.equal(draftPage.robots, 'noindex, nofollow');
  assert.match(draftPage.bodyHtml, /Setup Preview Mode/i);
});

test('/pay route escapes untrusted query params and strips non-digits from code', () => {
  const clean = sanitizePayParams({
    name: '<script>alert(1)</script> Shop',
    type: 'paybill',
    code: '400-200abc',
    acc: 'RENT" onmouseover="x',
  });
  assert.equal(clean.code, '400200');
  const page = buildSeoPage({
    pathname: '/pay',
    query: { name: '<script>alert(1)</script> Shop', type: 'paybill', code: '400200', acc: 'RENT"1' },
    baseUrl: 'https://fundtracka.store',
    settings,
  });
  assert.equal(page.bodyHtml.includes('<script>'), false);
  assert.match(page.bodyHtml, /&lt;script&gt;/);
  assert.match(page.bodyHtml, /not an official Safaricom service/i);
  assert.match(page.bodyHtml, /Powered by/);
});

test('Public org SSR hides collected money totals by default and renders live ticket capacity & Event JSON-LD', () => {
  const campaigns = [
    {
      id: 'cmp_evt',
      orgId: sampleOrg.id,
      slug: 'vip-summit-pass',
      title: 'VIP Summit Pass',
      categoryLabel: 'Event Ticket',
      summary: 'Full access pass',
      description: 'VIP access with QR check-in.',
      itemType: 'ticket' as const,
      unitAmountKes: 1500,
      pricingMode: 'fixed' as const,
      suggestedAmountsKes: [1500],
      ticketCapacity: 200,
      ticketsSold: 190,
      ticketsRemaining: 10,
      eventDateIso: '2026-11-15',
      eventVenue: 'Sarit Expo, Nairobi',
      goalAmountKes: 300000,
      raisedAmountKes: 285000,
      contributorCount: 190,
      imageUrl: '/images/event-gathering.jpg',
      featured: true,
      published: true,
      createdAtMs: 0,
    },
  ];
  const page = buildSeoPage({
    pathname: '/c/karibu-shop',
    query: {},
    baseUrl: 'https://fundtracka.store',
    settings,
    org: { ...sampleOrg, showPublicTotals: false },
    orgCampaigns: campaigns,
  });
  assert.match(page.bodyHtml, /10 of 200 tickets remaining/);
  assert.equal(page.bodyHtml.includes('285,000'), false);
  assert.equal(page.bodyHtml.includes('300,000'), false);
  const graph = (page.jsonLd as { '@graph': Array<Record<string, unknown>> })['@graph'];
  assert.equal(graph[0]['@type'], 'Event');
  assert.equal(graph[0].maximumAttendeeCapacity, 200);
  assert.equal(graph[0].remainingAttendeeCapacity, 10);
  assert.equal((graph[0].offers as { availability: string }).availability, 'https://schema.org/LimitedAvailability');

  const soldOutPage = buildSeoPage({
    pathname: '/c/karibu-shop',
    query: {},
    baseUrl: 'https://fundtracka.store',
    settings,
    org: sampleOrg,
    orgCampaigns: [{ ...campaigns[0], ticketsSold: 200, ticketsRemaining: 0 }],
  });
  assert.match(soldOutPage.bodyHtml, /Sold out/);
  const soldOutGraph = (soldOutPage.jsonLd as { '@graph': Array<Record<string, unknown>> })['@graph'];
  assert.equal((soldOutGraph[0].offers as { availability: string }).availability, 'https://schema.org/SoldOut');
});

test('Home and pricing SSR responses embed FAQPage schema and contain no bank copy', () => {
  for (const pathname of ['/', '/pricing', '/about', '/guides']) {
    const page = buildSeoPage({ pathname, query: {}, baseUrl: 'https://fundtracka.store', settings });
    assert.equal(/\bbank\b/i.test(page.bodyHtml), false, `Found bank wording on ${pathname}`);
    if (pathname === '/' || pathname === '/pricing') {
      assert.equal((page.jsonLd as { '@type': string })['@type'], 'FAQPage');
    }
  }
});
