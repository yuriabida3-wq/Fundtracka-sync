import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fundtracka-sec-test-'));
process.env.FUNDTRACKA_DATA_DIR = tmpDataDir;
process.env.SEED_DEMO_DATA = 'true';

const store = await import('../store');

test.after(() => {
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
});

test('Public organization serialization strips internal wallet, PayHero channel ID, contact, and WhatsApp fields', async () => {
  await store.initStore();
  const org = store.getOrganizationBySlug('nairobi-impact-gala');
  assert.ok(org);
  const pub = store.serializePublicOrganization(org) as unknown as Record<string, unknown>;
  assert.equal(pub.slug, 'nairobi-impact-gala');
  assert.equal('walletBalanceKes' in pub, false);
  assert.equal('lowBalanceThresholdKes' in pub, false);
  assert.equal('contactPhone' in pub, false);
  assert.equal('contactEmail' in pub, false);
  assert.equal('whatsappEnabled' in pub, false);
  assert.equal('whatsappTemplate' in pub, false);
  const dest = pub.destination as Record<string, unknown>;
  assert.equal('payheroChannelId' in dest, false);
  assert.equal('registeredAtMs' in dest, false);
});

test('Pending ticket holds prevent overselling limited ticketCapacity across concurrent orders', async () => {
  await store.initStore();
  const org = store.getOrganizationBySlug('nairobi-impact-gala')!;
  const limited = store.upsertCampaign(org.id, {
    title: 'VIP Capacity Cap Test Event',
    categoryLabel: 'Tickets',
    itemType: 'ticket',
    pricingMode: 'fixed',
    unitAmountKes: 500,
    goalAmountKes: 2500,
    summary: 'Strict capacity event',
    description: 'Testing ticket reservation holds',
    imageUrl: '/images/event-gathering.jpg',
    published: true,
    ticketCapacity: 3,
    listedOnPublicEvents: true,
  });

  store.adjustOrgWallet(org.id, 1000, 'topup', 'Capacity test float');

  const tx1 = store.createPendingTransaction({
    org,
    campaign: limited,
    payerName: 'Alice',
    payerPhone: '254712345001',
    quantity: 2,
    amountKes: 1000,
    mode: 'sandbox',
  });
  assert.equal(store.getAvailableTicketSeats(limited.id).remaining, 1);

  assert.throws(
    () =>
      store.createPendingTransaction({
        org,
        campaign: limited,
        payerName: 'Bob',
        payerPhone: '254712345002',
        quantity: 2,
        amountKes: 1000,
        mode: 'sandbox',
      }),
    /Only 1 ticket\(s\) remaining/
  );

  const fin = store.finalizeTransactionPaid(tx1.id, 'MPESA-CAP-1');
  assert.ok(fin && !fin.capacityExceeded);
  assert.equal(fin.tickets.length, 2);
});

test('Service wallet blocks dispatch when float is insufficient and never goes negative', async () => {
  await store.initStore();
  const org = store.getOrganizationBySlug('nairobi-impact-gala')!;
  const camp = store.listCampaigns(org.id, false)[0];

  const current = org.walletBalanceKes;
  if (current > 2) {
    store.adjustOrgWallet(org.id, -(current - 2), 'adjustment', 'Drain to KES 2 for wallet floor test');
  }
  assert.equal(org.walletBalanceKes, 2);

  assert.throws(
    () =>
      store.createPendingTransaction({
        org,
        campaign: camp,
        payerName: 'Carl',
        payerPhone: '254712345003',
        quantity: 1,
        amountKes: 5000,
        mode: 'sandbox',
      }),
    /service wallet needs a top-up/i
  );

  assert.throws(
    () => store.adjustOrgWallet(org.id, -50, 'adjustment', 'Illegal negative debit'),
    /cannot go negative/i
  );

  const smallTx = store.createPendingTransaction({
    org,
    campaign: camp,
    payerName: 'Dana',
    payerPhone: '254712345004',
    quantity: 1,
    amountKes: 20,
    mode: 'sandbox',
  });
  store.finalizeTransactionPaid(smallTx.id, 'MPESA-SMALL-1');
  assert.ok(org.walletBalanceKes >= 0);
  store.recordWhatsAppCharge(smallTx.id, 'sent', 'Receipt test');
  assert.ok(org.walletBalanceKes >= 0);
});

