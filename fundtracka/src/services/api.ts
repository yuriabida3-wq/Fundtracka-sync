import type {
  Campaign,
  Coupon,
  CouponDiscountType,
  CouponEvaluation,
  CouponScope,
  CrmApiKeySummary,
  EventTicket,
  ExpenseRecord,
  FeeBreakdown,
  FulfillmentMode,
  FulfillmentStatus,
  HubHealthStatus,
  MemberPermissions,
  MemberRole,
  NagatoSetupStatus,
  NagatoWalletBalance,
  OrderItem,
  Organization,
  OrgUser,
  PaymentDestination,
  PlanType,
  PlatformBillingChannel,
  PlatformSettings,
  PublicCouponSummary,
  PublicEventListing,
  PublicOrgPayload,
  SiteContent,
  TicketScanResult,
  Transaction,
  WalletLedgerEntry,
  WhatsAppLogEntry,
} from '../types/fundtracka';

// Session tokens stay strictly in memory (never localStorage) for security.
let orgToken: string | null = null;
let operatorToken: string | null = null;

export function setOrgToken(token: string | null) {
  orgToken = token;
}

export function setOperatorToken(token: string | null) {
  operatorToken = token;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  tokenKind: 'none' | 'org' | 'operator' = 'none'
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  const token = tokenKind === 'org' ? orgToken : tokenKind === 'operator' ? operatorToken : null;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error('Cannot reach FundTracka servers right now. Check your internet connection and try again.');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    if (res.status === 429) {
      throw new Error(String(data.error || 'Too many attempts. Please wait a minute and try again.'));
    }
    if (res.status >= 500) {
      throw new Error(String(data.error || 'Server error while processing your request. Please try again shortly.'));
    }
    throw new Error(String(data.error || `Request failed (${res.status})`));
  }
  return data as T;
}

export function fetchPublicStats() {
  return request<{
    totalTrackedKes: number;
    settings: PlatformSettings;
    publicCoupons?: PublicCouponSummary[];
  }>('/public/stats');
}

export function fetchPublicEvents() {
  return request<{ events: PublicEventListing[] }>('/public/events');
}

export function fetchPublicOrg(slug: string) {
  return request<PublicOrgPayload>(`/public/orgs/${encodeURIComponent(slug)}`);
}

export function checkSlugAvailability(slug: string) {
  return request<{ available: boolean }>(`/slugs/check?slug=${encodeURIComponent(slug)}`);
}

export function fetchPricingSettings() {
  return request<{
    settings: PlatformSettings;
    publicCoupons?: PublicCouponSummary[];
  }>('/pricing');
}

export function calculateFeeApi(amount: number) {
  return request<{ breakdown: FeeBreakdown; whatsappUnitFeeKes: number }>(
    `/pricing/calculate?amount=${encodeURIComponent(String(amount))}`
  );
}

export function initiatePublicPayment(payload: {
  orgSlug: string;
  campaignId?: string;
  amountKes?: number;
  payerName: string;
  payerPhone: string;
  unitRef?: string;
  quantity?: number;
  orderItems?: Array<{ campaignId: string; quantity: number }>;
  fulfillmentMode?: FulfillmentMode;
  deliveryAddress?: string;
  deliveryLat?: number;
  deliveryLng?: number;
  deliveryPlaceId?: string;
  deliveryNotes?: string;
}) {
  return request<{
    transaction: Transaction;
    tickets?: EventTicket[];
    whatsappDetail?: string;
    orderItems?: OrderItem[];
    stk: { ok: boolean; mode: 'nagato' | 'direct' | 'sandbox'; reference: string; message: string };
  }>('/payments/initiate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchPaymentStatus(txId: string) {
  return request<{ transaction: Transaction; tickets?: EventTicket[] }>(
    `/payments/${encodeURIComponent(txId)}/status`
  );
}

export function confirmSandboxPayment(txId: string) {
  return request<{ transaction: Transaction; tickets?: EventTicket[]; whatsappDetail?: string }>(
    `/payments/${encodeURIComponent(txId)}/confirm-sandbox`,
    { method: 'POST' }
  );
}

export function sendEmailOtpApi(email: string) {
  return request<{
    ok: boolean;
    deliveryMode: 'email' | 'preview';
    expiresInSec: number;
    message: string;
    previewOtp?: string;
  }>('/auth/send-otp', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function verifyEmailOtpApi(email: string, code: string) {
  return request<{ ok: boolean; verificationToken: string }>('/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ email, code }),
  });
}

export function registerOrganization(payload: Record<string, unknown>) {
  return request<{
    token: string;
    user: OrgUser;
    organization: Organization;
    channelRegistration: { channelId: number; status: string; message: string };
    firstCampaign: Campaign | null;
  }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginOrg(email: string, password: string) {
  return request<{ token: string; user: OrgUser; organization?: Organization; org?: Organization }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), password }),
  });
}

