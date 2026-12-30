export type OrgCategory = 'church' | 'landlord' | 'event' | 'business';
export type PlanType = 'monthly_1200' | 'event_800' | 'business_2500';
export type DestinationType = 'till' | 'paybill' | 'bank';
export type MemberRole = 'owner' | 'director' | 'treasurer' | 'auditor' | 'scanner';
export type TransactionStatus = 'pending' | 'paid' | 'failed';
export type LedgerEntryType =
  | 'topup'
  | 'stk_fee'
  | 'whatsapp_fee'
  | 'plan_fee'
  | 'adjustment';
export type IntegrationMode = 'nagato' | 'direct' | 'sandbox';
export type CampaignItemType = 'collection' | 'ticket' | 'unit_rent' | 'product';
export type TicketStatus = 'valid' | 'used' | 'voided';
export type TransactionKind = 'campaign_payment' | 'wallet_topup' | 'plan_payment';
export type PublicLinkStyle = 'classic' | 'minimal' | 'spotlight';
export type FulfillmentMode = 'pickup' | 'delivery';
export type FulfillmentStatus =
  | 'pending'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed';

export interface OrderItem {
  campaignId: string;
  title: string;
  sku?: string;
  unitPriceKes: number;
  quantity: number;
  lineTotalKes: number;
  imageUrl?: string;
}

export interface PlatformBillingChannel {
  channelType: DestinationType;
  shortCode: string;
  accountNumber?: string;
  accountName: string;
  payheroChannelId?: number;
  channelStatus: 'unconfigured' | 'configured' | 'registered';
  updatedAtMs?: number;
}

export interface MemberPermissions {
  readOnly: boolean;
  manageCampaigns: boolean;
  recordExpenses: boolean;
  exportReports: boolean;
  manageWallet: boolean;
  manageTeam: boolean;
  scanTickets: boolean;
}

export interface MarkupTier {
  id: string;
  label: string;
  minAmountKes: number;
  maxAmountKes: number | null;
  markupPercent: number;
}

export interface FeeBreakdown {
  amountKes: number;
  payheroBaseFeeKes: number;
  markupPercent: number;
  markupFeeKes: number;
  totalWalletFeeKes: number;
  netToOrgKes: number;
  effectivePercent: number;
  tierLabel: string;
}

export interface PaymentDestination {
  type: DestinationType;
  providerName: string;
  shortCode: string;
  accountNumber?: string;
  accountName: string;
  payheroChannelId?: number;
  channelStatus: 'pending' | 'registered' | 'verified';
  registeredAtMs?: number;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  category: OrgCategory;
  tagline: string;
  description: string;
  location: string;
  planType: PlanType;
  planStatus: 'active' | 'trial' | 'past_due';
  trialStartedAtMs?: number;
  trialEndsAtMs?: number;
  trialReminderSentAtMs?: number;
  trialExpiredNotifiedAtMs?: number;
  appliedCouponCode?: string;
  brandColor: string;
  logoUrl?: string;
  heroImageUrl?: string;
  linkStyle?: PublicLinkStyle;
  contactPhone: string;
  contactEmail: string;
  whatsappEnabled: boolean;
  whatsappTemplate: string;
  showPublicExpenses: boolean;
  showPublicTotals?: boolean;
  walletBalanceKes: number;
  lowBalanceThresholdKes: number;
  starterCreditGrantedAtMs?: number;
  storePickupEnabled?: boolean;
  storePickupAddress?: string;
  storePickupHours?: string;
  storeDeliveryEnabled?: boolean;
  storeDeliveryFeeKes?: number;
  storeDeliveryArea?: string;
  destination: PaymentDestination;
  createdAtMs: number;
}

export interface PublicDestination {
  type: DestinationType;
  providerName: string;
  shortCode: string;
  accountNumber?: string;
  accountName: string;
  channelStatus: 'pending' | 'registered' | 'verified';
}

export interface PublicOrganization {
  id: string;
  name: string;
  slug: string;
  category: OrgCategory;
  tagline: string;
  description: string;
  location: string;
  brandColor: string;
  logoUrl?: string;
  heroImageUrl?: string;
  linkStyle?: PublicLinkStyle;
  showPublicExpenses: boolean;
  showPublicTotals?: boolean;
  isLive?: boolean;
  pausedReason?: 'setup' | 'trial_expired' | 'past_due';
  trialActive?: boolean;
  trialEndsAtMs?: number;
  storePickupEnabled?: boolean;
  storePickupAddress?: string;
  storePickupHours?: string;
  storeDeliveryEnabled?: boolean;
  storeDeliveryFeeKes?: number;
  storeDeliveryArea?: string;
  destination: PublicDestination;
  createdAtMs: number;
}