test('Account-only free signup starts in setup preview and becomes live after destination and plan activation', async () => {
  await store.initStore();
  const created = store.registerOrganizationAndOwner({
    orgName: 'Zuri Studio Test',
    slug: 'zuri-studio-test',
    ownerName: 'Amina Test',
    email: 'amina@zuristudio.ke',
    phone: '0712000111',
    password: 'password123',
  });

  assert.equal(created.org.planStatus, 'trial');
  assert.equal(created.org.walletBalanceKes, 150);
  assert.equal(store.listWalletLedger(created.org.id).length, 1);
  assert.equal(store.listWalletLedger(created.org.id)[0].reference, 'STARTER-150');
  assert.equal(created.org.destination.shortCode, '');
  assert.equal(store.serializePublicOrganization(created.org).isLive, false);

  store.upsertCampaign(created.org.id, {
    title: 'Workshop Ticket',
    itemType: 'ticket',
    pricingMode: 'fixed',
    unitAmountKes: 800,
    listedOnPublicEvents: true,
    published: true,
  });

  // Draft/unpaid orgs must not appear in public events directory
  assert.equal(
    store.listPublicEvents().some((e) => e.orgSlug === 'zuri-studio-test'),
    false
  );

  // Add payout destination & pay plan
  store.updateOrgDestination(created.org.id, {
    type: 'till',
    providerName: 'Safaricom M-Pesa Buy Goods',
    shortCode: '5499999',
    accountName: 'Zuri Studio Test',
    channelStatus: 'registered',
  });
  const planTx = store.createPendingPlanPaymentTransaction({
    org: created.org,
    planType: 'monthly_1200',
    billing: 'annual',
    amountKes: 11520,
    payerName: 'Amina Test',
    payerPhone: '254712000111',
    mode: 'sandbox',
  });
  assert.equal(planTx.campaignTitle, 'Organization Plan (Annual)');
  store.finalizeTransactionPaid(planTx.id, 'MPESA-PLAN-1');

  const refreshed = store.getOrganizationById(created.org.id)!;
  assert.equal(refreshed.planStatus, 'active');
  assert.equal(refreshed.walletBalanceKes, 150);
  assert.equal(store.canAffordWhatsAppReceipt(created.org.id), true);
  assert.equal(store.serializePublicOrganization(refreshed).isLive, true);
  assert.equal(
    store.listPublicEvents().some((e) => e.orgSlug === 'zuri-studio-test'),
    true
  );
});

test('Reset database to clean live state succeeds atomically', async () => {
  await store.initStore();
  const res = await store.resetDatabaseToCleanLiveState();
  assert.equal(res.databaseMode, 'json');
  assert.equal(store.getOrganizationBySlug('nairobi-impact-gala'), undefined);
});

