import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Campaign,
  Coupon,
  CouponDiscountType,
  CouponEvaluation,
  CouponScope,
  CrmApiKeySummary,
  EventTicket,
  ExpenseRecord,
  FulfillmentMode,
  FulfillmentStatus,
  MemberPermissions,
  MemberRole,
  OrderItem,
  Organization,
  OrgUser,
  PaymentDestination,
  PlanType,
  PlatformBillingChannel,
  PlatformSettings,
  PublicCouponSummary,
  PublicEventListing,
  PublicLinkStyle,
  PublicOrganization,
  SiteContent,
  TicketScanResult,
  Transaction,
  WalletLedgerEntry,
  WhatsAppLogEntry,
} from '../src/types/fundtracka';
import {
  calculateStkFeeBreakdown,
  DEFAULT_MARKUP_TIERS,
  roundMoney,
} from '../src/utils/fees';
import { DEFAULT_SITE_CONTENT } from '../src/utils/siteContent';
import {
  awaitPendingPostgresWrites,
  checkPostgresHealth,
  closePostgresPool,
  deleteSessionFromPostgres,
  flushPostgresStatePersist,
  initPostgresSchemaAndLoad,
  isPostgresConfigured,
  loadPersistedSessionsFromPostgres,
  logPostgresAuditEvent,
  persistSessionToPostgres,
  queuePostgresStatePersist,
  resetPostgresOperationalTables,
} from './pgAdapter';

interface StoredUser extends OrgUser {
  passwordHash: string;
}

interface StoredCrmKey extends CrmApiKeySummary {
  keyHash: string;
}

interface SessionRecord {
  tokenHash: string;
  kind: 'org' | 'operator';
  userId?: string;
  orgId?: string;
  createdAtMs: number;
}

interface DatabaseState {
  operatorPasswordHash?: string;
  settings: PlatformSettings;
  organizations: Organization[];
  users: StoredUser[];
  campaigns: Campaign[];
  tickets: EventTicket[];
  expenses: ExpenseRecord[];
  transactions: Transaction[];
  walletLedger: WalletLedgerEntry[];
  whatsappLogs: WhatsAppLogEntry[];
  crmApiKeys: StoredCrmKey[];
  coupons: Coupon[];
}

const DATA_DIR = process.env.FUNDTRACKA_DATA_DIR
  ? path.resolve(process.env.FUNDTRACKA_DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'fundtracka-store.json');

const sessions = new Map<string, SessionRecord>();

export function defaultPermissionsForRole(role: MemberRole): MemberPermissions {
  if (role === 'owner' || role === 'director') {
    return {
      readOnly: false,
      manageCampaigns: true,
      recordExpenses: true,
      exportReports: true,
      manageWallet: true,
      manageTeam: true,
      scanTickets: true,
    };
  }
  if (role === 'treasurer') {
    return {
      readOnly: false,
      manageCampaigns: true,
      recordExpenses: true,
      exportReports: true,
      manageWallet: true,
      manageTeam: false,
      scanTickets: false,
    };
  }
  if (role === 'scanner') {
    return {
      readOnly: false,
      manageCampaigns: false,
      recordExpenses: false,
      exportReports: false,
      manageWallet: false,
      manageTeam: false,
      scanTickets: true,
    };
  }
  return {
    readOnly: true,
    manageCampaigns: false,
    recordExpenses: false,
    exportReports: true,
    manageWallet: false,
    manageTeam: false,
    scanTickets: false,
  };
}

function normalizePermissions(role: MemberRole, custom?: Partial<MemberPermissions>): MemberPermissions {
  if (role === 'owner') return defaultPermissionsForRole('owner');
  const base = defaultPermissionsForRole(role);
  if (!custom) return base;
  const readOnly = Boolean(custom.readOnly);
  if (readOnly) {
    return {
      readOnly: true,
      manageCampaigns: false,
      recordExpenses: false,
      exportReports: custom.exportReports ?? true,
      manageWallet: false,
      manageTeam: false,
      scanTickets: false,
    };
  }
  return {
    readOnly: false,
    manageCampaigns: Boolean(custom.manageCampaigns ?? base.manageCampaigns),
    recordExpenses: Boolean(custom.recordExpenses ?? base.recordExpenses),
    exportReports: Boolean(custom.exportReports ?? base.exportReports),
    manageWallet: Boolean(custom.manageWallet ?? base.manageWallet),
    manageTeam: Boolean(custom.manageTeam ?? base.manageTeam),
    scanTickets: Boolean(custom.scanTickets ?? base.scanTickets),
  };
}

function hashSecretToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