export function logoutOrg() {
  return request<{ ok: boolean }>('/auth/logout', { method: 'POST' }, 'org').finally(() => {
    orgToken = null;
  });
}

export function fetchDashboardOverview() {
  return request<{
    organization: Organization;
    campaigns: Campaign[];
    tickets: EventTicket[];
    expenses: ExpenseRecord[];
    transactions: Transaction[];
    ledger: WalletLedgerEntry[];
    whatsappLogs: WhatsAppLogEntry[];
    team: OrgUser[];
    settings: PlatformSettings;
  }>('/dashboard/overview', {}, 'org');
}

export async function scanTicketApi(code: string): Promise<{ statusCode: number; result: TicketScanResult }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (orgToken) {
    headers.Authorization = `Bearer ${orgToken}`;
  }
  const res = await fetch('/api/v1/dashboard/tickets/scan', {
    method: 'POST',
    headers,
    body: JSON.stringify({ code }),
  });
  const data = (await res.json().catch(() => ({}))) as TicketScanResult & { error?: string };
  if (res.status === 401 || res.status === 403 || res.status === 400) {
    throw new Error(data.error || data.message || `Scan failed (${res.status})`);
  }
  return {
    statusCode: res.status,
    result: data,
  };
}

export function voidTicketApi(ticketId: string) {
  return request<{ ticket: EventTicket }>(
    `/dashboard/tickets/${encodeURIComponent(ticketId)}/void`,
    { method: 'POST' },
    'org'
  );
}

export function updateOrderFulfillmentApi(txId: string, status: FulfillmentStatus) {
  return request<{ transaction: Transaction }>(
    `/dashboard/orders/${encodeURIComponent(txId)}/fulfillment`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    'org'
  );
}

export function saveCampaignApi(payload: Partial<Campaign> & { title: string }) {
  return request<{ campaign: Campaign }>(
    '/dashboard/campaigns',
    { method: 'POST', body: JSON.stringify(payload) },
    'org'
  );
}

export function deleteCampaignApi(id: string) {
  return request<{ ok: boolean }>(`/dashboard/campaigns/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'org');
}

export function addExpenseApi(payload: {
  campaignId?: string;
  category: string;
  title: string;
  vendorName: string;
  receiptRef?: string;
  amountKes: number;
}) {
  return request<{ expense: ExpenseRecord }>(
    '/dashboard/expenses',
    { method: 'POST', body: JSON.stringify(payload) },
    'org'
  );
}

export function deleteExpenseApi(id: string) {
  return request<{ ok: boolean }>(`/dashboard/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'org');
}

export function uploadCampaignImageApi(mimeType: string, dataBase64: string) {
  return request<{ url: string }>(
    '/dashboard/media/upload',
    { method: 'POST', body: JSON.stringify({ mimeType, dataBase64 }) },
    'org'
  );
}

export function updateOrgSettingsApi(patch: Partial<Organization>) {
  return request<{ organization: Organization }>(
    '/dashboard/settings',
    { method: 'PUT', body: JSON.stringify(patch) },
    'org'
  );
}

export function updateOrgDestinationApi(destination: PaymentDestination) {
  return request<{
    organization: Organization;
    trialJustStarted?: boolean;
    channelRegistration: { channelId: number; status: string; message: string };
  }>('/dashboard/destination', { method: 'POST', body: JSON.stringify(destination) }, 'org');
}