test('Nagato webhook HMAC verification supports new raw-body contract and legacy timestamped format', async () => {
  const { createHmac } = await import('node:crypto');
  const { verifyNagatoWebhookSignature } = await import('../integrations');

  const prevSecret = process.env.NAGATO_WEBHOOK_SECRET;
  try {
    delete process.env.NAGATO_WEBHOOK_SECRET;
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.succeeded', reference: 'NGT_123' }));
    const missingSecret = verifyNagatoWebhookSignature(rawBody, { 'x-nagato-signature': 'sha256=abc' });
    assert.equal(missingSecret.ok, false);
    if (!missingSecret.ok) assert.equal(missingSecret.status, 503);

    process.env.NAGATO_WEBHOOK_SECRET = 'whsec_test_secret_123';
    const rawSig = createHmac('sha256', 'whsec_test_secret_123').update(rawBody).digest('hex');
    assert.deepEqual(
      verifyNagatoWebhookSignature(rawBody, { 'x-nagato-signature': `sha256=${rawSig}` }),
      { ok: true }
    );

    const badSig = verifyNagatoWebhookSignature(rawBody, { 'x-nagato-signature': 'sha256=deadbeef' });
    assert.equal(badSig.ok, false);
    if (!badSig.ok) assert.equal(badSig.status, 401);

    const nowSec = String(Math.floor(Date.now() / 1000));
    const tsSig = createHmac('sha256', 'whsec_test_secret_123')
      .update(`${nowSec}.${rawBody.toString('utf8')}`)
      .digest('hex');
    assert.deepEqual(
      verifyNagatoWebhookSignature(rawBody, {
        'x-nagato-signature': `sha256=${tsSig}`,
        'x-nagato-timestamp': nowSec,
      }),
      { ok: true }
    );

    const oldSec = String(Math.floor(Date.now() / 1000) - 600);
    const staleSig = createHmac('sha256', 'whsec_test_secret_123')
      .update(`${oldSec}.${rawBody.toString('utf8')}`)
      .digest('hex');
    const staleRes = verifyNagatoWebhookSignature(rawBody, {
      'x-nagato-signature': `sha256=${staleSig}`,
      'x-nagato-timestamp': oldSec,
    });
    assert.equal(staleRes.ok, false);
    if (!staleRes.ok) assert.equal(staleRes.status, 401);
  } finally {
    if (prevSecret === undefined) delete process.env.NAGATO_WEBHOOK_SECRET;
    else process.env.NAGATO_WEBHOOK_SECRET = prevSecret;
  }
});

test('Signup with a Till/Paybill immediately activates the 7-day free trial and grants KES 150 starter wallet credit', async () => {
  await store.initStore();
  const created = store.registerOrganizationAndOwner({
    orgName: 'Kili Roasters Shop',
    slug: 'kili-roasters-shop',
    category: 'business',
    ownerName: 'Njeri Wanjiku',
    email: 'njeri@kiliroasters.ke',
    phone: '0722000111',
    password: 'password123',
    destination: {
      type: 'till',
      providerName: 'Safaricom M-Pesa Buy Goods',
      shortCode: '5488111',
      accountName: 'Kili Roasters',
      channelStatus: 'registered',
    },
  });

  assert.equal(created.org.planStatus, 'trial');
  assert.ok(typeof created.org.trialStartedAtMs === 'number');
  assert.ok(typeof created.org.trialEndsAtMs === 'number');
  assert.ok(created.org.trialEndsAtMs! > created.org.trialStartedAtMs!);
  const trialDays = store.getPlatformSettings().trialDays ?? 7;
  const approxMs = trialDays * 24 * 60 * 60 * 1000;
  assert.ok(Math.abs(created.org.trialEndsAtMs! - created.org.trialStartedAtMs! - approxMs) < 5000);
  assert.equal(created.org.walletBalanceKes, 150);
  assert.ok(typeof created.org.starterCreditGrantedAtMs === 'number');

  const pub = store.serializePublicOrganization(created.org);
  assert.equal(pub.isLive, true);
  assert.equal(pub.trialActive, true);
});