function buildSeedState(): DatabaseState {
  const now = Date.now();
  const day = 86_400_000;
  const demoPw = hashPassword('fundtracka123');

  const graceId = 'org_grace_chapel';
  const acaciaId = 'org_acacia_court';
  const galaId = 'org_impact_gala';

  const organizations: Organization[] = [
    {
      id: graceId,
      name: 'Grace Chapel Karen',
      slug: 'grace-chapel-karen',
      category: 'church',
      tagline: 'Community sanctuary, youth ministry, and direct project stewardship',
      description:
        'Every offering and building pledge goes straight into our church M-Pesa Till with real-time income, expense, and goal tracking for the congregation and elders.',
      location: 'Karen, Nairobi',
      planType: 'monthly_1200',
      planStatus: 'active',
      brandColor: '#2563EB',
      linkStyle: 'classic',
      contactPhone: '254712345001',
      contactEmail: 'pastor@gracechapel.ke',
      whatsappEnabled: true,
      whatsappTemplate:
        'Grace Chapel Karen: Thank you {name} for your KES {amount} contribution to {campaign}. M-Pesa Ref: {receipt}. Funds settled directly to {destination}.',
      showPublicExpenses: false,
      showPublicTotals: false,
      walletBalanceKes: 4850,
      lowBalanceThresholdKes: 500,
      destination: {
        type: 'till',
        providerName: 'Safaricom M-Pesa Buy Goods',
        shortCode: '5482910',
        accountName: 'Grace Chapel Karen Trust',
        payheroChannelId: 4108,
        channelStatus: 'verified',
        registeredAtMs: now - 42 * day,
      },
      createdAtMs: now - 45 * day,
    },
    {
      id: acaciaId,
      name: 'Acacia Court Apartments',
      slug: 'acacia-court-apartments',
      category: 'landlord',
      tagline: 'Automated rent, deposit, and service-charge collection for 48 units',
      description:
        'Select your apartment unit to pay monthly rent or service charges directly into Acacia Court Paybill. Verified receipts arrive immediately on WhatsApp.',
      location: 'Kilimani, Nairobi',
      planType: 'monthly_1200',
      planStatus: 'active',
      brandColor: '#0D9488',
      contactPhone: '254722889014',
      contactEmail: 'manager@acaciacourt.ke',
      whatsappEnabled: true,
      whatsappTemplate:
        'Acacia Court: Rent payment of KES {amount} confirmed for {campaign}. Ref: {receipt}. Settled directly to {destination}. Thank you {name}.',
      showPublicExpenses: false,
      walletBalanceKes: 7420,
      lowBalanceThresholdKes: 800,
      destination: {
        type: 'paybill',
        providerName: 'Safaricom M-Pesa Paybill',
        shortCode: '4092817',
        accountNumber: 'ACACIA',
        accountName: 'Acacia Court Properties Ltd',
        payheroChannelId: 4215,
        channelStatus: 'verified',
        registeredAtMs: now - 35 * day,
      },
      createdAtMs: now - 38 * day,
    },
    {
      id: galaId,
      name: 'Nairobi Impact Gala 2026',
      slug: 'nairobi-impact-gala',
      category: 'event',
      tagline: 'Annual scholarship dinner supporting 120 high school students',
      description:
        'Book individual gala seats, corporate tables, or sponsor a student bursary. Every payment settles straight to the foundation Paybill.',
      location: 'Lavington, Nairobi',
      planType: 'event_800',
      planStatus: 'active',
      brandColor: '#0D9488',
      heroImageUrl: '/images/event-gathering.jpg',
      linkStyle: 'spotlight',
      contactPhone: '254700441122',
      contactEmail: 'events@nairobiimpact.ke',
      whatsappEnabled: true,
      whatsappTemplate:
        'Nairobi Impact Gala: Your KES {amount} booking for {campaign} is confirmed! Ref: {receipt}. Present this receipt at check-in.',
      showPublicExpenses: false,
      showPublicTotals: false,
      walletBalanceKes: 2910,
      lowBalanceThresholdKes: 400,
      destination: {
        type: 'paybill',
        providerName: 'Safaricom M-Pesa Paybill',
        shortCode: '247247',
        accountNumber: '0840291820',
        accountName: 'Nairobi Impact Foundation',
        payheroChannelId: 4390,
        channelStatus: 'verified',
        registeredAtMs: now - 18 * day,
      },
      createdAtMs: now - 20 * day,
    },
  ];

  const users: StoredUser[] = [
    {
      id: 'usr_grace_pastor',
      orgId: graceId,
      name: 'Rev. Samuel Kamau',
      email: 'pastor@gracechapel.ke',
      phone: '254712345001',
      role: 'owner',
      permissions: defaultPermissionsForRole('owner'),
      status: 'active',
      passwordHash: demoPw,
      createdAtMs: now - 45 * day,
    },
    {
      id: 'usr_grace_treasurer',
      orgId: graceId,
      name: 'Faith Wanjiku',
      email: 'treasurer@gracechapel.ke',
      phone: '254712345002',
      role: 'treasurer',
      permissions: defaultPermissionsForRole('treasurer'),
      status: 'active',
      passwordHash: demoPw,
      createdAtMs: now - 44 * day,
    },
    {
      id: 'usr_grace_auditor',
      orgId: graceId,
      name: 'CPA David Ochieng',
      email: 'auditor@gracechapel.ke',
      phone: '254712345003',
      role: 'auditor',
      permissions: defaultPermissionsForRole('auditor'),
      status: 'active',
      passwordHash: demoPw,
      createdAtMs: now - 40 * day,
    },
    {
      id: 'usr_acacia_owner',
      orgId: acaciaId,
      name: 'Grace Njeri',
      email: 'manager@acaciacourt.ke',
      phone: '254722889014',
      role: 'owner',
      permissions: defaultPermissionsForRole('owner'),
      status: 'active',
      passwordHash: demoPw,
      createdAtMs: now - 38 * day,
    },
    {
      id: 'usr_gala_owner',
      orgId: galaId,
      name: 'Brian Mutua',
      email: 'events@nairobiimpact.ke',
      phone: '254700441122',
      role: 'owner',
      permissions: defaultPermissionsForRole('owner'),
      status: 'active',
      passwordHash: demoPw,
      createdAtMs: now - 20 * day,
    },
  ];

  const campaigns: Campaign[] = [
    {
      id: 'cmp_sanctuary_roof',
      orgId: graceId,
      slug: 'sanctuary-roof-phase-2',
      title: 'Sanctuary Roof & Timber Phase 2',
      categoryLabel: 'Building Project',
      summary: 'Final acoustic ceiling, timber beams, and rainwater harvesting gutters for our 600-seat hall.',
      description:
        'Phase 1 foundation and stonework are complete. This final phase covers kiln-dried cypress trusses, arched glass installation, and solar skylight ventilation.',
      imageUrl: '/images/church-project.jpg',
      pricingMode: 'flexible',
      unitAmountKes: 2500,
      suggestedAmountsKes: [500, 1000, 2500, 5000, 10000],
      goalAmountKes: 2500000,
      raisedAmountKes: 1684500,
      contributorCount: 312,
      published: true,
      featured: true,
      unitPromptLabel: 'Fellowship / Family Name (optional)',
      createdAtMs: now - 40 * day,
    },
    {
      id: 'cmp_sunday_tithe',
      orgId: graceId,
      slug: 'sunday-tithe-offering',
      title: 'Sunday Tithes & Thanksgiving',
      categoryLabel: 'Regular Giving',
      summary: 'Quick direct M-Pesa giving for weekly tithes, missions support, and thanksgiving offerings.',
      description:
        'Give seamlessly during service by scanning the pew QR code or tapping this link. Every receipt is recorded transparently for our church treasurer team.',
      imageUrl: '/images/hero-qr.jpg',
      pricingMode: 'flexible',
      unitAmountKes: 1000,
      suggestedAmountsKes: [200, 500, 1000, 3000, 5000],
      goalAmountKes: 450000,
      raisedAmountKes: 328000,
      contributorCount: 189,
      published: true,
      featured: false,
      unitPromptLabel: 'Envelope No. or Department (optional)',
      createdAtMs: now - 30 * day,
    },
    {
      id: 'cmp_acacia_2br',
      orgId: acaciaId,
      slug: '2-bedroom-monthly-rent',
      title: '2-Bedroom Apartment Rent',
      categoryLabel: 'Monthly Rent',
      itemType: 'unit_rent',
      summary: 'Select your apartment unit below to pay monthly rent straight to Acacia Court Paybill.',
      description:
        'Pick your exact apartment unit (A-101 to C-302) before completing the M-Pesa prompt so the caretaker reconciles your rent roll automatically.',
      imageUrl: '/images/landlord-apartments.jpg',
      pricingMode: 'fixed',
      unitAmountKes: 45000,
      suggestedAmountsKes: [45000],
      goalAmountKes: 450000,
      raisedAmountKes: 135000,
      contributorCount: 3,
      published: true,
      featured: true,
      unitPromptLabel: 'Apartment Unit / House No.',
      unitsList: ['A-101', 'A-102', 'A-103', 'A-104', 'B-201', 'B-202', 'B-203', 'B-204', 'C-301', 'C-302'],
      createdAtMs: now - 32 * day,
    },
    {
      id: 'cmp_acacia_service',
      orgId: acaciaId,
      slug: 'estate-service-charge',
      title: 'Quarterly Service & Water Charge',
      categoryLabel: 'Utilities',
      itemType: 'unit_rent',
      summary: 'Borehole water maintenance, courtyard lighting, and gatehouse security fund.',
      description:
        'Pay your quarterly estate maintenance directly into the Acacia Court Paybill and receive an instant verified WhatsApp receipt.',
      imageUrl: '/images/hero-qr.jpg',
      pricingMode: 'fixed',
      unitAmountKes: 4500,
      suggestedAmountsKes: [4500],
      goalAmountKes: 216000,
      raisedAmountKes: 148500,
      contributorCount: 33,
      published: true,
      featured: false,
      unitPromptLabel: 'Apartment Unit',
      unitsList: ['A-101', 'A-102', 'B-204', 'C-301', 'C-302'],
      createdAtMs: now - 25 * day,
    },
    {
      id: 'cmp_gala_seat',
      orgId: galaId,
      slug: 'gala-dinner-ticket',
      title: 'Charity Gala Dinner Ticket',
      categoryLabel: 'Event Ticket',
      itemType: 'ticket',
      summary: 'Single-use QR gate pass covering three-course garden dinner and keynote showcase.',
      description:
        'Join educators, founders, and community leaders under the courtyard lights at Lavington Manor. Generates a strict one-time QR ticket scanned at entry.',
      imageUrl: '/images/event-gathering.jpg',
      pricingMode: 'fixed',
      unitAmountKes: 1500,
      suggestedAmountsKes: [1500, 3000, 5000],
      goalAmountKes: 600000,
      raisedAmountKes: 415000,
      contributorCount: 83,
      published: true,
      featured: true,
      unitPromptLabel: 'Guest Name / Pass Note',
      eventDateIso: '2026-11-14T18:30',
      eventVenue: 'Lavington Manor Gardens, Nairobi',
      listedOnPublicEvents: true,
      ticketCapacity: 150,
      ticketsSold: 83,
      createdAtMs: now - 16 * day,
    },
    {
      id: 'cmp_gala_youth_summit',
      orgId: galaId,
      slug: 'youth-career-rsvp',
      title: 'Youth Tech & Mentorship Morning',
      categoryLabel: 'Community Event',
      itemType: 'ticket',
      summary: 'Reserve your scannable QR entry pass for our Saturday morning mentorship workshop.',
      description:
        'Instant single-use QR pass issued immediately after M-Pesa confirmation. Scanned strictly once at the registration desk.',
      imageUrl: '/images/hero-qr.jpg',
      pricingMode: 'fixed',
      unitAmountKes: 500,
      suggestedAmountsKes: [500],
      goalAmountKes: 100000,
      raisedAmountKes: 38500,
      contributorCount: 77,
      published: true,
      featured: false,
      unitPromptLabel: 'Track / Cohort Note',
      eventDateIso: '2026-12-05T09:00',
      eventVenue: 'KICC Tsavo Ballroom, Nairobi',
      listedOnPublicEvents: true,
      ticketCapacity: 200,
      ticketsSold: 77,
      createdAtMs: now - 12 * day,
    },
    {
      id: 'cmp_gala_bursary',
      orgId: galaId,
      slug: 'sponsor-a-student-bursary',
      title: 'Sponsor a Student Bursary',
      categoryLabel: 'Sponsorship',
      itemType: 'collection',
      summary: 'Fund one full term of tuition, textbooks, and boarding support for a scholar.',
      description:
        'Flexible or full-term pledges directly cover 2027 school fees. 100% of every shilling settles straight into the Nairobi Impact Foundation official Paybill.',
      imageUrl: '/images/church-project.jpg',
      pricingMode: 'flexible',
      unitAmountKes: 15000,
      suggestedAmountsKes: [2000, 5000, 15000, 45000],
      goalAmountKes: 1200000,
      raisedAmountKes: 735000,
      contributorCount: 49,
      published: true,
      featured: false,
      unitPromptLabel: 'Organization / Honor Note (optional)',
      createdAtMs: now - 14 * day,
    },
  ];

  const expenses: ExpenseRecord[] = [
    {
      id: 'exp_seed_1',
      orgId: graceId,
      campaignId: 'cmp_sanctuary_roof',
      campaignTitle: 'Sanctuary Roof & Timber Phase 2',
      category: 'Materials',
      title: 'Kiln-dried cypress roofing trusses (Batch 1)',
      vendorName: 'Rift Valley Timber Mills',
      receiptRef: 'INV-4402',
      amountKes: 420000,
      recordedBy: 'Faith Wanjiku',
      incurredAtMs: now - 14 * day,
      createdAtMs: now - 14 * day,
    },
    {
      id: 'exp_seed_2',
      orgId: graceId,
      campaignId: 'cmp_sanctuary_roof',
      campaignTitle: 'Sanctuary Roof & Timber Phase 2',
      category: 'Labour',
      title: 'Carpentry crew milestone payment',
      vendorName: 'Karanja Builders Co.',
      receiptRef: 'MP-UCJ91KL',
      amountKes: 185000,
      recordedBy: 'Faith Wanjiku',
      incurredAtMs: now - 6 * day,
      createdAtMs: now - 6 * day,
    },
    {
      id: 'exp_seed_3',
      orgId: acaciaId,
      campaignId: 'cmp_acacia_service',
      campaignTitle: 'Quarterly Service & Water Charge',
      category: 'Maintenance',
      title: 'Borehole pump servicing & solar inverter check',
      vendorName: 'AquaTech Nairobi',
      receiptRef: 'AQ-2091',
      amountKes: 38500,
      recordedBy: 'Grace Njeri',
      incurredAtMs: now - 5 * day,
      createdAtMs: now - 5 * day,
    },
    {
      id: 'exp_seed_4',
      orgId: galaId,
      campaignId: 'cmp_gala_seat',
      campaignTitle: 'Charity Gala Dinner Seat',
      category: 'Venue & Catering',
      title: 'Garden courtyard deposit & lighting setup',
      vendorName: 'Lavington Manor Events',
      receiptRef: 'LM-8841',
      amountKes: 120000,
      recordedBy: 'Brian Mutua',
      incurredAtMs: now - 8 * day,
      createdAtMs: now - 8 * day,
    },
  ];

  const txSeeds = [
    { orgId: graceId, campaignId: 'cmp_sanctuary_roof', campaignTitle: 'Sanctuary Roof & Timber Phase 2', payerName: 'Martha Njoroge', payerPhone: '254711220331', unitRef: 'Women Fellowship', amount: 10000, receipt: 'UCQ84KL2M1', daysAgo: 0.2 },
    { orgId: graceId, campaignId: 'cmp_sanctuary_roof', campaignTitle: 'Sanctuary Roof & Timber Phase 2', payerName: 'Peter Mwangi', payerPhone: '254722190442', unitRef: 'Men Group', amount: 5000, receipt: 'UCQ71PW8X9', daysAgo: 0.8 },
    { orgId: graceId, campaignId: 'cmp_sunday_tithe', campaignTitle: 'Sunday Tithes & Thanksgiving', payerName: 'Esther Akinyi', payerPhone: '254705981234', unitRef: 'Env #104', amount: 2500, receipt: 'UCP52RT4V7', daysAgo: 2.1 },
    { orgId: graceId, campaignId: 'cmp_sanctuary_roof', campaignTitle: 'Sanctuary Roof & Timber Phase 2', payerName: 'Daniel Kipchoge', payerPhone: '254790112233', unitRef: 'Youth Wing', amount: 1500, receipt: 'UCN39MN6K2', daysAgo: 3.4 },
    { orgId: acaciaId, campaignId: 'cmp_acacia_2br', campaignTitle: '2-Bedroom Apartment Rent', payerName: 'Kevin Otieno', payerPhone: '254720334455', unitRef: 'B-204', amount: 45000, receipt: 'UCQ88AB9C1', daysAgo: 0.5 },
    { orgId: acaciaId, campaignId: 'cmp_acacia_2br', campaignTitle: '2-Bedroom Apartment Rent', payerName: 'Wambui Maina', payerPhone: '254714667788', unitRef: 'A-102', amount: 45000, receipt: 'UCP19XY7Z3', daysAgo: 1.7 },
    { orgId: acaciaId, campaignId: 'cmp_acacia_2br', campaignTitle: '2-Bedroom Apartment Rent', payerName: 'Paul Kamau', payerPhone: '254728114400', unitRef: 'A-101', amount: 45000, receipt: 'UCO31KL9M4', daysAgo: 2.3 },
    { orgId: acaciaId, campaignId: 'cmp_acacia_service', campaignTitle: 'Quarterly Service & Water Charge', payerName: 'Hassan Mohamed', payerPhone: '254701556677', unitRef: 'C-301', amount: 4500, receipt: 'UCO94GH2J5', daysAgo: 4.0 },
    { orgId: galaId, campaignId: 'cmp_gala_seat', campaignTitle: 'Charity Gala Dinner Ticket', payerName: 'Linda Wairimu', payerPhone: '254722449900', unitRef: 'Table 4 — 2 Seats', amount: 3000, receipt: 'UCQ63DF1L8', daysAgo: 0.4, isTicket: true, qty: 2 },
    { orgId: galaId, campaignId: 'cmp_gala_bursary', campaignTitle: 'Sponsor a Student Bursary', payerName: 'Savannah Tech Ltd', payerPhone: '254733881122', unitRef: 'Corporate Bursary', amount: 45000, receipt: 'UCP45QS6E0', daysAgo: 1.2 },
  ];

  const transactions: Transaction[] = [];
  const tickets: EventTicket[] = [
    {
      id: 'tkt_seed_1',
      code: 'FTK-G84K12-9C4D2B10E7',
      shortCode: 'TKT-G84K12',
      orgId: galaId,
      orgName: 'Nairobi Impact Gala 2026',
      campaignId: 'cmp_gala_seat',
      campaignTitle: 'Charity Gala Dinner Ticket',
      transactionId: 'tx_seed_8',
      holderName: 'Linda Wairimu',
      holderPhone: '254722449900',
      tierLabel: 'Table 4 — Pass 1 of 2',
      amountPaidKes: 1500,
      eventDateIso: '2026-11-14T18:30',
      eventVenue: 'Lavington Manor Gardens, Nairobi',
      status: 'valid',
      issuedAtMs: Math.round(now - 0.4 * day),
    },
    {
      id: 'tkt_seed_2',
      code: 'FTK-G84K13-3A19F08C4B',
      shortCode: 'TKT-G84K13',
      orgId: galaId,
      orgName: 'Nairobi Impact Gala 2026',
      campaignId: 'cmp_gala_seat',
      campaignTitle: 'Charity Gala Dinner Ticket',
      transactionId: 'tx_seed_8',
      holderName: 'Linda Wairimu',
      holderPhone: '254722449900',
      tierLabel: 'Table 4 — Pass 2 of 2',
      amountPaidKes: 1500,
      eventDateIso: '2026-11-14T18:30',
      eventVenue: 'Lavington Manor Gardens, Nairobi',
      status: 'used',
      issuedAtMs: Math.round(now - 0.4 * day),
      scannedAtMs: Math.round(now - 0.1 * day),
      scannedByUserId: 'usr_gala_owner',
      scannedByName: 'Brian Mutua',
    },
  ];
  const whatsappLogs: WhatsAppLogEntry[] = [];
  const walletLedger: WalletLedgerEntry[] = [
    { id: 'wld_grace_topup', orgId: graceId, type: 'topup', amountKes: 5500, balanceAfterKes: 5500, reference: 'TOP-GRC-001', note: 'M-Pesa service wallet float top-up', createdAtMs: now - 15 * day },
    { id: 'wld_acacia_topup', orgId: acaciaId, type: 'topup', amountKes: 8500, balanceAfterKes: 8500, reference: 'TOP-ACA-001', note: 'M-Pesa service wallet float top-up', createdAtMs: now - 12 * day },
    { id: 'wld_gala_topup', orgId: galaId, type: 'topup', amountKes: 3600, balanceAfterKes: 3600, reference: 'TOP-GAL-001', note: 'Event pass service float top-up', createdAtMs: now - 10 * day },
  ];

  txSeeds.forEach((seed, idx) => {
    const fee = calculateStkFeeBreakdown(seed.amount, DEFAULT_MARKUP_TIERS);
    const ts = Math.round(now - seed.daysAgo * day);
    const id = `tx_seed_${idx + 1}`;
    const org = organizations.find((o) => o.id === seed.orgId)!;
    transactions.push({
      id,
      orgId: seed.orgId,
      campaignId: seed.campaignId,
      campaignTitle: seed.campaignTitle,
      reference: `FT-${seed.receipt}`,
      mpesaReceipt: seed.receipt,
      payerName: seed.payerName,
      payerPhone: seed.payerPhone,
      unitRef: seed.unitRef,
      quantity: seed.qty || 1,
      isTicketPurchase: Boolean(seed.isTicket),
      ticketIds: seed.isTicket ? ['tkt_seed_1', 'tkt_seed_2'] : undefined,
      grossAmountKes: seed.amount,
      payheroBaseFeeKes: fee.payheroBaseFeeKes,
      markupPercent: fee.markupPercent,
      markupFeeKes: fee.markupFeeKes,
      totalWalletFeeKes: fee.totalWalletFeeKes,
      whatsappSent: true,
      whatsappStatus: 'sent',
      whatsappFeeKes: 1.5,
      status: 'paid',
      mode: 'sandbox',
      createdAtMs: ts,
      verifiedAtMs: ts + 9000,
    });
    whatsappLogs.push({
      id: `wa_seed_${idx + 1}`,
      orgId: seed.orgId,
      orgName: org.name,
      transactionId: id,
      recipientPhone: seed.payerPhone,
      messagePreview: `${org.name}: Confirmed KES ${seed.amount.toLocaleString('en-KE')} for ${seed.campaignTitle}. Ref: ${seed.receipt}.`,
      feeKes: 1.5,
      status: 'sent',
      createdAtMs: ts + 11000,
    });
  });

  transactions.sort((a, b) => b.createdAtMs - a.createdAtMs);
  whatsappLogs.sort((a, b) => b.createdAtMs - a.createdAtMs);

  return {
    settings: {
      ...defaultPlatformSettings(),
      updatedAtMs: now,
    },
    organizations,
    users,
    campaigns,
    tickets,
    expenses,
    transactions,
    walletLedger,
    whatsappLogs,
    crmApiKeys: [],
    coupons: [
      {
        id: 'cpn_launch7',
        code: 'LAUNCH20',
        description: '20% off your first plan payment',
        discountType: 'percent',
        value: 20,
        appliesTo: 'all',
        maxRedemptions: 200,
        redemptionCount: 0,
        active: true,
        showOnSite: true,
        createdAtMs: now,
      },
      {
        id: 'cpn_trial7',
        code: 'PLUS7',
        description: 'Add 7 extra free trial days',
        discountType: 'trial_days',
        value: 7,
        appliesTo: 'all',
        maxRedemptions: 100,
        redemptionCount: 0,
        active: true,
        showOnSite: true,
        createdAtMs: now,
      },
    ],
  };
}

let cachedState: DatabaseState | null = null;
let activeDbMode: 'postgresql' | 'json' = 'json';

function defaultPlatformSettings(): PlatformSettings {
  return {
    monthlyPlanKes: 1200,
    eventPlanKes: 800,
    businessPlanKes: 2900,
    whatsappUnitFeeKes: 1.5,
    payheroWhatsappWholesaleKes: 0.6,
    trialEnabled: true,
    trialDays: 7,
    promoBannerEnabled: true,
    promoBannerText:
      'Launch Offer: Get a 7-day free trial once your Till or Paybill is linked — plus 20% off your first plan.',
    promoBannerCouponCode: 'LAUNCH20',
    promoBannerCta: 'Start Free Trial',
    lifecycleWhatsappEnabled: true,
    welcomeWhatsappTemplate:
      'Welcome to FundTracka, {name}! Your workspace "{org}" ({link}) is ready. Next step: connect your M-Pesa Till or Paybill inside Setup to unlock your {trialDays}-day free trial.',
    trialLiveWhatsappTemplate:
      'Your FundTracka page "{org}" is now live! Share {link} so customers can click and pay via M-Pesa. Your {trialDays}-day free trial runs until {trialEnd}.',
    trialReminderWhatsappTemplate:
      'Heads up {name}: your FundTracka free trial for "{org}" ends on {trialEnd}. Pick a plan inside your dashboard so your payment link {link} stays live without interruption.',
    trialExpiredWhatsappTemplate:
      'Your FundTracka free trial for "{org}" has ended and {link} is temporarily paused. Sign in to choose a plan (or apply a coupon) to resume payments right away.',
    planActivatedWhatsappTemplate:
      'Thank you {name}! Your {plan} for "{org}" is active. Your payment link {link} is live and ready for M-Pesa payments.',
    markupTiers: DEFAULT_MARKUP_TIERS.map((t) => ({ ...t })),
    updatedAtMs: Date.now(),
  };
}