export function addTeamMemberApi(payload: {
  name: string;
  email: string;
  phone: string;
  role: MemberRole;
  password: string;
  permissions?: Partial<MemberPermissions>;
}) {
  return request<{ member: OrgUser }>('/dashboard/team', { method: 'POST', body: JSON.stringify(payload) }, 'org');
}

export function updateMemberPermissionsApi(
  userId: string,
  payload: { role?: MemberRole; permissions: Partial<MemberPermissions> }
) {
  return request<{ member: OrgUser }>(
    `/dashboard/team/${encodeURIComponent(userId)}/permissions`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    'org'
  );
}

export function removeTeamMemberApi(userId: string) {
  return request<{ ok: boolean }>(`/dashboard/team/${encodeURIComponent(userId)}`, { method: 'DELETE' }, 'org');
}

export function topUpWalletApi(amountKes: number, phone?: string) {
  return request<{
    mode?: 'nagato' | 'sandbox';
    organization?: Organization;
    entry?: WalletLedgerEntry;
    transaction?: Transaction;
    message?: string;
  }>(
    '/dashboard/wallet/topup',
    { method: 'POST', body: JSON.stringify({ amountKes, ...(phone ? { phone } : {}) }) },
    'org'
  );
}

export function payOrgPlanApi(payload: {
  planType: PlanType;
  billing?: 'monthly' | 'annual';
  phone?: string;
  couponCode?: string;
}) {
  return request<{
    mode?: 'nagato' | 'sandbox' | 'coupon_free' | 'coupon_trial';
    organization?: Organization;
    transaction?: Transaction;
    message?: string;
  }>('/dashboard/plan/pay', { method: 'POST', body: JSON.stringify(payload) }, 'org');
}

export function previewCouponApi(payload: {
  code: string;
  planType: PlanType;
  billing?: 'monthly' | 'annual';
}) {
  return request<CouponEvaluation>(
    '/dashboard/coupon/preview',
    { method: 'POST', body: JSON.stringify(payload) },
    'org'
  );
}

/* ---------- Operator CRM Hub ---------- */
export function fetchOperatorAuthStatus() {
  return request<{ configured: boolean; envOverride: boolean; authenticated: boolean }>(
    '/operator/auth/status',
    {},
    'operator'
  );
}