test('Storefront fulfillment settings clamp delivery fee and serialize publicly', async () => {
  await store.initStore();
  const org = store.getOrganizationBySlug('kili-roasters-shop');
  assert.ok(org);

  const updated = store.updateOrganization(org.id, {
    storePickupEnabled: true,
    storePickupAddress: 'Sarit Centre, Ground Floor, Westlands',
    storePickupHours: 'Mon-Sat 9:00 AM - 6:00 PM',
    storeDeliveryEnabled: true,
    storeDeliveryFeeKes: 999999,
    storeDeliveryArea: 'Nairobi & Environs',
  });
  assert.ok(updated);
  assert.equal(updated.storeDeliveryFeeKes, 0);

  const updatedNormal = store.updateOrganization(org.id, {
    storeDeliveryFeeKes: 250,
  });
  assert.equal(updatedNormal?.storeDeliveryFeeKes, 250);

  const pub = store.serializePublicOrganization(updatedNormal!);
  assert.equal(pub.storePickupEnabled, true);
  assert.equal(pub.storePickupAddress, 'Sarit Centre, Ground Floor, Westlands');
  assert.equal(pub.storePickupHours, 'Mon-Sat 9:00 AM - 6:00 PM');
  assert.equal(pub.storeDeliveryEnabled, true);
  assert.equal(pub.storeDeliveryFeeKes, 250);
  assert.equal(pub.storeDeliveryArea, 'Nairobi & Environs');
});

test('Product stock holds prevent overselling across multi-item orders and decrement on paid finalization', async () => {
  await store.initStore();
  const org = store.getOrganizationBySlug('kili-roasters-shop')!;
  store.adjustOrgWallet(org.id, 1000, 'topup', 'E-commerce test float');

  const beans = store.upsertCampaign(org.id, {
    title: 'Single Origin Arabica 500g',
    categoryLabel: 'Coffee',
    itemType: 'product',
    pricingMode: 'fixed',
    unitAmountKes: 900,
    sku: 'KILI-AR-500',
    stockQuantity: 3,
    allowPickup: true,
    allowDelivery: true,
    published: true,
  });
  const mug = store.upsertCampaign(org.id, {
    title: 'Ceramic Pour-Over Mug',
    categoryLabel: 'Accessories',
    itemType: 'product',
    pricingMode: 'fixed',
    unitAmountKes: 600,
    sku: 'KILI-MUG-01',
    stockQuantity: 5,
    allowPickup: true,
    allowDelivery: true,
    published: true,
  });

  const orderItems = [
    {
      campaignId: beans.id,
      title: beans.title,
      sku: beans.sku,
      unitPriceKes: beans.unitAmountKes,
      quantity: 2,
      lineTotalKes: 1800,
      imageUrl: beans.imageUrl,
    },
    {
      campaignId: mug.id,
      title: mug.title,
      sku: mug.sku,
      unitPriceKes: mug.unitAmountKes,
      quantity: 1,
      lineTotalKes: 600,
      imageUrl: mug.imageUrl,
    },
  ];

  const tx = store.createPendingTransaction({
    org,
    campaign: beans,
    payerName: 'Kamau Buyer',
    payerPhone: '254712345100',
    amountKes: 2650,
    mode: 'sandbox',
    isProductOrder: true,
    orderItems,
    subtotalKes: 2400,
    deliveryFeeKes: 250,
    fulfillmentMode: 'delivery',
    deliveryAddress: 'Kilimani, Ring Road, Nairobi',
    deliveryLat: -1.2921,
    deliveryLng: 36.782,
    deliveryNotes: 'Call at main gate',
  });

  assert.equal(store.getAvailableProductStock(beans.id).remaining, 1);
  assert.equal(store.getAvailableProductStock(mug.id).remaining, 4);

  // Overselling beans should fail with 409
  assert.throws(
    () =>
      store.createPendingTransaction({
        org,
        campaign: beans,
        payerName: 'Second Buyer',
        payerPhone: '254712345101',
        amountKes: 1800,
        mode: 'sandbox',
        isProductOrder: true,
        orderItems: [
          {
            campaignId: beans.id,
            title: beans.title,
            unitPriceKes: beans.unitAmountKes,
            quantity: 2,
            lineTotalKes: 1800,
          },
        ],
        subtotalKes: 1800,
        deliveryFeeKes: 0,
        fulfillmentMode: 'pickup',
      }),
    /Only 1 left in stock/
  );

  const fin = store.finalizeTransactionPaid(tx.id, 'MPESA-ORD-1');
  assert.ok(fin && !fin.capacityExceeded);
  assert.equal(fin.tx.fulfillmentStatus, 'pending');
  assert.equal(store.getCampaignById(beans.id)?.stockSold, 2);
  assert.equal(store.getCampaignById(mug.id)?.stockSold, 1);
  assert.equal(store.getAvailableProductStock(beans.id).remaining, 1);
  assert.equal(store.getAvailableProductStock(mug.id).remaining, 4);
});