function createEmptyCleanState(preserve?: {
  operatorPasswordHash?: string;
  settings?: PlatformSettings;
  crmApiKeys?: StoredCrmKey[];
}): DatabaseState {
  return {
    operatorPasswordHash: preserve?.operatorPasswordHash,
    settings: preserve?.settings
      ? {
          ...defaultPlatformSettings(),
          ...preserve.settings,
          updatedAtMs: Date.now(),
        }
      : defaultPlatformSettings(),
    organizations: [],
    users: [],
    campaigns: [],
    tickets: [],
    expenses: [],
    transactions: [],
    walletLedger: [],
    whatsappLogs: [],
    crmApiKeys: preserve?.crmApiKeys || [],
    coupons: [],
  };
}

function shouldSeedDemoData(): boolean {
  return String(process.env.SEED_DEMO_DATA || 'true').trim().toLowerCase() !== 'false';
}

function createInitialState(): DatabaseState {
  return shouldSeedDemoData() ? buildSeedState() : createEmptyCleanState();
}

function normalizeStateShape(parsed: Partial<DatabaseState>): DatabaseState {
  const defaultSettings = defaultPlatformSettings();
  const orgs = (Array.isArray(parsed.organizations) ? parsed.organizations : []).map((o) => ({
    ...o,
    linkStyle: (o.linkStyle === 'minimal' || o.linkStyle === 'spotlight' ? o.linkStyle : 'classic') as PublicLinkStyle,
    showPublicExpenses: Boolean(o.showPublicExpenses),
    showPublicTotals: Boolean(o.showPublicTotals),
  }));
  const users = (Array.isArray(parsed.users) ? parsed.users : []).map((u) => ({
    ...u,
    permissions: {
      ...defaultPermissionsForRole(u.role),
      ...(u.permissions || {}),
    },
  }));
  const campaigns = Array.isArray(parsed.campaigns) ? parsed.campaigns : [];
  const coupons = (Array.isArray(parsed.coupons) ? parsed.coupons : []).map((c) => ({
    ...c,
    showOnSite: c.showOnSite ?? false,
  }));
  return {
    operatorPasswordHash: parsed.operatorPasswordHash,
    settings: {
      ...defaultSettings,
      ...(parsed.settings || {}),
      businessPlanKes: parsed.settings?.businessPlanKes ?? 2900,
      trialEnabled: parsed.settings?.trialEnabled ?? true,
      trialDays: parsed.settings?.trialDays ?? 7,
      promoBannerEnabled: parsed.settings?.promoBannerEnabled ?? defaultSettings.promoBannerEnabled,
      promoBannerText: parsed.settings?.promoBannerText ?? defaultSettings.promoBannerText,
      promoBannerCouponCode: parsed.settings?.promoBannerCouponCode ?? defaultSettings.promoBannerCouponCode,
      promoBannerCta: parsed.settings?.promoBannerCta ?? defaultSettings.promoBannerCta,
      lifecycleWhatsappEnabled: parsed.settings?.lifecycleWhatsappEnabled ?? true,
    },
    organizations: orgs,
    users,
    campaigns,
    tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    walletLedger: Array.isArray(parsed.walletLedger) ? parsed.walletLedger : [],
    whatsappLogs: Array.isArray(parsed.whatsappLogs) ? parsed.whatsappLogs : [],
    crmApiKeys: Array.isArray(parsed.crmApiKeys) ? parsed.crmApiKeys : [],
    coupons,
  };
}

function readJsonFileSnapshot(): DatabaseState | null {
  if (!fs.existsSync(DB_FILE)) return null;
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    return normalizeStateShape(JSON.parse(raw) as Partial<DatabaseState>);
  } catch {
    return null;
  }
}

export const STARTER_WALLET_CREDIT_KES = 150;
const STARTER_WALLET_CREDIT_REF = 'STARTER-150';
const STARTER_WALLET_CREDIT_NOTE = 'Free KES 150 starter Service Wallet credit for your 7-day trial';

function applyStarterWalletCreditToExistingOrgs(state: DatabaseState): boolean {
  const now = Date.now();
  let changed = false;
  for (const org of state.organizations) {
    if (org.starterCreditGrantedAtMs) continue;
    const alreadyCredited = state.walletLedger.some(
      (entry) => entry.orgId === org.id && entry.reference === STARTER_WALLET_CREDIT_REF
    );
    if (alreadyCredited) {
      org.starterCreditGrantedAtMs = now;
      changed = true;
      continue;
    }
    org.walletBalanceKes = roundMoney((org.walletBalanceKes || 0) + STARTER_WALLET_CREDIT_KES);
    org.starterCreditGrantedAtMs = now;
    state.walletLedger.unshift({
      id: makeId('wld'),
      orgId: org.id,
      type: 'topup',
      amountKes: STARTER_WALLET_CREDIT_KES,
      balanceAfterKes: org.walletBalanceKes,
      reference: STARTER_WALLET_CREDIT_REF,
      note: STARTER_WALLET_CREDIT_NOTE,
      createdAtMs: now,
    });
    changed = true;
  }
  return changed;
}

export async function initStore(): Promise<'postgresql' | 'json'> {
  if (cachedState) return activeDbMode;
  const loaded = await initPostgresSchemaAndLoad<DatabaseState>(
    createInitialState,
    readJsonFileSnapshot
  );
  activeDbMode = loaded.mode;
  cachedState = normalizeStateShape(loaded.state);
  const creditedExisting = applyStarterWalletCreditToExistingOrgs(cachedState);
  if (activeDbMode === 'postgresql') {
    const persisted = await loadPersistedSessionsFromPostgres();
    for (const s of persisted) {
      sessions.set(s.tokenHash, s);
    }
    if (creditedExisting) {
      await persistStateStrict();
    }
  } else {
    persistState();
  }
  return activeDbMode;
}

export function getDatabaseMode(): 'postgresql' | 'json' {
  return activeDbMode;
}

export async function getDatabaseHealth(): Promise<{ mode: 'postgresql' | 'json'; healthy: boolean }> {
  if (activeDbMode === 'postgresql' || isPostgresConfigured()) {
    return { mode: 'postgresql', healthy: await checkPostgresHealth() };
  }
  return { mode: 'json', healthy: true };
}

export async function shutdownStore(): Promise<void> {
  await awaitPendingPostgresWrites().catch(() => undefined);
  await closePostgresPool();
}

export async function flushStorePersistence(): Promise<void> {
  await persistStateStrict();
}

function ensureLoaded(): DatabaseState {
  if (cachedState) return cachedState;
  const snapshot = readJsonFileSnapshot();
  if (snapshot) {
    cachedState = snapshot;
    if (applyStarterWalletCreditToExistingOrgs(cachedState)) {
      persistState();
    }
    return cachedState;
  }
  cachedState = createInitialState();
  applyStarterWalletCreditToExistingOrgs(cachedState);
  persistState();
  return cachedState;
}

function persistJsonSnapshotSync(serialized: string): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, serialized, 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

function persistState(): void {
  if (!cachedState) return;
  const serialized = JSON.stringify(cachedState, null, 2);
  if (activeDbMode === 'postgresql') {
    void queuePostgresStatePersist(serialized);
    return;
  }
  persistJsonSnapshotSync(serialized);
}

async function persistStateStrict(): Promise<void> {
  if (!cachedState) return;
  const serialized = JSON.stringify(cachedState, null, 2);
  if (activeDbMode === 'postgresql') {
    await flushPostgresStatePersist(serialized);
    return;
  }
  persistJsonSnapshotSync(serialized);
}

export function getOrgLiveState(
  org: Organization,
  nowMs = Date.now()
): {
  isLive: boolean;
  trialActive: boolean;
  trialExpired: boolean;
  pausedReason?: 'setup' | 'trial_expired' | 'past_due';
} {
  const hasDestination = Boolean(org.destination?.shortCode?.trim());
  if (org.planStatus === 'active') {
    return {
      isLive: hasDestination,
      trialActive: false,
      trialExpired: false,
      ...(hasDestination ? {} : { pausedReason: 'setup' as const }),
    };
  }
  if (org.planStatus === 'past_due') {
    return {
      isLive: false,
      trialActive: false,
      trialExpired: false,
      pausedReason: 'past_due',
    };
  }
  // Trial plan
  if (!hasDestination) {
    return {
      isLive: false,
      trialActive: false,
      trialExpired: Boolean(org.trialEndsAtMs && nowMs > org.trialEndsAtMs),
      pausedReason: 'setup',
    };
  }
  if (org.trialEndsAtMs && nowMs <= org.trialEndsAtMs) {
    return {
      isLive: true,
      trialActive: true,
      trialExpired: false,
    };
  }
  return {
    isLive: false,
    trialActive: false,
    trialExpired: Boolean(org.trialEndsAtMs),
    pausedReason: org.trialEndsAtMs ? 'trial_expired' : 'setup',
  };
}

export function isOrgLive(org: Organization, nowMs = Date.now()): boolean {
  return getOrgLiveState(org, nowMs).isLive;
}

export function serializePublicOrganization(org: Organization): PublicOrganization {
  const live = getOrgLiveState(org);
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    category: org.category,
    tagline: org.tagline,
    description: org.description,
    location: org.location,
    brandColor: org.brandColor,
    ...(org.logoUrl ? { logoUrl: org.logoUrl } : {}),
    ...(org.heroImageUrl ? { heroImageUrl: org.heroImageUrl } : {}),
    linkStyle: org.linkStyle || 'classic',
    showPublicExpenses: org.showPublicExpenses,
    showPublicTotals: Boolean(org.showPublicTotals),
    isLive: live.isLive,
    ...(live.pausedReason ? { pausedReason: live.pausedReason } : {}),
    trialActive: live.trialActive,
    ...(org.trialEndsAtMs ? { trialEndsAtMs: org.trialEndsAtMs } : {}),
    storePickupEnabled: org.storePickupEnabled ?? true,
    ...(org.storePickupAddress ? { storePickupAddress: org.storePickupAddress } : {}),
    ...(org.storePickupHours ? { storePickupHours: org.storePickupHours } : {}),
    storeDeliveryEnabled: org.storeDeliveryEnabled ?? true,
    storeDeliveryFeeKes: Math.max(0, Math.round(org.storeDeliveryFeeKes ?? 0)),
    ...(org.storeDeliveryArea ? { storeDeliveryArea: org.storeDeliveryArea } : {}),
    destination: {
      type: org.destination?.type || 'till',
      providerName: org.destination?.providerName || 'Safaricom M-Pesa',
      shortCode: org.destination?.shortCode || '',
      accountNumber: org.destination?.accountNumber,
      accountName: org.destination?.accountName || org.name,
      channelStatus: org.destination?.channelStatus || 'pending',
    },
    createdAtMs: org.createdAtMs,
  };
}

export function sanitizeUser(user: StoredUser): OrgUser {
  const { passwordHash: _, ...rest } = user;
  return { ...rest, permissions: user.permissions || defaultPermissionsForRole(user.role) };
}

export function sanitizeCrmKey(key: StoredCrmKey): CrmApiKeySummary {
  const { keyHash: _, ...rest } = key;
  return rest;
}

/* ---------- Settings ---------- */
export function getPlatformSettings(): PlatformSettings {
  return ensureLoaded().settings;
}

/**
 * Strips internal wholesale margins before returning pricing config to public callers.
 */
export function getPublicPlatformSettings(): Omit<PlatformSettings, 'payheroWhatsappWholesaleKes'> {
  const { payheroWhatsappWholesaleKes: _, ...pub } = ensureLoaded().settings;
  return pub;
}

export function updatePlatformSettings(patch: Partial<PlatformSettings>): PlatformSettings {
  const db = ensureLoaded();
  if (typeof patch.monthlyPlanKes === 'number' && patch.monthlyPlanKes >= 0) {
    db.settings.monthlyPlanKes = Math.round(patch.monthlyPlanKes);
  }
  if (typeof patch.eventPlanKes === 'number' && patch.eventPlanKes >= 0) {
    db.settings.eventPlanKes = Math.round(patch.eventPlanKes);
  }
  if (typeof patch.businessPlanKes === 'number' && patch.businessPlanKes >= 0) {
    db.settings.businessPlanKes = Math.round(patch.businessPlanKes);
  }
  if (typeof patch.whatsappUnitFeeKes === 'number' && patch.whatsappUnitFeeKes >= 0) {
    db.settings.whatsappUnitFeeKes = roundMoney(patch.whatsappUnitFeeKes);
  }
  if (Array.isArray(patch.markupTiers) && patch.markupTiers.length > 0) {
    db.settings.markupTiers = patch.markupTiers.map((t, idx) => ({
      id: t.id || `tier_${idx}`,
      label: String(t.label || `Tier ${idx + 1}`).slice(0, 60),
      minAmountKes: Math.max(0, Math.round(Number(t.minAmountKes) || 0)),
      maxAmountKes:
        t.maxAmountKes === null || t.maxAmountKes === undefined
          ? null
          : Math.max(1, Math.round(Number(t.maxAmountKes))),
      markupPercent: Math.max(0, Math.min(20, roundMoney(Number(t.markupPercent) || 0))),
    }));
  }
  if (typeof patch.nagatoWebhookUrl === 'string') {
    db.settings.nagatoWebhookUrl = patch.nagatoWebhookUrl.trim().slice(0, 300);
  }
  if (typeof patch.trialEnabled === 'boolean') {
    db.settings.trialEnabled = patch.trialEnabled;
  }
  if (typeof patch.trialDays === 'number' && Number.isFinite(patch.trialDays)) {
    db.settings.trialDays = Math.max(0, Math.min(90, Math.round(patch.trialDays)));
  }
  if (typeof patch.promoBannerEnabled === 'boolean') {
    db.settings.promoBannerEnabled = patch.promoBannerEnabled;
  }
  if (typeof patch.promoBannerText === 'string') {
    db.settings.promoBannerText = patch.promoBannerText.trim().slice(0, 220);
  }
  if (typeof patch.promoBannerCouponCode === 'string') {
    db.settings.promoBannerCouponCode = patch.promoBannerCouponCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 24);
  }
  if (typeof patch.promoBannerCta === 'string') {
    db.settings.promoBannerCta = patch.promoBannerCta.trim().slice(0, 50);
  }
  if (typeof patch.lifecycleWhatsappEnabled === 'boolean') {
    db.settings.lifecycleWhatsappEnabled = patch.lifecycleWhatsappEnabled;
  }
  for (const key of [
    'welcomeWhatsappTemplate',
    'trialLiveWhatsappTemplate',
    'trialReminderWhatsappTemplate',
    'trialExpiredWhatsappTemplate',
    'planActivatedWhatsappTemplate',
  ] as const) {
    if (typeof patch[key] === 'string') {
      db.settings[key] = patch[key].trim().slice(0, 800);
    }
  }
  if (patch.siteContent && typeof patch.siteContent === 'object') {
    db.settings.siteContent = sanitizeSiteContentPatch(
      db.settings.siteContent,
      patch.siteContent
    );
  }
  db.settings.updatedAtMs = Date.now();
  persistState();
  return db.settings;
}

