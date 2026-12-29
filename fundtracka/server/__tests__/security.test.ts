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
    amountKes: 1200,
    payerName: 'Amina Test',
    payerPhone: '254712000111',
    mode: 'sandbox',
  });
  store.finalizeTransactionPaid(planTx.id, 'MPESA-PLAN-1');

  const refreshed = store.getOrganizationById(created.org.id)!;
  assert.equal(refreshed.planStatus, 'active');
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