test('updateOrderFulfillmentStatus transitions product orders and rejects wrong org or non-product tx', async () => {
  await store.initStore();
  const org = store.getOrganizationBySlug('kili-roasters-shop')!;
  const orderTx = store.listTransactions(org.id).find((t) => t.isProductOrder);
  assert.ok(orderTx);

  const preparing = store.updateOrderFulfillmentStatus(org.id, orderTx.id, 'preparing');
  assert.equal(preparing?.fulfillmentStatus, 'preparing');
  assert.ok(typeof preparing?.fulfillmentUpdatedAtMs === 'number');

  const out = store.updateOrderFulfillmentStatus(org.id, orderTx.id, 'out_for_delivery');
  assert.equal(out?.fulfillmentStatus, 'out_for_delivery');

  const wrongOrg = store.updateOrderFulfillmentStatus('org_nonexistent', orderTx.id, 'completed');
  assert.equal(wrongOrg, null);

  const topupTx = store.createPendingWalletTopupTransaction({
    org,
    amountKes: 100,
    payerName: 'Njeri',
    payerPhone: '254722000111',
    mode: 'sandbox',
  });
  const nonProduct = store.updateOrderFulfillmentStatus(org.id, topupTx.id, 'completed');
  assert.equal(nonProduct, null);
});

test('SEO page for business store emits Product JSON-LD and keeps collected totals private', async () => {
  await store.initStore();
  const { buildSeoPage } = await import('../seoPages');
  const org = store.getOrganizationBySlug('kili-roasters-shop')!;
  const campaigns = store.listCampaigns(org.id, false);
  const meta = buildSeoPage({
    pathname: `/c/${org.slug}`,
    query: {},
    baseUrl: 'https://fundtracka.store',
    settings: store.getPlatformSettings(),
    org,
    orgCampaigns: campaigns,
  });

  assert.equal(meta.statusCode, 200);
  const jsonLdStr = JSON.stringify(meta.jsonLd ?? {});
  assert.match(jsonLdStr, /"Product"/);
  assert.match(jsonLdStr, /KILI-AR-500/);
  assert.match(jsonLdStr, /InStock|LimitedAvailability/);
  // Must not leak collected raised amount when showPublicTotals is false
  assert.equal(org.showPublicTotals, false);
  assert.doesNotMatch(meta.bodyHtml, /raised of/i);
  assert.match(meta.bodyHtml, /1 in stock/i);
});

test('buildNagatoCallbackUrl enforces HTTPS in production and allows localhost HTTP only in dev', async () => {
  const { buildNagatoCallbackUrl } = await import('../integrations');
  const prevEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';
    assert.equal(buildNagatoCallbackUrl('https://fundtracka.store'), 'https://fundtracka.store/api/v1/webhooks/nagato');
    assert.equal(buildNagatoCallbackUrl('http://fundtracka.store'), undefined);
    assert.equal(buildNagatoCallbackUrl('http://127.0.0.1:3100'), undefined);

    process.env.NODE_ENV = 'development';
    assert.equal(buildNagatoCallbackUrl('http://127.0.0.1:3100'), 'http://127.0.0.1:3100/api/v1/webhooks/nagato');
    assert.equal(buildNagatoCallbackUrl('http://insecure.example.com'), undefined);
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});