const SITE_IMAGE_KEYS: ReadonlySet<keyof SiteContent> = new Set([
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
]);

function isSafeSiteImageUrl(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  if (s.startsWith('/images/') || s.startsWith('/uploads/')) return true;
  try {
    return new URL(s).protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeSiteContentPatch(
  existing: Partial<SiteContent> | undefined,
  patch: Partial<SiteContent>
): Partial<SiteContent> {
  const next: Partial<SiteContent> = { ...(existing || {}) };
  (Object.keys(DEFAULT_SITE_CONTENT) as Array<keyof SiteContent>).forEach((key) => {
    if (!(key in patch)) return;
    const raw = patch[key];
    if (typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed) {
      delete next[key];
      return;
    }
    if (SITE_IMAGE_KEYS.has(key)) {
      if (isSafeSiteImageUrl(trimmed)) {
        next[key] = trimmed.slice(0, 500);
      }
      return;
    }
    const maxLen =
      key === 'heroSubtitle' || key === 'ctaSubtitle' || key === 'footerDescription'
        ? 360
        : 140;
    next[key] = trimmed.slice(0, maxLen);
  });
  return next;
}

export function updatePlatformBillingChannel(channel: PlatformBillingChannel): PlatformSettings {
  const db = ensureLoaded();
  db.settings.platformBillingChannel = {
    channelType: channel.channelType,
    shortCode: channel.shortCode.trim(),
    accountNumber: channel.accountNumber?.trim() || undefined,
    accountName: channel.accountName.trim() || 'FundTracka Platform',
    payheroChannelId: channel.payheroChannelId || undefined,
    channelStatus: channel.channelStatus,
    updatedAtMs: Date.now(),
  };
  db.settings.updatedAtMs = Date.now();
  persistState();
  logPostgresAuditEvent(
    'platform_channel_updated',
    'fundtracka-platform',
    channel.payheroChannelId,
    channel.shortCode
  );
  return db.settings;
}

/* ---------- Sessions & Auth ---------- */
const SESSION_TTL_MS = 7 * 86_400_000;

export function createSession(record: Omit<SessionRecord, 'tokenHash' | 'createdAtMs'>): string {
  const rawToken = `fts_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = hashSecretToken(rawToken);
  const createdAtMs = Date.now();
  const entry: SessionRecord = {
    ...record,
    tokenHash,
    createdAtMs,
  };
  sessions.set(tokenHash, entry);
  persistSessionToPostgres({
    ...entry,
    expiresAtMs: createdAtMs + SESSION_TTL_MS,
  });
  return rawToken;
}

export function resolveSession(rawToken: string | undefined): SessionRecord | null {
  if (!rawToken) return null;
  const entry = sessions.get(hashSecretToken(rawToken));
  if (!entry) return null;
  if (Date.now() - entry.createdAtMs > SESSION_TTL_MS) {
    sessions.delete(entry.tokenHash);
    deleteSessionFromPostgres(entry.tokenHash);
    return null;
  }
  return entry;
}

export function revokeSession(rawToken: string | undefined): void {
  if (!rawToken) return;
  const tokenHash = hashSecretToken(rawToken);
  sessions.delete(tokenHash);
  deleteSessionFromPostgres(tokenHash);
}

export function getOperatorAuthStatus(): { configured: boolean; envOverride: boolean } {
  const db = ensureLoaded();
  const envPass = (process.env.OPERATOR_PASSCODE || '').trim();
  return {
    configured: Boolean(envPass || db.operatorPasswordHash),
    envOverride: Boolean(envPass),
  };
}

export function claimOperatorPassword(password: string): string {
  const db = ensureLoaded();
  const envPass = (process.env.OPERATOR_PASSCODE || '').trim();
  if (envPass) throw new Error('OPERATOR_PASSCODE is already set in the server environment.');
  if (db.operatorPasswordHash) throw new Error('Operator password has already been claimed. Please sign in.');
  if (password.length < 8) throw new Error('Operator password must be at least 8 characters.');
  db.operatorPasswordHash = hashPassword(password);
  persistState();
  return createSession({ kind: 'operator' });
}

export function loginOperator(password: string): string | null {
  const db = ensureLoaded();
  const envPass = (process.env.OPERATOR_PASSCODE || '').trim();
  if (envPass) {
    const a = Buffer.from(password);
    const b = Buffer.from(envPass);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return createSession({ kind: 'operator' });
  }
  if (!db.operatorPasswordHash) return null;
  if (!verifyPassword(password, db.operatorPasswordHash)) return null;
  return createSession({ kind: 'operator' });
}

/* ---------- Organizations & Onboarding ---------- */
export function listOrganizations(): Organization[] {
  return [...ensureLoaded().organizations].sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function getOrganizationBySlug(slug: string): Organization | undefined {
  return ensureLoaded().organizations.find((o) => o.slug === slug);
}

export function getOrganizationById(id: string): Organization | undefined {
  return ensureLoaded().organizations.find((o) => o.id === id);
}

export function isSlugAvailable(rawSlug: string): boolean {
  const normalized = slugify(rawSlug);
  if (!normalized || normalized.length < 3) return false;
  return !ensureLoaded().organizations.some((o) => o.slug === normalized);
}

export function registerOrganizationAndOwner(input: {
  orgName: string;
  slug: string;
  category?: Organization['category'];
  planType?: Organization['planType'];
  location?: string;
  tagline?: string;
  ownerName: string;
  email: string;
  phone: string;
  password: string;
  destination?: PaymentDestination;
}): { org: Organization; user: OrgUser; token: string } {
  const db = ensureLoaded();
  const cleanEmail = input.email.trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('An account with that email already exists. Please sign in.');
  }
  const cleanSlug = slugify(input.slug || input.orgName);
  if (cleanSlug.length < 3) {
    throw new Error('Organization link name must be at least 3 characters.');
  }
  if (db.organizations.some((o) => o.slug === cleanSlug)) {
    throw new Error('That FundTracka link is already taken. Try another short name.');
  }

  const orgId = makeId('org');
  const now = Date.now();
  const trimmedName = input.orgName.trim();
  const dest: PaymentDestination = input.destination
    ? {
        ...input.destination,
        shortCode: String(input.destination.shortCode || '').trim(),
        registeredAtMs: input.destination.shortCode?.trim() ? now : undefined,
      }
    : {
        type: 'till',
        providerName: 'Safaricom M-Pesa Buy Goods',
        shortCode: '',
        accountName: trimmedName,
        channelStatus: 'pending',
      };
  const description = dest.shortCode
    ? `All payments made on this page settle directly into ${trimmedName}'s ${dest.type.toUpperCase()} (${dest.shortCode}).`
    : `Direct M-Pesa collection page for ${trimmedName}.`;

  const trialEnabled = db.settings.trialEnabled ?? true;
  const trialDays = Math.max(0, db.settings.trialDays ?? 7);
  const startTrialNow = Boolean(dest.shortCode) && trialEnabled && trialDays > 0;

  const org: Organization = {
    id: orgId,
    name: trimmedName,
    slug: cleanSlug,
    category: input.category || 'business',
    tagline: (input.tagline || '').trim() || `Direct M-Pesa collections for ${trimmedName}`,
    description,
    location: (input.location || '').trim() || 'Kenya',
    planType: input.planType || 'monthly_1200',
    planStatus: 'trial',
    ...(startTrialNow
      ? {
          trialStartedAtMs: now,
          trialEndsAtMs: now + trialDays * 24 * 60 * 60 * 1000,
        }
      : {}),
    brandColor: '#2563EB',
    linkStyle: 'classic',
    contactPhone: input.phone.trim(),
    contactEmail: cleanEmail,
    whatsappEnabled: true,
    whatsappTemplate:
      '{org}: Thank you {name} for your verified KES {amount} payment for {campaign}. M-Pesa Ref: {receipt}. Funds settled directly to {destination}.',
    showPublicExpenses: false,
    showPublicTotals: false,
    walletBalanceKes: STARTER_WALLET_CREDIT_KES,
    lowBalanceThresholdKes: 200,
    starterCreditGrantedAtMs: now,
    storePickupEnabled: true,
    storeDeliveryEnabled: true,
    storeDeliveryFeeKes: 0,
    destination: dest,
    createdAtMs: now,
  };

  const user: StoredUser = {
    id: makeId('usr'),
    orgId,
    name: input.ownerName.trim(),
    email: cleanEmail,
    phone: input.phone.trim(),
    role: 'owner',
    permissions: defaultPermissionsForRole('owner'),
    status: 'active',
    passwordHash: hashPassword(input.password),
    createdAtMs: now,
  };

  db.organizations.unshift(org);
  db.users.push(user);
  db.walletLedger.unshift({
    id: makeId('wld'),
    orgId,
    type: 'topup',
    amountKes: STARTER_WALLET_CREDIT_KES,
    balanceAfterKes: STARTER_WALLET_CREDIT_KES,
    reference: STARTER_WALLET_CREDIT_REF,
    note: STARTER_WALLET_CREDIT_NOTE,
    createdAtMs: now,
  });
  persistState();

  const token = createSession({ kind: 'org', userId: user.id, orgId });
  return { org, user: sanitizeUser(user), token };
}

export function loginOrgUser(email: string, password: string): { org: Organization; user: OrgUser; token: string } | null {
  const db = ensureLoaded();
  const cleanEmail = email.trim().toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!user || !verifyPassword(password, user.passwordHash)) return null;
  const org = db.organizations.find((o) => o.id === user.orgId);
  if (!org) return null;
  const token = createSession({ kind: 'org', userId: user.id, orgId: org.id });
  return { org, user: sanitizeUser(user), token };
}

export function getOrgUserById(userId: string): OrgUser | null {
  const user = ensureLoaded().users.find((u) => u.id === userId);
  return user ? sanitizeUser(user) : null;
}

export function updateOrganization(
  orgId: string,
  patch: Partial<
    Pick<
      Organization,
      | 'name'
      | 'category'
      | 'tagline'
      | 'description'
      | 'location'
      | 'brandColor'
      | 'logoUrl'
      | 'heroImageUrl'
      | 'linkStyle'
      | 'whatsappEnabled'
      | 'whatsappTemplate'
      | 'showPublicExpenses'
      | 'showPublicTotals'
      | 'contactPhone'
      | 'contactEmail'
      | 'lowBalanceThresholdKes'
      | 'storePickupEnabled'
      | 'storePickupAddress'
      | 'storePickupHours'
      | 'storeDeliveryEnabled'
      | 'storeDeliveryFeeKes'
      | 'storeDeliveryArea'
    >
  >
): Organization | null {
  const db = ensureLoaded();
  const org = db.organizations.find((o) => o.id === orgId);
  if (!org) return null;
  if (patch.name !== undefined) {
    const clean = String(patch.name).trim().slice(0, 120);
    if (clean) org.name = clean;
  }
  if (
    patch.category === 'church' ||
    patch.category === 'landlord' ||
    patch.category === 'event' ||
    patch.category === 'business'
  ) {
    org.category = patch.category;
  }
  if (patch.tagline !== undefined) org.tagline = String(patch.tagline).trim().slice(0, 200);
  if (patch.description !== undefined) org.description = String(patch.description).trim().slice(0, 2000);
  if (patch.location !== undefined) org.location = String(patch.location).trim().slice(0, 120);
  if (patch.brandColor !== undefined) {
    const color = String(patch.brandColor).trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(color)) org.brandColor = color;
  }
  if (patch.logoUrl !== undefined) {
    const cleanLogo = String(patch.logoUrl).trim();
    if (cleanLogo === '') {
      org.logoUrl = undefined;
    } else if (isSafeSiteImageUrl(cleanLogo)) {
      org.logoUrl = cleanLogo.slice(0, 500);
    }
  }
  if (patch.heroImageUrl !== undefined) {
    const cleanHero = String(patch.heroImageUrl).trim();
    if (cleanHero === '') {
      org.heroImageUrl = undefined;
    } else if (isSafeSiteImageUrl(cleanHero)) {
      org.heroImageUrl = cleanHero.slice(0, 500);
    }
  }
  if (patch.linkStyle === 'classic' || patch.linkStyle === 'minimal' || patch.linkStyle === 'spotlight') {
    org.linkStyle = patch.linkStyle;
  }
  if (patch.whatsappEnabled !== undefined) org.whatsappEnabled = Boolean(patch.whatsappEnabled);
  if (patch.whatsappTemplate !== undefined) {
    org.whatsappTemplate = String(patch.whatsappTemplate).trim().slice(0, 600);
  }
  if (patch.showPublicExpenses !== undefined) {
    org.showPublicExpenses = Boolean(patch.showPublicExpenses);
  }
  if (patch.showPublicTotals !== undefined) {
    org.showPublicTotals = Boolean(patch.showPublicTotals);
  }
  if (patch.contactPhone !== undefined) org.contactPhone = String(patch.contactPhone).trim().slice(0, 40);
  if (patch.contactEmail !== undefined) org.contactEmail = String(patch.contactEmail).trim().slice(0, 160);
  if (patch.lowBalanceThresholdKes !== undefined) {
    const threshold = Math.round(Number(patch.lowBalanceThresholdKes));
    if (Number.isFinite(threshold) && threshold >= 0 && threshold <= 100000) {
      org.lowBalanceThresholdKes = threshold;
    }
  }
  if (patch.storePickupEnabled !== undefined) {
    org.storePickupEnabled = Boolean(patch.storePickupEnabled);
  }
  if (patch.storePickupAddress !== undefined) {
    org.storePickupAddress = String(patch.storePickupAddress).trim().slice(0, 240) || undefined;
  }
  if (patch.storePickupHours !== undefined) {
    org.storePickupHours = String(patch.storePickupHours).trim().slice(0, 120) || undefined;
  }
  if (patch.storeDeliveryEnabled !== undefined) {
    org.storeDeliveryEnabled = Boolean(patch.storeDeliveryEnabled);
  }
  if (patch.storeDeliveryFeeKes !== undefined) {
    const fee = Math.round(Number(patch.storeDeliveryFeeKes));
    if (Number.isFinite(fee) && fee >= 0 && fee <= 50000) {
      org.storeDeliveryFeeKes = fee;
    }
  }
  if (patch.storeDeliveryArea !== undefined) {
    org.storeDeliveryArea = String(patch.storeDeliveryArea).trim().slice(0, 160) || undefined;
  }
  persistState();
  return org;
}

export function updateOrgDestination(
  orgId: string,
  dest: PaymentDestination
): { org: Organization; trialJustStarted: boolean } | null {
  const db = ensureLoaded();
  const org = db.organizations.find((o) => o.id === orgId);
  if (!org) return null;
  org.destination = dest;
  let trialJustStarted = false;
  const hasNow = Boolean(dest.shortCode?.trim());
  const trialEnabled = db.settings.trialEnabled ?? true;
  const trialDays = Math.max(0, db.settings.trialDays ?? 7);
  if (
    hasNow &&
    org.planStatus === 'trial' &&
    !org.trialStartedAtMs &&
    trialEnabled &&
    trialDays > 0
  ) {
    const now = Date.now();
    org.trialStartedAtMs = now;
    org.trialEndsAtMs = now + trialDays * 24 * 60 * 60 * 1000;
    trialJustStarted = true;
  }
  persistState();
  return { org, trialJustStarted };
}