export interface OrgUser {
  id: string;
  orgId: string;
  name: string;
  email: string;
  phone: string;
  role: MemberRole;
  permissions: MemberPermissions;
  status: 'active' | 'invited';
  createdAtMs: number;
}

export interface Campaign {
  id: string;
  orgId: string;
  slug: string;
  title: string;
  categoryLabel: string;
  itemType?: CampaignItemType;
  summary: string;
  description: string;
  imageUrl: string;
  imageUrls?: string[];
  pricingMode: 'fixed' | 'flexible';
  unitAmountKes: number;
  suggestedAmountsKes: number[];
  goalAmountKes: number;
  raisedAmountKes: number;
  contributorCount: number;
  published: boolean;
  featured: boolean;
  unitPromptLabel?: string;
  unitsList?: string[];
  eventDateIso?: string;
  eventVenue?: string;
  listedOnPublicEvents?: boolean;
  ticketCapacity?: number;
  ticketsSold?: number;
  ticketsRemaining?: number;
  sku?: string;
  stockQuantity?: number;
  stockSold?: number;
  stockRemaining?: number;
  allowPickup?: boolean;
  allowDelivery?: boolean;
  createdAtMs: number;
}

export interface EventTicket {
  id: string;
  code: string;
  shortCode: string;
  orgId: string;
  orgName: string;
  campaignId: string;
  campaignTitle: string;
  transactionId: string;
  holderName: string;
  holderPhone: string;
  tierLabel: string;
  amountPaidKes: number;
  eventDateIso?: string;
  eventVenue?: string;
  status: TicketStatus;
  issuedAtMs: number;
  scannedAtMs?: number;
  scannedByUserId?: string;
  scannedByName?: string;
}

export interface TicketScanResult {
  ok: boolean;
  outcome: 'checked_in' | 'already_used' | 'voided' | 'not_found';
  message: string;
  ticket?: EventTicket;
}

export interface PublicEventListing {
  orgSlug: string;
  orgName: string;
  location: string;
  campaignId: string;
  title: string;
  summary: string;
  imageUrl: string;
  priceKes: number;
  eventDateIso?: string;
  eventVenue?: string;
  ticketsSold: number;
  ticketCapacity?: number;
  destinationType: DestinationType;
  destinationShortCode: string;
}

export interface ExpenseRecord {
  id: string;
  orgId: string;
  campaignId?: string;
  campaignTitle?: string;
  category: string;
  title: string;
  vendorName: string;
  receiptRef?: string;
  amountKes: number;
  recordedBy: string;
  incurredAtMs: number;
  createdAtMs: number;
}

export interface Transaction {
  id: string;
  orgId: string;
  campaignId: string;
  campaignTitle: string;
  reference: string;
  mpesaReceipt?: string;
  payerName: string;
  payerPhone: string;
  unitRef?: string;
  quantity?: number;
  isTicketPurchase?: boolean;
  ticketIds?: string[];
  isProductOrder?: boolean;
  orderItems?: OrderItem[];
  subtotalKes?: number;
  deliveryFeeKes?: number;
  fulfillmentMode?: FulfillmentMode;
  deliveryAddress?: string;
  deliveryLat?: number;
  deliveryLng?: number;
  deliveryNotes?: string;
  fulfillmentStatus?: FulfillmentStatus;
  fulfillmentUpdatedAtMs?: number;
  grossAmountKes: number;
  payheroBaseFeeKes: number;
  markupPercent: number;
  markupFeeKes: number;
  totalWalletFeeKes: number;
  whatsappSent: boolean;
  whatsappStatus: 'not_enabled' | 'queued' | 'sent' | 'sandbox' | 'failed';
  whatsappFeeKes: number;
  status: TransactionStatus;
  mode: IntegrationMode;
  kind?: TransactionKind;
  planTypePaid?: PlanType;
  nagatoReference?: string;
  failureReason?: string;
  createdAtMs: number;
  verifiedAtMs?: number;
}

export interface WalletLedgerEntry {
  id: string;
  orgId: string;
  type: LedgerEntryType;
  amountKes: number;
  balanceAfterKes: number;
  reference: string;
  note: string;
  createdAtMs: number;
}

export interface WhatsAppLogEntry {
  id: string;
  orgId: string;
  orgName: string;
  transactionId: string;
  recipientPhone: string;
  messagePreview: string;
  feeKes: number;
  status: 'sent' | 'sandbox' | 'failed';
  createdAtMs: number;
}

export interface CrmApiKeySummary {
  id: string;
  label: string;
  prefix: string;
  scopes: string[];
  createdAtMs: number;
  lastUsedAtMs?: number;
  revoked: boolean;
}