export function claimOperatorApi(password: string) {
  return request<{ token: string }>('/operator/auth/claim', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function loginOperatorApi(password: string) {
  return request<{ token: string }>('/operator/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function fetchCrmOverviewApi() {
  return request<{
    orgCount: number;
    campaignCount: number;
    paidTxCount: number;
    totalProcessedKes: number;
    totalMarkupRevenueKes: number;
    totalTicketGrossKes: number;
    totalTicketsIssued: number;
    totalPayHeroFeesKes: number;
    totalWhatsappMessages: number;
    totalWhatsappRevenueKes: number;
    totalWhatsappMarginKes: number;
    monthlyRecurringKes: number;
    eventPassKes: number;
    totalWalletFloatKes: number;
    settings: PlatformSettings;
    health: HubHealthStatus;
  }>('/crm/overview', {}, 'operator');
}

export function fetchCrmOrganizationsApi() {
  return request<{ organizations: Organization[] }>('/crm/organizations', {}, 'operator');
}

export function fetchCrmTransactionsApi() {
  return request<{ transactions: Transaction[] }>('/crm/transactions', {}, 'operator');
}

export function fetchCrmWhatsAppLogApi() {
  return request<{ logs: WhatsAppLogEntry[] }>('/crm/whatsapp-log', {}, 'operator');
}

export function updateCrmSettingsApi(patch: Partial<PlatformSettings>) {
  return request<{ settings: PlatformSettings }>(
    '/crm/settings',
    { method: 'PATCH', body: JSON.stringify(patch) },
    'operator'
  );
}

export function adjustOrgWalletCrmApi(orgId: string, amountKes: number, note: string) {
  return request<{ org: Organization; entry: WalletLedgerEntry }>(
    `/crm/organizations/${encodeURIComponent(orgId)}/wallet/adjust`,
    { method: 'POST', body: JSON.stringify({ amountKes, note }) },
    'operator'
  );
}

export function pingNagatoApi() {
  return request<HubHealthStatus>('/operator/nagato/ping', { method: 'POST' }, 'operator');
}

export function fetchOperatorNagatoSetupStatusApi() {
  return request<NagatoSetupStatus>('/operator/nagato/setup/status', {}, 'operator');
}

export function startOperatorNagatoSetupApi() {
  return request<{ ticket: string; expires_at: string; wizard_url: string }>(
    '/operator/nagato/setup/start',
    { method: 'POST', body: JSON.stringify({}) },
    'operator'
  );
}

export function fetchOperatorNagatoWalletApi() {
  return request<NagatoWalletBalance>('/operator/nagato/wallet/balance', {}, 'operator');
}

export function fetchDashboardNagatoSetupStatusApi() {
  return request<NagatoSetupStatus>('/dashboard/nagato/setup/status', {}, 'org');
}

export function startDashboardNagatoSetupApi() {
  return request<{ ticket: string; expires_at: string; wizard_url: string }>(
    '/dashboard/nagato/setup/start',
    { method: 'POST', body: JSON.stringify({}) },
    'org'
  );
}

export function savePlatformChannelApi(payload: Partial<PlatformBillingChannel>) {
  return request<{ ok: boolean; settings: PlatformSettings; message: string }>(
    '/operator/platform-channel',
    { method: 'POST', body: JSON.stringify(payload) },
    'operator'
  );
}

export function resetLiveDatabaseApi(confirmText: string) {
  return request<{
    ok: boolean;
    cleared: {
      clearedOrgs: number;
      clearedTransactions: number;
      clearedTickets: number;
      databaseMode: 'postgresql' | 'json';
    };
    message: string;
  }>('/operator/db/reset-fresh', { method: 'POST', body: JSON.stringify({ confirmText }) }, 'operator');
}

export function syncOrgNagatoChannelApi(orgId: string) {
  return request<{
    organization: Organization;
    channelRegistration: { channelId: number; status: string; message: string };
  }>(`/operator/nagato/sync-channel/${encodeURIComponent(orgId)}`, { method: 'POST' }, 'operator');
}

export function fetchCrmKeysApi() {
  return request<{ keys: CrmApiKeySummary[] }>('/operator/api-keys', {}, 'operator');
}

export function issueCrmKeyApi(label: string) {
  return request<{ key: string; summary: CrmApiKeySummary }>(
    '/operator/api-keys',
    { method: 'POST', body: JSON.stringify({ label }) },
    'operator'
  );
}

export function revokeCrmKeyApi(id: string) {
  return request<{ ok: boolean }>(`/operator/api-keys/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'operator');
}

export function uploadOperatorImageApi(mimeType: string, dataBase64: string) {
  return request<{ url: string }>(
    '/operator/media/upload',
    { method: 'POST', body: JSON.stringify({ mimeType, dataBase64 }) },
    'operator'
  );
}

export function saveSiteContentApi(siteContent: Partial<SiteContent>) {
  return request<{ ok: boolean; settings: PlatformSettings; siteContent: Partial<SiteContent> }>(
    '/operator/site-content',
    { method: 'PUT', body: JSON.stringify({ siteContent }) },
    'operator'
  );
}

export function fetchOperatorCouponsApi() {
  return request<{ coupons: Coupon[] }>('/operator/coupons', {}, 'operator');
}

export function saveOperatorCouponApi(payload: {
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
}) {
  return request<{ coupon: Coupon }>(
    '/operator/coupons',
    { method: 'POST', body: JSON.stringify(payload) },
    'operator'
  );
}

export function deleteOperatorCouponApi(id: string) {
  return request<{ ok: boolean }>(`/operator/coupons/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'operator');
}

export function extendOrgTrialApi(orgId: string, days: number) {
  return request<{ organization: Organization; message: string }>(
    `/operator/orgs/${encodeURIComponent(orgId)}/extend-trial`,
    { method: 'POST', body: JSON.stringify({ days }) },
    'operator'
  );
}