/* ---------- Team Accounts & Granular Permissions ---------- */
export function listOrgTeam(orgId: string): OrgUser[] {
  return ensureLoaded()
    .users.filter((u) => u.orgId === orgId)
    .map(sanitizeUser);
}

export function addOrgMember(
  orgId: string,
  input: {
    name: string;
    email: string;
    phone: string;
    role: MemberRole;
    password: string;
    permissions?: Partial<MemberPermissions>;
  }
): OrgUser {
  const db = ensureLoaded();
  const cleanEmail = input.email.trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('That email address is already registered.');
  }
  const user: StoredUser = {
    id: makeId('usr'),
    orgId,
    name: input.name.trim(),
    email: cleanEmail,
    phone: input.phone.trim(),
    role: input.role,
    permissions: normalizePermissions(input.role, input.permissions),
    status: 'active',
    passwordHash: hashPassword(input.password),
    createdAtMs: Date.now(),
  };
  db.users.push(user);
  persistState();
  return sanitizeUser(user);
}

export function updateOrgMemberPermissions(
  orgId: string,
  userId: string,
  role: MemberRole | undefined,
  permissions: Partial<MemberPermissions>
): OrgUser | null {
  const db = ensureLoaded();
  const target = db.users.find((u) => u.id === userId && u.orgId === orgId);
  if (!target) return null;
  if (target.role === 'owner') {
    throw new Error('Primary owner always retains full access.');
  }
  if (role && role !== 'owner') {
    target.role = role;
  }
  target.permissions = normalizePermissions(target.role, permissions);
  persistState();
  return sanitizeUser(target);
}

export function removeOrgMember(orgId: string, userId: string): boolean {
  const db = ensureLoaded();
  const target = db.users.find((u) => u.id === userId && u.orgId === orgId);
  if (!target) return false;
  if (target.role === 'owner') {
    throw new Error('Cannot remove the primary owner account.');
  }
  db.users = db.users.filter((u) => u.id !== userId);
  persistState();
  return true;
}

/* ---------- Campaigns ---------- */
export function listCampaigns(orgId: string, includeUnpublished = false): Campaign[] {
  return ensureLoaded()
    .campaigns.filter((c) => c.orgId === orgId && (includeUnpublished || c.published))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || b.createdAtMs - a.createdAtMs);
}

export function getCampaignById(id: string): Campaign | undefined {
  return ensureLoaded().campaigns.find((c) => c.id === id);
}

function sanitizeUnitsList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of raw) {
    const val = String(item || '').trim().slice(0, 40);
    if (!val) continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(val);
    }
    if (clean.length >= 200) break;
  }
  return clean.length > 0 ? clean : undefined;
}

function normalizeCampaignImages(inputUrls: unknown, fallbackUrl: string): string[] {
  const list = Array.isArray(inputUrls)
    ? inputUrls.map((u) => String(u || '').trim()).filter(Boolean)
    : [];
  const unique = Array.from(new Set(list)).slice(0, 3);
  if (unique.length > 0) return unique;
  return fallbackUrl ? [fallbackUrl] : [];
}

export function upsertCampaign(orgId: string, input: Partial<Campaign> & { title: string }): Campaign {
  const db = ensureLoaded();
  const now = Date.now();
  const parsedItemType =
    input.itemType === 'ticket' ||
    input.itemType === 'unit_rent' ||
    input.itemType === 'product'
      ? input.itemType
      : 'collection';
  const normalizedUnits =
    input.unitsList !== undefined ? sanitizeUnitsList(input.unitsList) : undefined;
  const parseStockQty = (val: unknown): number | undefined => {
    if (val === '' || val === null || val === undefined) return undefined;
    const n = Math.round(Number(val));
    if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.min(100000, n);
  };
  if (input.id) {
    const existing = db.campaigns.find((c) => c.id === input.id && c.orgId === orgId);
    if (!existing) throw new Error('Campaign not found.');
    existing.title = input.title.trim();
    existing.categoryLabel = String(input.categoryLabel || existing.categoryLabel).trim();
    if (input.itemType !== undefined) existing.itemType = parsedItemType;
    existing.summary = String(input.summary ?? existing.summary).trim();
    existing.description = String(input.description ?? existing.description).trim();
    const fallbackImg = String(input.imageUrl ?? existing.imageUrl).trim() || '/images/church-project.jpg';
    const nextImages =
      input.imageUrls !== undefined
        ? normalizeCampaignImages(input.imageUrls, fallbackImg)
        : normalizeCampaignImages(existing.imageUrls, fallbackImg);
    existing.imageUrls = nextImages;
    existing.imageUrl = nextImages[0] || '/images/church-project.jpg';
    if (input.pricingMode !== undefined) {
      existing.pricingMode = input.pricingMode === 'fixed' ? 'fixed' : 'flexible';
    }
    existing.unitAmountKes = Math.max(0, Math.round(Number(input.unitAmountKes ?? existing.unitAmountKes)));
    existing.suggestedAmountsKes =
      Array.isArray(input.suggestedAmountsKes) && input.suggestedAmountsKes.length > 0
        ? input.suggestedAmountsKes.map((n) => Math.max(0, Math.round(Number(n) || 0)))
        : existing.suggestedAmountsKes;
    existing.goalAmountKes = Math.max(0, Math.round(Number(input.goalAmountKes ?? existing.goalAmountKes)));
    existing.published = input.published ?? existing.published;
    existing.featured = input.featured ?? existing.featured;
    existing.unitPromptLabel = String(input.unitPromptLabel ?? existing.unitPromptLabel ?? '').trim();
    if (input.unitsList !== undefined) existing.unitsList = normalizedUnits;
    if (input.eventDateIso !== undefined) existing.eventDateIso = String(input.eventDateIso || '').trim() || undefined;
    if (input.eventVenue !== undefined) existing.eventVenue = String(input.eventVenue || '').trim() || undefined;
    if (input.listedOnPublicEvents !== undefined) existing.listedOnPublicEvents = Boolean(input.listedOnPublicEvents);
    if (input.ticketCapacity !== undefined) {
      const cap = Math.round(Number(input.ticketCapacity) || 0);
      existing.ticketCapacity = cap > 0 ? cap : undefined;
    }
    if (input.sku !== undefined) existing.sku = String(input.sku || '').trim().slice(0, 60) || undefined;
    if (input.stockQuantity !== undefined) {
      existing.stockQuantity = parseStockQty(input.stockQuantity);
    }
    if (input.allowPickup !== undefined) existing.allowPickup = Boolean(input.allowPickup);
    if (input.allowDelivery !== undefined) existing.allowDelivery = Boolean(input.allowDelivery);
    persistState();
    return existing;
  }

  let slug = slugify(input.slug || input.title);
  if (db.campaigns.some((c) => c.orgId === orgId && c.slug === slug)) {
    slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
  }

  const capVal = Math.round(Number(input.ticketCapacity) || 0);
  const stockVal = parseStockQty(input.stockQuantity);
  const defaultImg =
    parsedItemType === 'ticket'
      ? '/images/event-gathering.jpg'
      : parsedItemType === 'product'
      ? '/images/hero-qr.jpg'
      : '/images/church-project.jpg';
  const createFallbackImg = String(input.imageUrl || defaultImg).trim() || defaultImg;
  const createImages = normalizeCampaignImages(input.imageUrls, createFallbackImg);
  const campaign: Campaign = {
    id: makeId('cmp'),
    orgId,
    slug,
    title: input.title.trim(),
    categoryLabel: String(
      input.categoryLabel ||
        (parsedItemType === 'ticket'
          ? 'Event Ticket'
          : parsedItemType === 'unit_rent'
          ? 'Monthly Rent'
          : parsedItemType === 'product'
          ? 'Product'
          : 'Project')
    ).trim(),
    itemType: parsedItemType,
    summary: String(input.summary || '').trim(),
    description: String(input.description || '').trim(),
    imageUrl: createImages[0] || defaultImg,
    imageUrls: createImages,
    pricingMode: parsedItemType === 'product' ? 'fixed' : input.pricingMode === 'fixed' ? 'fixed' : 'flexible',
    unitAmountKes: Math.max(0, Math.round(Number(input.unitAmountKes ?? 1000))),
    suggestedAmountsKes:
      Array.isArray(input.suggestedAmountsKes) && input.suggestedAmountsKes.length > 0
        ? input.suggestedAmountsKes.map((n) => Math.max(0, Math.round(Number(n) || 0)))
        : [500, 1000, 2500, 5000],
    goalAmountKes: Math.max(0, Math.round(Number(input.goalAmountKes ?? 100000))),
    raisedAmountKes: 0,
    contributorCount: 0,
    published: input.published ?? true,
    featured: input.featured ?? false,
    unitPromptLabel: String(
      input.unitPromptLabel ||
        (parsedItemType === 'ticket'
          ? 'Guest Name / Pass Note'
          : parsedItemType === 'unit_rent'
          ? 'House / Unit Number'
          : parsedItemType === 'product'
          ? 'Size / Variant / Order Note (optional)'
          : 'Reference Note (optional)')
    ).trim(),
    unitsList: normalizedUnits,
    eventDateIso: String(input.eventDateIso || '').trim() || undefined,
    eventVenue: String(input.eventVenue || '').trim() || undefined,
    listedOnPublicEvents: parsedItemType === 'ticket' ? Boolean(input.listedOnPublicEvents ?? true) : false,
    ticketCapacity: capVal > 0 ? capVal : undefined,
    ticketsSold: 0,
    sku: String(input.sku || '').trim().slice(0, 60) || undefined,
    stockQuantity: stockVal,
    stockSold: 0,
    allowPickup: parsedItemType === 'product' ? Boolean(input.allowPickup ?? true) : undefined,
    allowDelivery: parsedItemType === 'product' ? Boolean(input.allowDelivery ?? true) : undefined,
    createdAtMs: now,
  };
  db.campaigns.unshift(campaign);
  persistState();
  return campaign;
}

export function deleteCampaign(orgId: string, campaignId: string): boolean {
  const db = ensureLoaded();
  const before = db.campaigns.length;
  db.campaigns = db.campaigns.filter((c) => !(c.orgId === orgId && c.id === campaignId));
  if (db.campaigns.length === before) return false;
  persistState();
  return true;
}

/* ---------- Expenses ---------- */
export function listExpenses(orgId: string): ExpenseRecord[] {
  return ensureLoaded()
    .expenses.filter((e) => e.orgId === orgId)
    .sort((a, b) => b.incurredAtMs - a.incurredAtMs);
}

export function addExpense(
  orgId: string,
  input: {
    campaignId?: string;
    category: string;
    title: string;
    vendorName: string;
    receiptRef?: string;
    amountKes: number;
    recordedBy: string;
    incurredAtMs?: number;
  }
): ExpenseRecord {
  const db = ensureLoaded();
  const campaign = input.campaignId
    ? db.campaigns.find((c) => c.id === input.campaignId && c.orgId === orgId)
    : undefined;
  const amount = Math.max(1, roundMoney(Number(input.amountKes) || 0));
  const record: ExpenseRecord = {
    id: makeId('exp'),
    orgId,
    campaignId: campaign?.id,
    campaignTitle: campaign?.title,
    category: input.category.trim() || 'Operations',
    title: input.title.trim(),
    vendorName: input.vendorName.trim() || 'Vendor',
    receiptRef: input.receiptRef?.trim() || undefined,
    amountKes: amount,
    recordedBy: input.recordedBy,
    incurredAtMs: input.incurredAtMs || Date.now(),
    createdAtMs: Date.now(),
  };
  db.expenses.unshift(record);
  persistState();
  return record;
}

export function deleteExpense(orgId: string, expenseId: string): boolean {
  const db = ensureLoaded();
  const before = db.expenses.length;
  db.expenses = db.expenses.filter((e) => !(e.orgId === orgId && e.id === expenseId));
  if (db.expenses.length === before) return false;
  persistState();
  return true;
}

/* ---------- Public Events Directory & Strict Single-Use Tickets ---------- */
export function listPublicEvents(): PublicEventListing[] {
  const db = ensureLoaded();
  const orgMap = new Map(db.organizations.map((o) => [o.id, o]));
  const listings: PublicEventListing[] = [];
  for (const c of db.campaigns) {
    if (!c.published || c.itemType !== 'ticket' || !c.listedOnPublicEvents) continue;
    const org = orgMap.get(c.orgId);
    if (!org || !isOrgLive(org)) continue;
    listings.push({
      orgSlug: org.slug,
      orgName: org.name,
      location: org.location,
      campaignId: c.id,
      title: c.title,
      summary: c.summary,
      imageUrl: c.imageUrl,
      priceKes: c.unitAmountKes,
      eventDateIso: c.eventDateIso,
      eventVenue: c.eventVenue || org.location,
      ticketsSold: c.ticketsSold ?? c.contributorCount,
      ticketCapacity: c.ticketCapacity,
      destinationType: org.destination.type,
      destinationShortCode: org.destination.shortCode,
    });
  }
  return listings;
}

export function listTicketsForOrg(orgId: string): EventTicket[] {
  return ensureLoaded()
    .tickets.filter((t) => t.orgId === orgId)
    .sort((a, b) => b.issuedAtMs - a.issuedAtMs);
}

export function getTicketsForTransaction(txId: string): EventTicket[] {
  return ensureLoaded().tickets.filter((t) => t.transactionId === txId);
}

function normalizeTicketLookupToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('ticket=')) {
    try {
      const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://fundtracka.store${trimmed}`);
      const q = parsed.searchParams.get('ticket');
      if (q) return q.trim().toUpperCase();
    } catch {
      // fall through
    }
  }
  return trimmed.toUpperCase();
}