export type CouponDiscountType = 'percent' | 'fixed_kes' | 'trial_days';
export type CouponScope = 'all' | PlanType;

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discountType: CouponDiscountType;
  value: number;
  appliesTo: CouponScope;
  maxRedemptions: number;
  redemptionCount: number;
  expiresAtMs?: number;
  active: boolean;
  showOnSite?: boolean;
  createdAtMs: number;
}

export interface PublicCouponSummary {
  code: string;
  description: string;
  discountType: CouponDiscountType;
  value: number;
  appliesTo: CouponScope;
  expiresAtMs?: number;
}

export interface CouponEvaluation {
  valid: boolean;
  code: string;
  message: string;
  discountType?: CouponDiscountType;
  value?: number;
  originalAmountKes: number;
  discountAmountKes: number;
  finalAmountKes: number;
  extraTrialDays?: number;
}

export interface SiteContent {
  heroImageUrl: string;
  heroBadge: string;
  heroTitle: string;
  heroHighlight: string;
  heroSubtitle: string;
  heroCtaPrimary: string;
  heroCtaSecondary: string;
  heroCardTitle: string;
  heroCardBadge: string;
  simChurchImageUrl: string;
  simShopImageUrl: string;
  simLandlordImageUrl: string;
  simEventImageUrl: string;
  simFreelanceImageUrl: string;
  eventSpotlightImageUrl: string;
  qrShowcaseImageUrl: string;
  aboutBannerImageUrl: string;
  guidesBannerImageUrl: string;
  ogShareImageUrl: string;
  ctaTitle: string;
  ctaSubtitle: string;
  ctaButtonLabel: string;
  supportEmail: string;
  footerDescription: string;
}

export interface PlatformSettings {
  monthlyPlanKes: number;
  eventPlanKes: number;
  businessPlanKes: number;
  whatsappUnitFeeKes: number;
  payheroWhatsappWholesaleKes: number;
  trialEnabled?: boolean;
  trialDays?: number;
  promoBannerEnabled?: boolean;
  promoBannerText?: string;
  promoBannerCouponCode?: string;
  promoBannerCta?: string;
  lifecycleWhatsappEnabled?: boolean;
  welcomeWhatsappTemplate?: string;
  trialLiveWhatsappTemplate?: string;
  trialReminderWhatsappTemplate?: string;
  trialExpiredWhatsappTemplate?: string;
  planActivatedWhatsappTemplate?: string;
  markupTiers: MarkupTier[];
  nagatoWebhookUrl?: string;
  platformBillingChannel?: PlatformBillingChannel;
  siteContent?: Partial<SiteContent>;
  updatedAtMs: number;
}

export interface NagatoSetupStatus {
  configured?: boolean;
  has_mpesa: boolean;
  channel_id: number | null;
  wizard_url: string;
}

export interface NagatoWalletBalance {
  configured?: boolean;
  wallet_enabled: boolean;
  balance_minor: number;
  fee_flat_minor: number;
  fee_percent_bps: number;
  min_balance_minor: number;
}

export interface HubHealthStatus {
  ok: boolean;
  databaseMode?: 'postgresql' | 'json';
  seedDemoData?: boolean;
  paymentMode: IntegrationMode;
  whatsappMode: IntegrationMode;
  nagatoConfigured: boolean;
  nagatoBaseUrlMasked: string;
  nagatoAppIdConfigured?: boolean;
  nagatoBusinessIdConfigured?: boolean;
  nagatoBusinessIdMatched?: boolean;
  nagatoWebhookSecretConfigured?: boolean;
  nagatoApplication?: string;
  nagatoBusinessName?: string;
  nagatoBusinessId?: string;
  nagatoCapabilities?: string[];
  nagatoHasMpesa?: boolean;
  nagatoSetupChannelId?: number | null;
  nagatoWallet?: NagatoWalletBalance | null;
  whatsappQueueSummary?: Record<string, unknown>;
  platformBillingChannelConfigured?: boolean;
  platformBillingChannelId?: number;
  platformBillingShortCode?: string;
  payheroConfigured: boolean;
  whatsappConfigured: boolean;
  webhookPath: string;
  checkedAtMs: number;
  message: string;
}

export interface PublicOrgPayload {
  organization: PublicOrganization;
  campaigns: Campaign[];
  recentContributors: Array<{
    id: string;
    payerName: string;
    campaignTitle: string;
    amountKes: number;
    verifiedAtMs: number;
    unitRef?: string;
  }>;
  stats: {
    totalRaisedKes?: number;
    totalExpensesKes?: number;
    netBalanceKes?: number;
    totalTransactions?: number;
    totalContributors: number;
    totalTicketsSold?: number;
  };
}