export function scanEventTicket(
  orgId: string,
  rawCode: string,
  scanner: { id: string; name: string }
): TicketScanResult {
  const db = ensureLoaded();
  const lookup = normalizeTicketLookupToken(rawCode);
  if (!lookup) {
    return {
      ok: false,
      outcome: 'not_found',
      message: 'Scan a valid QR code or enter a ticket pass code.',
    };
  }
  const ticket = db.tickets.find(
    (t) =>
      t.orgId === orgId &&
      (t.code.toUpperCase() === lookup ||
        t.shortCode.toUpperCase() === lookup ||
        t.id.toUpperCase() === lookup)
  );
  if (!ticket) {
    return {
      ok: false,
      outcome: 'not_found',
      message: 'INVALID TICKET — Not recognized for this organization.',
    };
  }
  if (ticket.status === 'voided') {
    return {
      ok: false,
      outcome: 'voided',
      message: `VOIDED PASS (${ticket.shortCode}) — Cancelled by organizer.`,
      ticket,
    };
  }
  if (ticket.status === 'used') {
    const when = ticket.scannedAtMs
      ? new Date(ticket.scannedAtMs).toLocaleTimeString('en-KE', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'earlier';
    return {
      ok: false,
      outcome: 'already_used',
      message: `ALREADY SCANNED at ${when} by ${ticket.scannedByName || 'Gate Staff'}. Strict single-use blocks duplicate entry!`,
      ticket,
    };
  }

  // Strict single-use atomic state transition
  ticket.status = 'used';
  ticket.scannedAtMs = Date.now();
  ticket.scannedByUserId = scanner.id;
  ticket.scannedByName = scanner.name;
  persistState();
  logPostgresAuditEvent('ticket_scanned', orgId, ticket.amountPaidKes, ticket.shortCode);

  return {
    ok: true,
    outcome: 'checked_in',
    message: `VALID PASS — Admitted ${ticket.holderName} (${ticket.shortCode}). Locked against reuse.`,
    ticket,
  };
}

export function voidEventTicket(orgId: string, ticketId: string): EventTicket | null {
  const db = ensureLoaded();
  const ticket = db.tickets.find((t) => t.orgId === orgId && t.id === ticketId);
  if (!ticket) return null;
  if (ticket.status === 'used') {
    throw new Error('Scanned tickets are permanently locked and cannot be modified.');
  }
  ticket.status = 'voided';
  persistState();
  return ticket;
}

/* ---------- Transactions, Atomic Ticket Holds & Wallet Ledger ---------- */
const TICKET_RESERVATION_TTL_MS = 15 * 60_000;
const WALLET_HOLD_TTL_MS = 15 * 60_000;

export function getAvailableTicketSeats(campaignId: string): {
  capacity: number | null;
  sold: number;
  reservedPending: number;
  remaining: number | null;
} {
  const db = ensureLoaded();
  const campaign = db.campaigns.find((c) => c.id === campaignId);
  const sold = campaign?.ticketsSold || 0;
  const capacity = campaign?.ticketCapacity ?? null;
  const now = Date.now();
  const reservedPending = db.transactions.reduce((sum, t) => {
    if (
      t.campaignId === campaignId &&
      t.isTicketPurchase &&
      t.status === 'pending' &&
      now - t.createdAtMs <= TICKET_RESERVATION_TTL_MS
    ) {
      return sum + Math.max(1, t.quantity || 1);
    }
    return sum;
  }, 0);
  const remaining = capacity !== null ? Math.max(0, capacity - sold - reservedPending) : null;
  return { capacity, sold, reservedPending, remaining };
}

export function getReservedPendingWalletFeesKes(orgId: string): number {
  const db = ensureLoaded();
  const now = Date.now();
  return roundMoney(
    db.transactions.reduce((sum, t) => {
      if (
        t.orgId === orgId &&
        t.status === 'pending' &&
        (!t.kind || t.kind === 'campaign_payment') &&
        now - t.createdAtMs <= WALLET_HOLD_TTL_MS
      ) {
        return sum + Math.max(0, t.totalWalletFeeKes || 0);
      }
      return sum;
    }, 0)
  );
}

export function canAffordStkFee(orgId: string, feeKes: number): {
  ok: boolean;
  availableAfterHoldsKes: number;
  requiredKes: number;
} {
  const db = ensureLoaded();
  const org = db.organizations.find((o) => o.id === orgId);
  const balance = org?.walletBalanceKes ?? 0;
  const holds = getReservedPendingWalletFeesKes(orgId);
  const availableAfterHoldsKes = roundMoney(balance - holds);
  const requiredKes = roundMoney(Math.max(0, feeKes));
  return {
    ok: requiredKes === 0 || availableAfterHoldsKes >= requiredKes,
    availableAfterHoldsKes,
    requiredKes,
  };
}

export function canAffordWhatsAppReceipt(orgId: string): boolean {
  const db = ensureLoaded();
  const org = db.organizations.find((o) => o.id === orgId);
  if (!org || !org.whatsappEnabled) return false;
  const availableAfterHolds = roundMoney(org.walletBalanceKes - getReservedPendingWalletFeesKes(orgId));
  return availableAfterHolds >= db.settings.whatsappUnitFeeKes;
}

export function getAvailableProductStock(campaignId: string): {
  stockQuantity: number | null;
  sold: number;
  reservedPending: number;
  remaining: number | null;
} {
  const db = ensureLoaded();
  const campaign = db.campaigns.find((c) => c.id === campaignId);
  const sold = campaign?.stockSold || 0;
  const stockQuantity =
    typeof campaign?.stockQuantity === 'number' ? Math.max(0, campaign.stockQuantity) : null;
  const now = Date.now();
  const reservedPending = db.transactions.reduce((sum, t) => {
    if (
      !t.isProductOrder ||
      t.status !== 'pending' ||
      now - t.createdAtMs > TICKET_RESERVATION_TTL_MS
    ) {
      return sum;
    }
    if (Array.isArray(t.orderItems) && t.orderItems.length > 0) {
      const matched = t.orderItems.find((item) => item.campaignId === campaignId);
      return matched ? sum + Math.max(1, matched.quantity) : sum;
    }
    if (t.campaignId === campaignId) {
      return sum + Math.max(1, t.quantity || 1);
    }
    return sum;
  }, 0);
  const remaining =
    stockQuantity !== null ? Math.max(0, stockQuantity - sold - reservedPending) : null;
  return { stockQuantity, sold, reservedPending, remaining };
}

export function createPendingTransaction(input: {
  org: Organization;
  campaign: Campaign;
  payerName: string;
  payerPhone: string;
  unitRef?: string;
  quantity?: number;
  amountKes: number;
  mode: Transaction['mode'];
  isProductOrder?: boolean;
  orderItems?: OrderItem[];
  subtotalKes?: number;
  deliveryFeeKes?: number;
  fulfillmentMode?: FulfillmentMode;
  deliveryAddress?: string;
  deliveryLat?: number;
  deliveryLng?: number;
  deliveryNotes?: string;
}): Transaction {
  const db = ensureLoaded();
  const isTicket = input.campaign.itemType === 'ticket';
  const isProductOrder = Boolean(input.isProductOrder || input.campaign.itemType === 'product');
  const qty = isProductOrder
    ? Math.max(
        1,
        (input.orderItems && input.orderItems.length > 0
          ? input.orderItems.reduce((s, item) => s + Math.max(1, item.quantity), 0)
          : Math.round(Number(input.quantity) || 1))
      )
    : Math.max(1, Math.min(10, Math.round(Number(input.quantity) || 1)));

  // Enforce atomic capacity reservation (sold + active pending holds + qty <= ticketCapacity)
  if (isTicket && input.campaign.ticketCapacity) {
    const seats = getAvailableTicketSeats(input.campaign.id);
    if (seats.remaining !== null && qty > seats.remaining) {
      const err = new Error(
        seats.remaining === 0
          ? 'Sorry, all remaining tickets are currently reserved or sold out!'
          : `Only ${seats.remaining} ticket(s) remaining.`
      ) as Error & { statusCode?: number };
      err.statusCode = 409;
      throw err;
    }
  }

  // Enforce atomic product stock holds for single or multi-item product orders
  if (isProductOrder) {
    const lines: OrderItem[] =
      input.orderItems && input.orderItems.length > 0
        ? input.orderItems
        : [
            {
              campaignId: input.campaign.id,
              title: input.campaign.title,
              sku: input.campaign.sku,
              unitPriceKes: input.campaign.unitAmountKes,
              quantity: Math.max(1, Math.round(Number(input.quantity) || 1)),
              lineTotalKes: input.amountKes,
              imageUrl: input.campaign.imageUrl,
            },
          ];
    for (const line of lines) {
      const prod = db.campaigns.find((c) => c.id === line.campaignId && c.orgId === input.org.id);
      if (prod && typeof prod.stockQuantity === 'number') {
        const stock = getAvailableProductStock(prod.id);
        if (stock.remaining !== null && line.quantity > stock.remaining) {
          const err = new Error(
            stock.remaining === 0
              ? `${prod.title} is currently out of stock.`
              : `Only ${stock.remaining} left in stock for ${prod.title}.`
          ) as Error & { statusCode?: number };
          err.statusCode = 409;
          throw err;
        }
      }
    }
  }

  const fee = calculateStkFeeBreakdown(input.amountKes, db.settings.markupTiers);
  // Enforce service wallet float availability before dispatching a paid STK prompt
  if (fee.totalWalletFeeKes > 0) {
    const walletCheck = canAffordStkFee(input.org.id, fee.totalWalletFeeKes);
    if (!walletCheck.ok) {
      const err = new Error(
        `This organization's FundTracka service wallet needs a top-up (available float KES ${Math.max(0, walletCheck.availableAfterHoldsKes).toFixed(2)}, fee needed KES ${walletCheck.requiredKes.toFixed(2)}).`
      ) as Error & { statusCode?: number };
      err.statusCode = 402;
      throw err;
    }
  }

  const reference = `FT-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const orderSummaryTitle =
    isProductOrder && input.orderItems && input.orderItems.length > 1
      ? `Order (${input.orderItems.length} items · ${qty} unit${qty > 1 ? 's' : ''})`
      : input.campaign.title;

  const tx: Transaction = {
    id: makeId('tx'),
    orgId: input.org.id,
    campaignId: input.campaign.id,
    campaignTitle: orderSummaryTitle,
    reference,
    payerName: input.payerName.trim() || 'Anonymous Supporter',
    payerPhone: input.payerPhone,
    unitRef: input.unitRef?.trim() || undefined,
    quantity: qty,
    isTicketPurchase: isTicket,
    ...(isProductOrder
      ? {
          isProductOrder: true,
          orderItems: input.orderItems,
          subtotalKes: roundMoney(input.subtotalKes ?? fee.amountKes),
          deliveryFeeKes: roundMoney(input.deliveryFeeKes ?? 0),
          fulfillmentMode: input.fulfillmentMode || 'pickup',
          deliveryAddress: input.deliveryAddress?.trim().slice(0, 240) || undefined,
          deliveryLat:
            typeof input.deliveryLat === 'number' && Number.isFinite(input.deliveryLat)
              ? input.deliveryLat
              : undefined,
          deliveryLng:
            typeof input.deliveryLng === 'number' && Number.isFinite(input.deliveryLng)
              ? input.deliveryLng
              : undefined,
          deliveryNotes: input.deliveryNotes?.trim().slice(0, 240) || undefined,
          fulfillmentStatus: 'pending' as FulfillmentStatus,
          fulfillmentUpdatedAtMs: Date.now(),
        }
      : {}),
    grossAmountKes: fee.amountKes,
    payheroBaseFeeKes: fee.payheroBaseFeeKes,
    markupPercent: fee.markupPercent,
    markupFeeKes: fee.markupFeeKes,
    totalWalletFeeKes: fee.totalWalletFeeKes,
    whatsappSent: false,
    whatsappStatus: input.org.whatsappEnabled ? 'queued' : 'not_enabled',
    whatsappFeeKes: 0,
    status: 'pending',
    mode: input.mode,
    kind: 'campaign_payment',
    createdAtMs: Date.now(),
  };
  db.transactions.unshift(tx);
  persistState();
  return tx;
}

export function createPendingWalletTopupTransaction(input: {
  org: Organization;
  payerName: string;
  payerPhone: string;
  amountKes: number;
  mode: Transaction['mode'];
}): Transaction {
  const db = ensureLoaded();
  const cleanAmount = Math.round(input.amountKes);
  const reference = `FTW-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const tx: Transaction = {
    id: makeId('tx'),
    orgId: input.org.id,
    campaignId: 'wallet-topup',
    campaignTitle: 'Service Wallet Top-Up',
    reference,
    payerName: input.payerName.trim() || input.org.name,
    payerPhone: input.payerPhone,
    quantity: 1,
    isTicketPurchase: false,
    grossAmountKes: cleanAmount,
    payheroBaseFeeKes: 0,
    markupPercent: 0,
    markupFeeKes: 0,
    totalWalletFeeKes: 0,
    whatsappSent: false,
    whatsappStatus: 'not_enabled',
    whatsappFeeKes: 0,
    status: 'pending',
    mode: input.mode,
    kind: 'wallet_topup',
    createdAtMs: Date.now(),
  };
  db.transactions.unshift(tx);
  persistState();
  return tx;
}

export function createPendingPlanPaymentTransaction(input: {
  org: Organization;
  planType: PlanType;
  billing?: 'monthly' | 'annual';
  amountKes: number;
  payerName: string;
  payerPhone: string;
  mode: Transaction['mode'];
}): Transaction {
  const db = ensureLoaded();
  const cleanAmount = Math.round(input.amountKes);
  const reference = `FTP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const isAnnual = input.billing === 'annual' && input.planType !== 'event_800';
  const label =
    input.planType === 'event_800'
      ? 'Event Pass Subscription'
      : input.planType === 'business_2500'
      ? isAnnual
        ? 'Business Pro Plan (Annual)'
        : 'Business Pro Plan'
      : isAnnual
      ? 'Organization Plan (Annual)'
      : 'Organization Plan';
  const tx: Transaction = {
    id: makeId('tx'),
    orgId: input.org.id,
    campaignId: `plan-${input.planType}`,
    campaignTitle: label,
    reference,
    payerName: input.payerName.trim() || input.org.name,
    payerPhone: input.payerPhone,
    quantity: 1,
    isTicketPurchase: false,
    grossAmountKes: cleanAmount,
    payheroBaseFeeKes: 0,
    markupPercent: 0,
    markupFeeKes: 0,
    totalWalletFeeKes: 0,
    whatsappSent: false,
    whatsappStatus: 'not_enabled',
    whatsappFeeKes: 0,
    status: 'pending',
    mode: input.mode,
    kind: 'plan_payment',
    planTypePaid: input.planType,
    createdAtMs: Date.now(),
  };
  db.transactions.unshift(tx);
  persistState();
  return tx;
}

export function attachNagatoReference(txId: string, nagatoReference?: string): void {
  if (!nagatoReference) return;
  const db = ensureLoaded();
  const tx = db.transactions.find((t) => t.id === txId);
  if (!tx || tx.nagatoReference === nagatoReference) return;
  tx.nagatoReference = nagatoReference;
  persistState();
}

export function markTransactionFailed(txId: string, reason: string): Transaction | null {
  const db = ensureLoaded();
  const tx = db.transactions.find((t) => t.id === txId);
  if (!tx) return null;
  if (tx.status === 'paid') return tx;
  tx.status = 'failed';
  tx.failureReason = reason;
  persistState();
  return tx;
}

export function getTransactionById(id: string): Transaction | undefined {
  return ensureLoaded().transactions.find((t) => t.id === id);
}

export function findTransactionByReference(ref: string): Transaction | undefined {
  const needle = ref.trim();
  if (!needle) return undefined;
  return ensureLoaded().transactions.find(
    (t) =>
      t.reference === needle ||
      t.nagatoReference === needle ||
      t.mpesaReceipt === needle ||
      t.id === needle
  );
}

export function listTransactions(orgId?: string): Transaction[] {
  const all = ensureLoaded().transactions;
  return orgId ? all.filter((t) => t.orgId === orgId) : [...all];
}

export function finalizeTransactionPaid(
  txId: string,
  mpesaReceipt: string
): {
  tx: Transaction;
  alreadyFinalized: boolean;
  capacityExceeded?: boolean;
  org: Organization;
  tickets: EventTicket[];
} | null {
  const db = ensureLoaded();
  const tx = db.transactions.find((t) => t.id === txId);
  if (!tx) return null;
  const org = db.organizations.find((o) => o.id === tx.orgId);
  if (!org) return null;
  if (tx.status === 'paid') {
    return {
      tx,
      alreadyFinalized: true,
      org,
      tickets: getTicketsForTransaction(tx.id),
    };
  }

  const qty = Math.max(1, tx.quantity || 1);
  const campaign =
    !tx.kind || tx.kind === 'campaign_payment'
      ? db.campaigns.find((c) => c.id === tx.campaignId)
      : undefined;

  // Final atomic capacity gate before issuing tickets (guards against expired reservations returning late)
  if (tx.isTicketPurchase && campaign?.ticketCapacity) {
    const currentSold = campaign.ticketsSold || 0;
    if (currentSold + qty > campaign.ticketCapacity) {
      tx.status = 'failed';
      tx.failureReason = 'Event ticket capacity was reached before confirmation; ticket could not be issued.';
      persistState();
      return {
        tx,
        alreadyFinalized: false,
        capacityExceeded: true,
        org,
        tickets: [],
      };
    }
  }

  // Final atomic stock gate for product orders before confirming sale
  if (tx.isProductOrder) {
    const lines: OrderItem[] =
      tx.orderItems && tx.orderItems.length > 0
        ? tx.orderItems
        : [
            {
              campaignId: tx.campaignId,
              title: tx.campaignTitle,
              unitPriceKes: campaign?.unitAmountKes ?? tx.grossAmountKes,
              quantity: qty,
              lineTotalKes: tx.grossAmountKes,
            },
          ];
    for (const line of lines) {
      const prod = db.campaigns.find((c) => c.id === line.campaignId && c.orgId === org.id);
      if (prod && typeof prod.stockQuantity === 'number') {
        const soldSoFar = prod.stockSold || 0;
        if (soldSoFar + line.quantity > prod.stockQuantity) {
          tx.status = 'failed';
          tx.failureReason = `${prod.title} sold out before payment confirmation; order could not be fulfilled.`;
          persistState();
          return {
            tx,
            alreadyFinalized: false,
            capacityExceeded: true,
            org,
            tickets: [],
          };
        }
      }
    }
  }

  tx.status = 'paid';
  tx.failureReason = undefined;
  tx.mpesaReceipt = mpesaReceipt || `MP${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  tx.verifiedAtMs = Date.now();
  if (tx.isProductOrder && !tx.fulfillmentStatus) {
    tx.fulfillmentStatus = 'pending';
    tx.fulfillmentUpdatedAtMs = Date.now();
  }

  if (tx.kind === 'wallet_topup') {
    org.walletBalanceKes = roundMoney(org.walletBalanceKes + tx.grossAmountKes);
    db.walletLedger.unshift({
      id: makeId('wld'),
      orgId: org.id,
      type: 'topup',
      amountKes: tx.grossAmountKes,
      balanceAfterKes: org.walletBalanceKes,
      reference: tx.mpesaReceipt || tx.reference,
      note: `Service wallet M-Pesa top-up verified${tx.mode === 'nagato' ? ' via Nagato' : ' (sandbox)'}`,
      createdAtMs: Date.now(),
    });
    persistState();
    logPostgresAuditEvent('wallet_topup', org.id, tx.grossAmountKes, tx.mpesaReceipt || tx.reference);
    return { tx, alreadyFinalized: false, org, tickets: [] };
  }

  if (tx.kind === 'plan_payment') {
    if (tx.planTypePaid) {
      org.planType = tx.planTypePaid;
    }
    org.planStatus = 'active';
    db.walletLedger.unshift({
      id: makeId('wld'),
      orgId: org.id,
      type: 'plan_fee',
      amountKes: 0,
      balanceAfterKes: org.walletBalanceKes,
      reference: tx.mpesaReceipt || tx.reference,
      note: `${tx.campaignTitle} activated via M-Pesa (KES ${tx.grossAmountKes.toLocaleString('en-KE')})`,
      createdAtMs: Date.now(),
    });
    persistState();
    logPostgresAuditEvent('plan_paid', org.id, tx.grossAmountKes, tx.mpesaReceipt || tx.reference);
    return { tx, alreadyFinalized: false, org, tickets: [] };
  }

  if (tx.isProductOrder && tx.orderItems && tx.orderItems.length > 0) {
    for (const line of tx.orderItems) {
      const prod = db.campaigns.find((c) => c.id === line.campaignId && c.orgId === org.id);
      if (prod) {
        prod.raisedAmountKes = roundMoney(prod.raisedAmountKes + line.lineTotalKes);
        prod.contributorCount += 1;
        prod.stockSold = (prod.stockSold || 0) + Math.max(1, line.quantity);
      }
    }
  } else if (campaign) {
    campaign.raisedAmountKes = roundMoney(campaign.raisedAmountKes + tx.grossAmountKes);
    campaign.contributorCount += 1;
    if (tx.isTicketPurchase) {
      campaign.ticketsSold = (campaign.ticketsSold || 0) + qty;
    }
    if (tx.isProductOrder) {
      campaign.stockSold = (campaign.stockSold || 0) + qty;
    }
  }

  const issuedTickets: EventTicket[] = [];
  if (tx.isTicketPurchase) {
    const unitPaid = qty > 0 ? roundMoney(tx.grossAmountKes / qty) : tx.grossAmountKes;
    for (let i = 1; i <= qty; i++) {
      const shortSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
      const secretSuffix = crypto.randomBytes(5).toString('hex').toUpperCase();
      const shortCode = `TKT-${shortSuffix}`;
      const fullCode = `FTK-${shortSuffix}-${secretSuffix}`;
      const ticket: EventTicket = {
        id: makeId('tkt'),
        code: fullCode,
        shortCode,
        orgId: org.id,
        orgName: org.name,
        campaignId: tx.campaignId,
        campaignTitle: tx.campaignTitle,
        transactionId: tx.id,
        holderName: tx.payerName,
        holderPhone: tx.payerPhone,
        tierLabel:
          qty > 1
            ? `${tx.unitRef ? `${tx.unitRef} — ` : ''}Pass ${i} of ${qty}`
            : tx.unitRef || 'Standard Pass',
        amountPaidKes: unitPaid,
        eventDateIso: campaign?.eventDateIso,
        eventVenue: campaign?.eventVenue || org.location,
        status: 'valid',
        issuedAtMs: Date.now(),
      };
      db.tickets.unshift(ticket);
      issuedTickets.push(ticket);
    }
    tx.ticketIds = issuedTickets.map((t) => t.id);
  }

  if (tx.totalWalletFeeKes > 0) {
    const deductible = roundMoney(Math.max(0, Math.min(org.walletBalanceKes, tx.totalWalletFeeKes)));
    if (deductible > 0) {
      org.walletBalanceKes = roundMoney(Math.max(0, org.walletBalanceKes - deductible));
      const partialTag =
        deductible < tx.totalWalletFeeKes
          ? ` (capped at available float; KES ${roundMoney(tx.totalWalletFeeKes - deductible)} waived)`
          : '';
      db.walletLedger.unshift({
        id: makeId('wld'),
        orgId: org.id,
        type: 'stk_fee',
        amountKes: -deductible,
        balanceAfterKes: org.walletBalanceKes,
        reference: tx.reference,
        note: `${
          tx.isTicketPurchase
            ? `Event ticket M-Pesa fee (${tx.markupPercent}% tier + processing base · ${qty} pass${qty > 1 ? 'es' : ''}) on KES ${tx.grossAmountKes.toLocaleString('en-KE')}`
            : `M-Pesa prompt fee (${tx.markupPercent}% tier + processing base) on KES ${tx.grossAmountKes.toLocaleString('en-KE')}`
        }${partialTag}`,
        createdAtMs: Date.now(),
      });
    }
  }

  persistState();
  logPostgresAuditEvent('payment_paid', org.id, tx.grossAmountKes, tx.mpesaReceipt || tx.reference);
  return { tx, alreadyFinalized: false, org, tickets: issuedTickets };
}

export function updateOrderFulfillmentStatus(
  orgId: string,
  txId: string,
  status: FulfillmentStatus
): Transaction | null {
  const db = ensureLoaded();
  const tx = db.transactions.find((t) => t.id === txId && t.orgId === orgId);
  if (!tx || !tx.isProductOrder) return null;
  tx.fulfillmentStatus = status;
  tx.fulfillmentUpdatedAtMs = Date.now();
  persistState();
  return tx;
}

export function recordWhatsAppCharge(
  txId: string,
  status: 'sent' | 'sandbox' | 'failed',
  messagePreview: string
): void {
  const db = ensureLoaded();
  const tx = db.transactions.find((t) => t.id === txId);
  if (!tx) return;
  const org = db.organizations.find((o) => o.id === tx.orgId);
  if (!org) return;

  const fee = db.settings.whatsappUnitFeeKes;
  const availableAfterHolds = roundMoney(org.walletBalanceKes - getReservedPendingWalletFeesKes(org.id));
  if ((status === 'sent' || status === 'sandbox') && availableAfterHolds < fee) {
    tx.whatsappStatus = 'failed';
    tx.whatsappSent = false;
    tx.whatsappFeeKes = 0;
    persistState();
    return;
  }

  tx.whatsappStatus = status;
  if (status === 'sent' || status === 'sandbox') {
    tx.whatsappSent = true;
    tx.whatsappFeeKes = fee;
    org.walletBalanceKes = roundMoney(Math.max(0, org.walletBalanceKes - fee));
    db.walletLedger.unshift({
      id: makeId('wld'),
      orgId: org.id,
      type: 'whatsapp_fee',
      amountKes: -fee,
      balanceAfterKes: org.walletBalanceKes,
      reference: tx.reference,
      note: `WhatsApp receipt to ${tx.payerPhone} (KES ${fee.toFixed(2)}/msg)`,
      createdAtMs: Date.now(),
    });
    db.whatsappLogs.unshift({
      id: makeId('wa'),
      orgId: org.id,
      orgName: org.name,
      transactionId: tx.id,
      recipientPhone: tx.payerPhone,
      messagePreview: messagePreview.slice(0, 180),
      feeKes: fee,
      status,
      createdAtMs: Date.now(),
    });
  }
  persistState();
}

export function adjustOrgWallet(
  orgId: string,
  amountKes: number,
  type: WalletLedgerEntry['type'],
  note: string,
  reference?: string
): { org: Organization; entry: WalletLedgerEntry } | null {
  const db = ensureLoaded();
  const org = db.organizations.find((o) => o.id === orgId);
  if (!org) return null;
  const delta = roundMoney(amountKes);
  const nextBalance = roundMoney(org.walletBalanceKes + delta);
  if (nextBalance < 0) {
    const err = new Error(
      `Insufficient service wallet balance (available KES ${org.walletBalanceKes.toFixed(2)}). Wallet cannot go negative.`
    ) as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }
  org.walletBalanceKes = nextBalance;
  const entry: WalletLedgerEntry = {
    id: makeId('wld'),
    orgId,
    type,
    amountKes: delta,
    balanceAfterKes: org.walletBalanceKes,
    reference: reference || `ADJ-${Date.now().toString(36).toUpperCase()}`,
    note: note.trim() || 'Service wallet adjustment',
    createdAtMs: Date.now(),
  };
  db.walletLedger.unshift(entry);
  persistState();
  logPostgresAuditEvent(`wallet_${type}`, orgId, delta, entry.reference);
  return { org, entry };
}

export function listWalletLedger(orgId: string): WalletLedgerEntry[] {
  return ensureLoaded()
    .walletLedger.filter((w) => w.orgId === orgId)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function listWhatsAppLogs(orgId?: string): WhatsAppLogEntry[] {
  const logs = ensureLoaded().whatsappLogs;
  return orgId ? logs.filter((l) => l.orgId === orgId) : [...logs];
}

/* ---------- CRM API Keys (for Nagato Middleman) ---------- */
export function listCrmApiKeys(): CrmApiKeySummary[] {
  return ensureLoaded().crmApiKeys.map(sanitizeCrmKey);
}

export function issueCrmApiKey(label: string, scopes: string[]): { key: string; summary: CrmApiKeySummary } {
  const db = ensureLoaded();
  const rawKey = `ftk_${crypto.randomBytes(24).toString('hex')}`;
  const stored: StoredCrmKey = {
    id: makeId('crmk'),
    label: label.trim() || 'Nagato CRM Hub',
    prefix: rawKey.slice(0, 12),
    scopes: scopes.length > 0 ? scopes : ['read', 'write', 'channels', 'wallet', 'settings'],
    keyHash: hashSecretToken(rawKey),
    createdAtMs: Date.now(),
    revoked: false,
  };
  db.crmApiKeys.unshift(stored);
  persistState();
  return { key: rawKey, summary: sanitizeCrmKey(stored) };
}

export function revokeCrmApiKey(id: string): boolean {
  const db = ensureLoaded();
  const found = db.crmApiKeys.find((k) => k.id === id);
  if (!found) return false;
  found.revoked = true;
  persistState();
  return true;
}

export function verifyCrmApiKey(rawKey: string | undefined): boolean {
  if (!rawKey) return false;
  const masterKey = (process.env.FUNDTRACKA_MASTER_CRM_KEY || '').trim();
  if (masterKey) {
    const a = Buffer.from(rawKey);
    const b = Buffer.from(masterKey);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  const db = ensureLoaded();
  const targetHash = hashSecretToken(rawKey);
  const found = db.crmApiKeys.find((k) => !k.revoked && k.keyHash === targetHash);
  if (!found) return false;
  found.lastUsedAtMs = Date.now();
  persistState();
  return true;
}

export function getPublicTrackedTotalKes(): number {
  const db = ensureLoaded();
  const campaignSum = db.campaigns.reduce((s, c) => s + c.raisedAmountKes, 0);
  // Display real tracked baseline of 500,000+ growing with every campaign contribution
  return Math.max(500000, Math.round(campaignSum));
}

export function buildCrmOverview() {
  const db = ensureLoaded();
  const paidTxs = db.transactions.filter(
    (t) => t.status === 'paid' && (!t.kind || t.kind === 'campaign_payment')
  );
  const totalProcessedKes = paidTxs.reduce((s, t) => s + t.grossAmountKes, 0);
  const totalMarkupRevenueKes = paidTxs.reduce((s, t) => s + t.markupFeeKes, 0);
  const totalPayHeroFeesKes = paidTxs.reduce((s, t) => s + t.payheroBaseFeeKes, 0);
  const ticketTxs = paidTxs.filter((t) => t.isTicketPurchase);
  const totalTicketGrossKes = roundMoney(ticketTxs.reduce((s, t) => s + t.grossAmountKes, 0));
  const totalTicketsIssued = db.tickets.length;
  const totalWhatsappMessages = db.whatsappLogs.length;
  const totalWhatsappRevenueKes = roundMoney(db.whatsappLogs.reduce((s, w) => s + w.feeKes, 0));
  const totalWhatsappMarginKes = roundMoney(
    totalWhatsappMessages * (db.settings.whatsappUnitFeeKes - db.settings.payheroWhatsappWholesaleKes)
  );
  const activeOrgs = db.organizations.filter((o) => o.planStatus === 'active');
  const monthlyRecurringKes = activeOrgs.reduce((sum, o) => {
    if (o.planType === 'business_2500') return sum + db.settings.businessPlanKes;
    if (o.planType === 'monthly_1200') return sum + db.settings.monthlyPlanKes;
    return sum;
  }, 0);
  const eventPassKes =
    activeOrgs.filter((o) => o.planType === 'event_800').length * db.settings.eventPlanKes;
  const totalWalletFloatKes = roundMoney(db.organizations.reduce((s, o) => s + o.walletBalanceKes, 0));

  return {
    orgCount: db.organizations.length,
    campaignCount: db.campaigns.length,
    paidTxCount: paidTxs.length,
    totalProcessedKes,
    totalMarkupRevenueKes: roundMoney(totalMarkupRevenueKes),
    totalPayHeroFeesKes: roundMoney(totalPayHeroFeesKes),
    totalTicketGrossKes,
    totalTicketsIssued,
    totalWhatsappMessages,
    totalWhatsappRevenueKes,
    totalWhatsappMarginKes,
    monthlyRecurringKes,
    eventPassKes,
    totalWalletFloatKes,
    settings: db.settings,
  };
}

/* ---------- Email OTP Verification (Registration Security) ---------- */
interface EmailOtpEntry {
  email: string;
  codeHash: string;
  expiresAtMs: number;
  lastSentAtMs: number;
  attempts: number;
}

interface VerifiedOtpGrant {
  email: string;
  tokenHash: string;
  expiresAtMs: number;
}

const emailOtps = new Map<string, EmailOtpEntry>();
const verifiedOtpGrants = new Map<string, VerifiedOtpGrant>();

export function isEmailRegistered(rawEmail: string): boolean {
  const clean = rawEmail.trim().toLowerCase();
  return ensureLoaded().users.some((u) => u.email.toLowerCase() === clean);
}

export function createEmailOtp(rawEmail: string): { code: string; email: string; expiresInSec: number } {
  const email = rawEmail.trim().toLowerCase();
  const now = Date.now();
  const existing = emailOtps.get(email);
  if (existing && now - existing.lastSentAtMs < 30_000) {
    const wait = Math.ceil((30_000 - (now - existing.lastSentAtMs)) / 1000);
    throw new Error(`Please wait ${wait}s before requesting another code.`);
  }
  const code = String(crypto.randomInt(100000, 999999));
  emailOtps.set(email, {
    email,
    codeHash: hashSecretToken(`${email}:${code}`),
    expiresAtMs: now + 10 * 60_000,
    lastSentAtMs: now,
    attempts: 0,
  });
  return { code, email, expiresInSec: 600 };
}

export function verifyEmailOtp(rawEmail: string, rawCode: string): string {
  const email = rawEmail.trim().toLowerCase();
  const code = rawCode.trim().replace(/\s+/g, '');
  const entry = emailOtps.get(email);
  if (!entry) {
    throw new Error('Request a verification code first.');
  }
  if (Date.now() > entry.expiresAtMs) {
    emailOtps.delete(email);
    throw new Error('Verification code expired. Request a new code.');
  }
  if (entry.attempts >= 5) {
    emailOtps.delete(email);
    throw new Error('Too many wrong attempts. Request a fresh code.');
  }
  entry.attempts += 1;
  const candidate = Buffer.from(hashSecretToken(`${email}:${code}`));
  const expected = Buffer.from(entry.codeHash);
  if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
    throw new Error('Incorrect verification code. Please check and try again.');
  }
  emailOtps.delete(email);
  const rawGrant = `otp_${crypto.randomBytes(24).toString('hex')}`;
  verifiedOtpGrants.set(hashSecretToken(rawGrant), {
    email,
    tokenHash: hashSecretToken(rawGrant),
    expiresAtMs: Date.now() + 20 * 60_000,
  });
  return rawGrant;
}

export function consumeVerifiedEmailOtpToken(rawEmail: string, rawGrant: string | undefined): boolean {
  if (!rawGrant) return false;
  const email = rawEmail.trim().toLowerCase();
  const key = hashSecretToken(rawGrant);
  const grant = verifiedOtpGrants.get(key);
  if (!grant) return false;
  if (Date.now() > grant.expiresAtMs || grant.email !== email) {
    verifiedOtpGrants.delete(key);
    return false;
  }
  verifiedOtpGrants.delete(key);
  return true;
}

export function clearEmailOtp(rawEmail: string): void {
  emailOtps.delete(rawEmail.trim().toLowerCase());
}

export async function resetDatabaseToCleanLiveState(): Promise<{
  clearedOrgs: number;
  clearedTransactions: number;
  clearedTickets: number;
  databaseMode: 'postgresql' | 'json';
}> {
  const current = ensureLoaded();
  const previousSnapshot = cachedState;
  const clearedOrgs = current.organizations.length;
  const clearedTransactions = current.transactions.length;
  const clearedTickets = current.tickets.length;

  const cleanState = createEmptyCleanState({
    operatorPasswordHash: current.operatorPasswordHash,
    settings: current.settings,
    crmApiKeys: current.crmApiKeys,
  });

  cachedState = cleanState;
  try {
    await persistStateStrict();
    await resetPostgresOperationalTables();
  } catch (err) {
    cachedState = previousSnapshot;
    throw err;
  }

  for (const [tokenHash, sess] of sessions.entries()) {
    if (sess.kind !== 'operator') {
      sessions.delete(tokenHash);
    }
  }
  emailOtps.clear();
  verifiedOtpGrants.clear();

  return {
    clearedOrgs,
    clearedTransactions,
    clearedTickets,
    databaseMode: activeDbMode,
  };
}

/* ---------- Launch Trial Helpers ---------- */
export function startOrExtendOrgTrial(
  orgId: string,
  extraDays: number
): Organization | null {
  const db = ensureLoaded();
  const org = db.organizations.find((o) => o.id === orgId);
  if (!org) return null;
  const days = Math.max(1, Math.min(365, Math.round(extraDays)));
  const now = Date.now();
  const base =
    org.trialEndsAtMs && org.trialEndsAtMs > now ? org.trialEndsAtMs : now;
  org.planStatus = 'trial';
  org.trialStartedAtMs = org.trialStartedAtMs || now;
  org.trialEndsAtMs = base + days * 24 * 60 * 60 * 1000;
  org.trialExpiredNotifiedAtMs = undefined;
  org.trialReminderSentAtMs = undefined;
  persistState();
  return org;
}

export function markTrialNoticeSent(
  orgId: string,
  kind: 'reminder' | 'expired'
): void {
  const db = ensureLoaded();
  const org = db.organizations.find((o) => o.id === orgId);
  if (!org) return;
  const now = Date.now();
  if (kind === 'reminder') org.trialReminderSentAtMs = now;
  if (kind === 'expired') org.trialExpiredNotifiedAtMs = now;
  persistState();
}

export function activateOrgPlanFree(
  orgId: string,
  planType: PlanType,
  couponCode: string
): Organization | null {
  const db = ensureLoaded();
  const org = db.organizations.find((o) => o.id === orgId);
  if (!org) return null;
  org.planType = planType;
  org.planStatus = 'active';
  org.appliedCouponCode = couponCode;
  db.walletLedger.unshift({
    id: makeId('wld'),
    orgId: org.id,
    type: 'plan_fee',
    amountKes: 0,
    balanceAfterKes: org.walletBalanceKes,
    reference: `CPN-${couponCode}`,
    note: `${planType} activated via coupon ${couponCode} (100% off)`,
    createdAtMs: Date.now(),
  });
  persistState();
  return org;
}

export function logPlatformWhatsAppMessage(entry: {
  orgId: string;
  orgName: string;
  recipientPhone: string;
  eventTag: string;
  messagePreview: string;
  status: 'sent' | 'sandbox' | 'failed';
}): void {
  const db = ensureLoaded();
  db.whatsappLogs.unshift({
    id: makeId('wa'),
    orgId: entry.orgId,
    orgName: entry.orgName,
    transactionId: entry.eventTag,
    recipientPhone: entry.recipientPhone,
    messagePreview: entry.messagePreview.slice(0, 500),
    feeKes: 0,
    status: entry.status,
    createdAtMs: Date.now(),
  });
  if (db.whatsappLogs.length > 500) {
    db.whatsappLogs.length = 500;
  }
  persistState();
}

/* ---------- Coupons & Promo Codes ---------- */
export function listCoupons(): Coupon[] {
  return [...ensureLoaded().coupons].sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function listPublicCoupons(): PublicCouponSummary[] {
  const now = Date.now();
  return ensureLoaded()
    .coupons.filter(
      (c) =>
        c.active &&
        Boolean(c.showOnSite) &&
        (!c.expiresAtMs || c.expiresAtMs > now) &&
        (c.maxRedemptions === 0 || c.redemptionCount < c.maxRedemptions)
    )
    .map((c) => ({
      code: c.code,
      description: c.description,
      discountType: c.discountType,
      value: c.value,
      appliesTo: c.appliesTo,
      ...(c.expiresAtMs ? { expiresAtMs: c.expiresAtMs } : {}),
    }));
}

export function upsertCoupon(input: {
  id?: string;
  code: string;
  description?: string;
  discountType: CouponDiscountType;
  value: number;
  appliesTo: CouponScope;
  maxRedemptions?: number;
  expiresAtMs?: number | null;
  active?: boolean;
  showOnSite?: boolean;
}): Coupon {
  const db = ensureLoaded();
  const cleanCode = String(input.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  if (cleanCode.length < 3) {
    throw new Error('Coupon code must be at least 3 letters or numbers.');
  }
  const value = Number(input.value);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Coupon value must be greater than zero.');
  }
  if (input.discountType === 'percent' && value > 100) {
    throw new Error('Percentage discount cannot exceed 100%.');
  }
  if (input.discountType === 'trial_days' && value > 365) {
    throw new Error('Extra trial days cannot exceed 365.');
  }
  const existing = input.id
    ? db.coupons.find((c) => c.id === input.id)
    : db.coupons.find((c) => c.code === cleanCode);
  const conflict = db.coupons.find(
    (c) => c.code === cleanCode && (!existing || c.id !== existing.id)
  );
  if (conflict) {
    throw new Error(`Coupon code ${cleanCode} already exists.`);
  }
  const maxRedemptions = Math.max(0, Math.round(Number(input.maxRedemptions) || 0));
  const expiresAtMs =
    input.expiresAtMs === null || input.expiresAtMs === undefined
      ? existing?.expiresAtMs
      : input.expiresAtMs > 0
      ? Number(input.expiresAtMs)
      : undefined;

  if (existing) {
    existing.code = cleanCode;
    existing.description = String(input.description ?? existing.description).trim().slice(0, 140);
    existing.discountType = input.discountType;
    existing.value = Math.round(value * 100) / 100;
    existing.appliesTo = input.appliesTo;
    existing.maxRedemptions = maxRedemptions;
    existing.expiresAtMs = input.expiresAtMs === null ? undefined : expiresAtMs;
    if (typeof input.active === 'boolean') existing.active = input.active;
    if (typeof input.showOnSite === 'boolean') existing.showOnSite = input.showOnSite;
    persistState();
    return existing;
  }

  const created: Coupon = {
    id: makeId('cpn'),
    code: cleanCode,
    description: String(input.description || '').trim().slice(0, 140),
    discountType: input.discountType,
    value: Math.round(value * 100) / 100,
    appliesTo: input.appliesTo,
    maxRedemptions,
    redemptionCount: 0,
    ...(expiresAtMs ? { expiresAtMs } : {}),
    active: input.active ?? true,
    showOnSite: input.showOnSite ?? false,
    createdAtMs: Date.now(),
  };
  db.coupons.unshift(created);
  persistState();
  return created;
}

export function deleteCoupon(id: string): boolean {
  const db = ensureLoaded();
  const idx = db.coupons.findIndex((c) => c.id === id);
  if (idx === -1) return false;
  db.coupons.splice(idx, 1);
  persistState();
  return true;
}

export function evaluateCoupon(
  rawCode: string,
  planType: PlanType,
  originalAmountKes: number
): CouponEvaluation {
  const code = String(rawCode || '').trim().toUpperCase();
  const baseAmt = Math.max(0, Math.round(originalAmountKes));
  if (!code) {
    return {
      valid: false,
      code: '',
      message: 'Enter a coupon code.',
      originalAmountKes: baseAmt,
      discountAmountKes: 0,
      finalAmountKes: baseAmt,
    };
  }
  const coupon = ensureLoaded().coupons.find((c) => c.code === code);
  if (!coupon || !coupon.active) {
    return {
      valid: false,
      code,
      message: 'Coupon code not found or inactive.',
      originalAmountKes: baseAmt,
      discountAmountKes: 0,
      finalAmountKes: baseAmt,
    };
  }
  if (coupon.expiresAtMs && Date.now() > coupon.expiresAtMs) {
    return {
      valid: false,
      code,
      message: 'This coupon has expired.',
      originalAmountKes: baseAmt,
      discountAmountKes: 0,
      finalAmountKes: baseAmt,
    };
  }
  if (coupon.maxRedemptions > 0 && coupon.redemptionCount >= coupon.maxRedemptions) {
    return {
      valid: false,
      code,
      message: 'This coupon has reached its maximum uses.',
      originalAmountKes: baseAmt,
      discountAmountKes: 0,
      finalAmountKes: baseAmt,
    };
  }
  if (coupon.appliesTo !== 'all' && coupon.appliesTo !== planType) {
    return {
      valid: false,
      code,
      message: 'This coupon does not apply to the selected plan.',
      originalAmountKes: baseAmt,
      discountAmountKes: 0,
      finalAmountKes: baseAmt,
    };
  }
  if (coupon.discountType === 'trial_days') {
    return {
      valid: true,
      code: coupon.code,
      message: `Adds ${Math.round(coupon.value)} free trial days to your workspace.`,
      discountType: coupon.discountType,
      value: coupon.value,
      originalAmountKes: baseAmt,
      discountAmountKes: 0,
      finalAmountKes: baseAmt,
      extraTrialDays: Math.round(coupon.value),
    };
  }
  const discount =
    coupon.discountType === 'percent'
      ? Math.round((baseAmt * coupon.value) / 100)
      : Math.min(baseAmt, Math.round(coupon.value));
  const finalAmt = Math.max(0, baseAmt - discount);
  return {
    valid: true,
    code: coupon.code,
    message:
      finalAmt === 0
        ? `Coupon applied — 100% off! No M-Pesa payment required.`
        : `Coupon applied — saves KES ${discount.toLocaleString('en-KE')}.`,
    discountType: coupon.discountType,
    value: coupon.value,
    originalAmountKes: baseAmt,
    discountAmountKes: discount,
    finalAmountKes: finalAmt,
  };
}

export function incrementCouponRedemption(rawCode: string): void {
  const code = String(rawCode || '').trim().toUpperCase();
  const db = ensureLoaded();
  const coupon = db.coupons.find((c) => c.code === code);
  if (!coupon) return;
  coupon.redemptionCount += 1;
  persistState();
}
