import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Image as ImageIcon,
  KeyRound,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  adjustOrgWalletCrmApi,
  claimOperatorApi,
  fetchCrmKeysApi,
  fetchCrmOrganizationsApi,
  fetchCrmOverviewApi,
  fetchCrmWhatsAppLogApi,
  fetchOperatorAuthStatus,
  fetchOperatorNagatoSetupStatusApi,
  fetchOperatorNagatoWalletApi,
  issueCrmKeyApi,
  loginOperatorApi,
  pingNagatoApi,
  resetLiveDatabaseApi,
  revokeCrmKeyApi,
  savePlatformChannelApi,
  saveSiteContentApi,
  setOperatorToken,
  startOperatorNagatoSetupApi,
  syncOrgNagatoChannelApi,
  updateCrmSettingsApi,
  uploadOperatorImageApi,
} from '../services/api';
import type {
  CrmApiKeySummary,
  DestinationType,
  HubHealthStatus,
  MarkupTier,
  NagatoSetupStatus,
  NagatoWalletBalance,
  Organization,
  PlatformSettings,
  SiteContent,
  WhatsAppLogEntry,
} from '../types/fundtracka';
import { formatKes } from '../utils/fees';
import { compressImageForUpload } from '../utils/imageCompress';
import {
  BUILTIN_SITE_IMAGES,
  DEFAULT_SITE_CONTENT,
  resolveSiteContent,
  SITE_IMAGE_FIELDS,
} from '../utils/siteContent';

export function OperatorCrmHub() {
  const [authStatus, setAuthStatus] = useState<{
    configured: boolean;
    envOverride: boolean;
    authenticated: boolean;
  } | null>(null);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [overview, setOverview] = useState<{
    orgCount: number;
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
  } | null>(null);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [keys, setKeys] = useState<CrmApiKeySummary[]>([]);
  const [waLogs, setWaLogs] = useState<WhatsAppLogEntry[]>([]);
  const [pingResult, setPingResult] = useState<HubHealthStatus | null>(null);
  const [setupStatus, setSetupStatus] = useState<NagatoSetupStatus | null>(null);
  const [nagatoWallet, setNagatoWallet] = useState<NagatoWalletBalance | null>(null);
  const [startingWizard, setStartingWizard] = useState(false);

  const [newKeyLabel, setNewKeyLabel] = useState('Nagato Production Hub');
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const [monthlyPlan, setMonthlyPlan] = useState(1200);
  const [businessPlan, setBusinessPlan] = useState(2900);
  const [eventPlan, setEventPlan] = useState(800);
  const [waFee, setWaFee] = useState(1.5);
  const [tiersDraft, setTiersDraft] = useState<MarkupTier[]>([]);

  // Platform billing channel (your own channel ID for charging orgs)
  const [platChannelType, setPlatChannelType] = useState<DestinationType>('till');
  const [platShortCode, setPlatShortCode] = useState('');
  const [platAccountNumber, setPlatAccountNumber] = useState('');
  const [platAccountName, setPlatAccountName] = useState('FundTracka Platform');
  const [platChannelId, setPlatChannelId] = useState('');
  const [savingChannel, setSavingChannel] = useState(false);

  // Website pictures & editable copy
  const [siteDraft, setSiteDraft] = useState<SiteContent>({ ...DEFAULT_SITE_CONTENT });
  const [uploadingSiteKey, setUploadingSiteKey] = useState<keyof SiteContent | null>(null);
  const [savingSiteContent, setSavingSiteContent] = useState(false);

  // Fresh live DB reset
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resettingDb, setResettingDb] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 3600);
  };

  const loadAll = async () => {
    const [ov, orgRes, keyRes, waRes] = await Promise.all([
      fetchCrmOverviewApi(),
      fetchCrmOrganizationsApi(),
      fetchCrmKeysApi(),
      fetchCrmWhatsAppLogApi(),
    ]);
    setOverview(ov);
    setOrgs(orgRes.organizations);
    setKeys(keyRes.keys);
    setWaLogs(waRes.logs);
    setMonthlyPlan(ov.settings.monthlyPlanKes);
    setBusinessPlan(ov.settings.businessPlanKes ?? 2900);
    setEventPlan(ov.settings.eventPlanKes);
    setWaFee(ov.settings.whatsappUnitFeeKes);
    setTiersDraft(ov.settings.markupTiers);
    setSiteDraft(resolveSiteContent(ov.settings.siteContent));
    const ch = ov.settings.platformBillingChannel;
    if (ch) {
      setPlatChannelType(ch.channelType);
      setPlatShortCode(ch.shortCode || '');
      setPlatAccountNumber(ch.accountNumber || '');
      setPlatAccountName(ch.accountName || 'FundTracka Platform');
      setPlatChannelId(ch.payheroChannelId ? String(ch.payheroChannelId) : '');
    } else if (ov.health.platformBillingChannelId) {
      setPlatChannelId(String(ov.health.platformBillingChannelId));
    }
    void fetchOperatorNagatoSetupStatusApi()
      .then((s) => setSetupStatus(s))
      .catch(() => undefined);
    void fetchOperatorNagatoWalletApi()
      .then((w) => setNagatoWallet(w))
      .catch(() => undefined);
  };

  const checkAuthStatus = () => {
    setStatusError(null);
    fetchOperatorAuthStatus()
      .then((status) => {
        setAuthStatus(status);
        if (status.authenticated) {
          void loadAll().catch((err) => {
            showToast(err instanceof Error ? err.message : 'Could not load Operator CRM data.');
          });
        }
      })
      .catch((err) => {
        setStatusError(err instanceof Error ? err.message : 'Could not reach the Operator CRM server.');
      });
  };

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!password) {
      setAuthError('Please enter your operator password.');
      return;
    }
    let res: { token: string };
    try {
      res = authStatus?.configured
        ? await loginOperatorApi(password)
        : await claimOperatorApi(password);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed. Check your password and try again.');
      return;
    }
    setOperatorToken(res.token);
    setPassword('');
    setAuthStatus({ configured: true, envOverride: Boolean(authStatus?.envOverride), authenticated: true });
    try {
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Signed in, but could not load CRM data. Tap Ping or refresh.');
    }
  };

  const handleIssueKey = async () => {
    try {
      const res = await issueCrmKeyApi(newKeyLabel);
      setFreshKey(res.key);
      setKeys((prev) => [res.summary, ...prev]);
      showToast('CRM API key issued. Copy it now—it is shown only once.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to issue key.');
    }
  };

  const handleSavePricing = async () => {
    try {
      await updateCrmSettingsApi({
        monthlyPlanKes: monthlyPlan,
        businessPlanKes: businessPlan,
        eventPlanKes: eventPlan,
        whatsappUnitFeeKes: waFee,
        markupTiers: tiersDraft,
      });
      await loadAll();
      showToast('Packages, WhatsApp rate, and markup tiers saved live.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save pricing.');
    }
  };

  const handlePing = async () => {
    try {
      const res = await pingNagatoApi();
      setPingResult(res);
      if (res.nagatoWallet) setNagatoWallet(res.nagatoWallet);
      const s = await fetchOperatorNagatoSetupStatusApi().catch(() => null);
      if (s) setSetupStatus(s);
      showToast(res.message);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ping failed.');
    }
  };

  const handleLaunchSetupWizard = async () => {
    setStartingWizard(true);
    try {
      const res = await startOperatorNagatoSetupApi();
      if (res.wizard_url) {
        window.location.href = res.wizard_url;
      } else {
        showToast('Nagato did not return a setup wizard URL.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not start the Till/Paybill setup wizard.');
    } finally {
      setStartingWizard(false);
    }
  };

  const handleRefreshSetupStatus = async () => {
    try {
      const s = await fetchOperatorNagatoSetupStatusApi();
      setSetupStatus(s);
      showToast(
        s.has_mpesa
          ? `M-Pesa connected via Nagato${s.channel_id ? ` (Channel #${s.channel_id})` : ''}.`
          : s.configured
          ? 'No M-Pesa Till/Paybill bound yet. Tap "Set up Till/Paybill" to launch the wizard.'
          : 'Nagato credentials are not configured on the server yet.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not check Nagato setup status.');
    }
  };

  const handleSavePlatformChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingChannel(true);
    try {
      const parsedId = Number(platChannelId.trim() || 0);
      const res = await savePlatformChannelApi({
        channelType: platChannelType,
        shortCode: platShortCode.trim(),
        accountNumber: platAccountNumber.trim() || undefined,
        accountName: platAccountName.trim() || 'FundTracka Platform',
        payheroChannelId: Number.isInteger(parsedId) && parsedId > 0 ? parsedId : undefined,
      });
      await loadAll();
      showToast(res.message);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save billing channel.');
    } finally {
      setSavingChannel(false);
    }
  };

  const handleResetFreshDb = async () => {
    setResettingDb(true);
    try {
      const res = await resetLiveDatabaseApi(resetConfirmText.trim());
      setResetConfirmText('');
      await loadAll();
      showToast(res.message);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Database reset failed.');
    } finally {
      setResettingDb(false);
    }
  };

  const handleUploadSiteImage = async (fieldKey: keyof SiteContent, file: File | undefined) => {
    if (!file) return;
    setUploadingSiteKey(fieldKey);
    try {
      const compressed = await compressImageForUpload(file, 1400, 0.82);
      const uploaded = await uploadOperatorImageApi(compressed.mimeType, compressed.base64);
      setSiteDraft((prev) => ({ ...prev, [fieldKey]: uploaded.url }));
      showToast(
        compressed.savedPercent > 0
          ? `Photo uploaded (${compressed.savedPercent}% smaller). Click "Save Website Changes" to publish.`
          : 'Photo uploaded. Click "Save Website Changes" to publish.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingSiteKey(null);
    }
  };

  const handleSaveSiteContent = async () => {
    setSavingSiteContent(true);
    try {
      await saveSiteContentApi(siteDraft);
      await loadAll();
      showToast('Website pictures and content published live.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save website changes.');
    } finally {
      setSavingSiteContent(false);
    }
  };

  const handleResetSiteDefaults = () => {
    setSiteDraft({ ...DEFAULT_SITE_CONTENT });
    showToast('Default text & images loaded. Click "Save Website Changes" to apply.');
  };

  const inputClass =
    'w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]';

  if (!authStatus) {
    if (statusError) {
      return (
        <main className="max-w-md mx-auto px-5 py-16">
          <div
            role="alert"
            className="bg-white dark:bg-[#0F1629] border border-red-200 dark:border-red-800/70 rounded-3xl p-7 text-center space-y-4"
          >
            <h1 className="font-display text-xl font-bold text-[#0B1026] dark:text-white">
              Could not reach Operator CRM
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">{statusError}</p>
            <button
              type="button"
              onClick={checkAuthStatus}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        </main>
      );
    }
    return (
      <main className="max-w-md mx-auto px-5 py-20 text-center text-sm text-slate-500 dark:text-slate-400">
        Checking Operator CRM access...
      </main>
    );
  }

  if (!authStatus.authenticated) {
    return (
      <main className="max-w-md mx-auto px-5 py-16">
        <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-7 animate-ft-rise shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA] mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Internal Operator Console</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0B1026] dark:text-white">
            {authStatus.configured ? 'Operator sign in' : 'Claim Operator CRM password'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5">
            {authStatus.configured
              ? 'Manage Nagato CRM API keys, internal settlement routing, WhatsApp pricing, and package rates.'
              : 'Set your initial operator password (min 8 chars) to secure this hub. Set OPERATOR_PASSCODE in .env before deploying live.'}
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-5 rounded-2xl border border-red-200 dark:border-red-800/80 bg-red-50 dark:bg-red-950/40 p-3.5 text-left"
            >
              <p className="text-xs font-bold text-red-900 dark:text-red-200">Access denied</p>
              <p className="text-xs text-red-700 dark:text-red-300 mt-0.5 leading-relaxed">{authError}</p>
            </div>
          )}

          <form onSubmit={handleAuth} className="mt-6 space-y-4">
            <input
              type="password"
              required
              minLength={authStatus.configured ? 1 : 8}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (authError) setAuthError(null);
              }}
              placeholder={authStatus.configured ? 'Operator password' : 'Choose strong password (8+ chars)'}
              className={inputClass}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
            >
              {authStatus.configured ? 'Enter Operator Hub' : 'Claim & Open Hub'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const health = pingResult || overview?.health;

  return (
    <main className="max-w-7xl mx-auto px-5 sm:px-8 py-10 space-y-8 ft-snap-view">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
            Nagato Middleman Control
          </p>
          <h1 className="font-display text-3xl font-bold text-[#0B1026] dark:text-white">
            FundTracka Operator CRM Hub
          </h1>
        </div>
        <button
          type="button"
          onClick={handlePing}
          className="ft-tap inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1026] dark:bg-[#2563EB] text-white text-sm font-semibold cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          Ping Nagato Gateway
        </button>
      </div>

      {health && (
        <div className="ft-snap-card bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Activity className={`w-5 h-5 shrink-0 mt-0.5 ${health.ok ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-red-600'}`} />
              <div>
                <p className="text-sm font-bold text-[#0B1026] dark:text-white">
                  Payments: <span className="capitalize">{health.paymentMode}</span> · WhatsApp:{' '}
                  <span className="capitalize">{health.whatsappMode}</span> · DB:{' '}
                  <span className="uppercase">{health.databaseMode || 'json'}</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{health.message}</p>
              </div>
            </div>
            <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
              Webhook: {health.webhookPath}
            </span>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Nagato Host</p>
              <p className="font-mono-num font-bold text-[#0B1026] dark:text-white break-words">
                {health.nagatoConfigured ? health.nagatoBaseUrlMasked || 'configured' : 'Sandbox (set NAGATO_BASE_URL)'}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">App &amp; Business</p>
              <p className="font-semibold text-[#0B1026] dark:text-white break-words">
                {health.nagatoBusinessName || health.nagatoApplication || (health.nagatoConfigured ? 'Click Ping to load' : 'Preview')}
                {health.nagatoBusinessIdMatched === false && (
                  <span className="ml-1.5 text-red-600 font-bold">(ID mismatch)</span>
                )}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Webhook HMAC Secret</p>
              <p className={`font-semibold ${health.nagatoWebhookSecretConfigured ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-amber-600 dark:text-amber-400'}`}>
                {health.nagatoWebhookSecretConfigured ? 'Configured & Verified' : 'Missing NAGATO_WEBHOOK_SECRET'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Your Billing Channel</p>
              <p className={`font-semibold font-mono-num ${health.platformBillingChannelConfigured ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-amber-600 dark:text-amber-400'}`}>
                {health.platformBillingChannelId
                  ? `Channel #${health.platformBillingChannelId}`
                  : health.platformBillingShortCode
                  ? `${health.platformBillingShortCode} (set ID)`
                  : 'Not configured yet'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Demo Seed Mode</p>
              <p className={`font-semibold ${health.seedDemoData === false ? 'text-[#0D9488] dark:text-[#2DD4BF]' : 'text-amber-600 dark:text-amber-400'}`}>
                {health.seedDemoData === false ? 'Clean Live (SEED=false)' : 'Testing (SEED=true)'}
              </p>
            </div>
            {(nagatoWallet?.configured || health.nagatoWallet?.configured) && (() => {
              const w = nagatoWallet || health.nagatoWallet!;
              const balKes = (w.balance_minor / 100).toLocaleString('en-KE', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              });
              const minKes = (w.min_balance_minor / 100).toLocaleString('en-KE', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              });
              const isLow = w.wallet_enabled && w.balance_minor <= w.min_balance_minor;
              return (
                <div className="sm:col-span-2 lg:col-span-5 pt-2 border-t border-slate-200/70 dark:border-slate-800/70 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Nagato Gateway Wallet:{' '}
                    <span className={`font-mono-num font-bold ${isLow ? 'text-amber-600 dark:text-amber-400' : 'text-[#0D9488] dark:text-[#2DD4BF]'}`}>
                      {w.wallet_enabled ? `KES ${balKes}` : 'Disabled'}
                    </span>
                    {w.wallet_enabled && (
                      <span className="ml-2 font-normal">
                        · Flat KES {(w.fee_flat_minor / 100).toFixed(2)} + {(w.fee_percent_bps / 100).toFixed(2)}% · Min KES {minKes}
                      </span>
                    )}
                  </p>
                  {isLow && (
                    <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      Low balance — top up in Nagato admin
                    </span>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {overview && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total M-Pesa processed</p>
            <p className="font-mono-num text-2xl font-bold text-[#0B1026] dark:text-white mt-1">
              {formatKes(overview.totalProcessedKes)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{overview.orgCount} orgs · {overview.paidTxCount} tx</p>
          </div>
          <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">STK markup profit</p>
            <p className="font-mono-num text-2xl font-bold text-[#0D9488] dark:text-[#2DD4BF] mt-1">
              {formatKes(overview.totalMarkupRevenueKes, true)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Upstream base: {formatKes(overview.totalPayHeroFeesKes)}</p>
          </div>
          <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Event QR tickets
            </p>
            <p className="font-mono-num text-2xl font-bold text-[#2563EB] dark:text-[#60A5FA] mt-1">
              {overview.totalTicketsIssued ?? 0} passes
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Gross {formatKes(overview.totalTicketGrossKes ?? 0)} · 0% ticket cut
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">WhatsApp margin</p>
            <p className="font-mono-num text-2xl font-bold text-[#0D9488] dark:text-[#2DD4BF] mt-1">
              {formatKes(overview.totalWhatsappMarginKes, true)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {overview.totalWhatsappMessages} msgs · rev {formatKes(overview.totalWhatsappRevenueKes, true)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Plan MRR + event fees</p>
            <p className="font-mono-num text-2xl font-bold text-[#2563EB] dark:text-[#60A5FA] mt-1">
              {formatKes(overview.monthlyRecurringKes + overview.eventPassKes)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Held float: {formatKes(overview.totalWalletFloatKes)}
            </p>
          </div>
        </div>
      )}

      {/* Website Pictures & Content Editor */}
      <section className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0B1026] dark:text-white flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-[#2563EB] dark:text-[#60A5FA]" />
              Website Pictures &amp; Content Editor
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
              Upload new photos (auto-compressed for fast mobile loading) or paste an https:// URL, and edit your homepage headlines, buttons, and contact email live.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleResetSiteDefaults}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Defaults
            </button>
            <button
              type="button"
              disabled={savingSiteContent}
              onClick={() => void handleSaveSiteContent()}
              className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              {savingSiteContent ? 'Publishing...' : 'Save Website Changes'}
            </button>
          </div>
        </div>

        {/* Pictures Grid */}
        <div>
          <h3 className="text-sm font-bold text-[#0B1026] dark:text-white mb-3">
            Website Pictures
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SITE_IMAGE_FIELDS.map((field) => {
              const currentUrl = siteDraft[field.key];
              const isUploading = uploadingSiteKey === field.key;
              return (
                <div
                  key={field.key}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#0B1122] p-3.5 space-y-3 flex flex-col"
                >
                  <div className="relative h-36 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
                    <img
                      src={currentUrl || DEFAULT_SITE_CONTENT[field.key]}
                      alt={field.label}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#0B1026] dark:text-white truncate">
                      {field.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {field.description}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      {isUploading ? 'Uploading...' : 'Upload Photo'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={isUploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          void handleUploadSiteImage(field.key, file);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSiteDraft((prev) => ({
                          ...prev,
                          [field.key]: DEFAULT_SITE_CONTENT[field.key],
                        }))
                      }
                      className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                  <input
                    type="text"
                    value={currentUrl}
                    onChange={(e) =>
                      setSiteDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder="https://... or /images/..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] text-xs font-mono-num text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  <div className="flex flex-wrap gap-1">
                    {BUILTIN_SITE_IMAGES.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() =>
                          setSiteDraft((prev) => ({ ...prev, [field.key]: preset.url }))
                        }
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-[#2563EB] cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Editable Text & Contact Info */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-[#0B1026] dark:text-white">
            Headlines, Buttons &amp; Contact Details
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Top Trust Badge
              </label>
              <input
                type="text"
                value={siteDraft.heroBadge}
                onChange={(e) => setSiteDraft((p) => ({ ...p, heroBadge: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Main Headline
              </label>
              <input
                type="text"
                value={siteDraft.heroTitle}
                onChange={(e) => setSiteDraft((p) => ({ ...p, heroTitle: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Highlighted Headline Phrase
              </label>
              <input
                type="text"
                value={siteDraft.heroHighlight}
                onChange={(e) => setSiteDraft((p) => ({ ...p, heroHighlight: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Hero Subtitle
              </label>
              <textarea
                rows={2}
                value={siteDraft.heroSubtitle}
                onChange={(e) => setSiteDraft((p) => ({ ...p, heroSubtitle: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Primary Button Label
              </label>
              <input
                type="text"
                value={siteDraft.heroCtaPrimary}
                onChange={(e) => setSiteDraft((p) => ({ ...p, heroCtaPrimary: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Secondary Button Label
              </label>
              <input
                type="text"
                value={siteDraft.heroCtaSecondary}
                onChange={(e) => setSiteDraft((p) => ({ ...p, heroCtaSecondary: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Support Email
              </label>
              <input
                type="email"
                value={siteDraft.supportEmail}
                onChange={(e) => setSiteDraft((p) => ({ ...p, supportEmail: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Hero Card Title
              </label>
              <input
                type="text"
                value={siteDraft.heroCardTitle}
                onChange={(e) => setSiteDraft((p) => ({ ...p, heroCardTitle: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Hero Card Badge
              </label>
              <input
                type="text"
                value={siteDraft.heroCardBadge}
                onChange={(e) => setSiteDraft((p) => ({ ...p, heroCardBadge: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Bottom Banner Button
              </label>
              <input
                type="text"
                value={siteDraft.ctaButtonLabel}
                onChange={(e) => setSiteDraft((p) => ({ ...p, ctaButtonLabel: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Bottom Banner Heading
              </label>
              <input
                type="text"
                value={siteDraft.ctaTitle}
                onChange={(e) => setSiteDraft((p) => ({ ...p, ctaTitle: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Bottom Banner Subtitle
              </label>
              <input
                type="text"
                value={siteDraft.ctaSubtitle}
                onChange={(e) => setSiteDraft((p) => ({ ...p, ctaSubtitle: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Footer Description
              </label>
              <textarea
                rows={2}
                value={siteDraft.footerDescription}
                onChange={(e) =>
                  setSiteDraft((p) => ({ ...p, footerDescription: e.target.value }))
                }
                className={inputClass}
              />
            </div>
          </div>
        </div>
      </section>

      {/* CRM API Key Studio */}
      <section className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0B1026] dark:text-white flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#2563EB] dark:text-[#60A5FA]" />
            FundTracka CRM API Keys (for Nagato)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Use header <span className="font-mono-num font-semibold text-[#0B1026] dark:text-white">X-FundTracka-Key</span> from Nagato or n8n to manage channels, WhatsApp logs, wallet floats, and markup tiers.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={newKeyLabel}
            onChange={(e) => setNewKeyLabel(e.target.value)}
            placeholder="Key label (e.g. Nagato Hub)"
            className={`flex-1 min-w-[220px] ${inputClass}`}
          />
          <button
            type="button"
            onClick={handleIssueKey}
            className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Generate API Key
          </button>
        </div>

        {freshKey && (
          <div className="p-4 rounded-2xl bg-[#0B1026] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-[#2DD4BF] font-semibold">Copy now — shown once</p>
              <p className="font-mono-num text-sm break-all mt-0.5">{freshKey}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(freshKey).catch(() => undefined);
                setCopiedKey(true);
                window.setTimeout(() => setCopiedKey(false), 1800);
              }}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey ? 'Copied' : 'Copy Key'}
            </button>
          </div>
        )}

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {keys.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3">No CRM API keys issued yet.</p>
          ) : (
            keys.map((k) => (
              <div key={k.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div>
                  <p className="font-semibold text-[#0B1026] dark:text-white">{k.label}</p>
                  <p className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                    {k.prefix}•••••• · {k.revoked ? 'Revoked' : 'Active'}
                  </p>
                </div>
                {!k.revoked && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await revokeCrmKeyApi(k.id);
                        await loadAll();
                        showToast('API key revoked.');
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'Could not revoke API key.');
                      }
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Revoke
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Packages & Tiered Markup Editor */}
      <section className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0B1026] dark:text-white">
              Money packages &amp; tiered percentage markup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Changes update landing page pricing and live transaction fee deductions immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSavePricing}
            className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold cursor-pointer"
          >
            Save Pricing Rules
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1">
              Event Pass (KES)
            </label>
            <input
              type="number"
              value={eventPlan}
              onChange={(e) => setEventPlan(Number(e.target.value))}
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1">
              Organization / mo (KES)
            </label>
            <input
              type="number"
              value={monthlyPlan}
              onChange={(e) => setMonthlyPlan(Number(e.target.value))}
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1">
              Business Pro / mo (KES)
            </label>
            <input
              type="number"
              value={businessPlan}
              onChange={(e) => setBusinessPlan(Number(e.target.value))}
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1">
              WhatsApp Fee / msg (KES)
            </label>
            <input
              type="number"
              step="0.1"
              value={waFee}
              onChange={(e) => setWaFee(Number(e.target.value))}
              className={`${inputClass} font-mono-num`}
            />
          </div>
        </div>

        <div className="space-y-2.5">
          {tiersDraft.map((tier, idx) => (
            <div
              key={tier.id}
              className="grid sm:grid-cols-12 gap-3 items-center p-3 rounded-2xl bg-[#F7F8FC] dark:bg-[#0B1122] border border-slate-200 dark:border-slate-800"
            >
              <input
                type="text"
                value={tier.label}
                onChange={(e) =>
                  setTiersDraft((prev) =>
                    prev.map((t, i) => (i === idx ? { ...t, label: e.target.value } : t))
                  )
                }
                className="sm:col-span-5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] text-sm font-mono-num text-[#0B1026] dark:text-white"
              />
              <span className="sm:col-span-4 text-xs text-slate-500 dark:text-slate-400">
                Internal markup % above gateway base tier
              </span>
              <div className="sm:col-span-3 flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.05"
                  value={tier.markupPercent}
                  onChange={(e) =>
                    setTiersDraft((prev) =>
                      prev.map((t, i) =>
                        i === idx ? { ...t, markupPercent: Number(e.target.value) } : t
                      )
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] text-sm font-mono-num text-right text-[#0B1026] dark:text-white"
                />
                <span className="text-sm font-bold text-[#0D9488] dark:text-[#2DD4BF]">%</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Tenant Organizations */}
      <section className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-6">
        <h2 className="font-display text-xl font-bold text-[#0B1026] dark:text-white mb-4">
          Registered organizations &amp; wallet floats
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-4 font-semibold">Organization</th>
                <th className="py-2 px-4 font-semibold">Direct Channel</th>
                <th className="py-2 px-4 font-semibold">Plan</th>
                <th className="py-2 px-4 font-semibold text-right">Wallet Float</th>
                <th className="py-2 pl-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.id} className="border-b border-slate-100 dark:border-slate-800/70">
                  <td className="py-3 pr-4 font-semibold text-[#0B1026] dark:text-white">
                    {o.name}
                    <span className="block text-xs text-slate-500 dark:text-slate-400 font-normal capitalize">
                      {o.category} · /{o.slug}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono-num text-xs text-slate-600 dark:text-slate-300">
                    {o.destination.type.toUpperCase()} {o.destination.shortCode} · CH #{o.destination.payheroChannelId || '—'}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                    {o.planType === 'business_2500'
                      ? 'KES 2,900/mo'
                      : o.planType === 'monthly_1200'
                      ? 'KES 1,200/mo'
                      : 'KES 800/event'}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-right font-bold text-[#0D9488] dark:text-[#2DD4BF]">
                    {formatKes(o.walletBalanceKes, true)}
                  </td>
                  <td className="py-3 pl-4 text-right space-x-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await syncOrgNagatoChannelApi(o.id);
                          await loadAll();
                          showToast(res.channelRegistration.message);
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Channel sync failed.');
                        }
                      }}
                      className="text-xs font-bold text-[#0D9488] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                    >
                      Sync Channel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adjustOrgWalletCrmApi(o.id, 500, 'CRM float credit (+KES 500)');
                          await loadAll();
                          showToast(`Credited KES 500 to ${o.name}.`);
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Could not adjust wallet balance.');
                        }
                      }}
                      className="text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      + KES 500 Float
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {waLogs.length > 0 && (
        <section className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-6">
          <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white mb-3">
            Recent WhatsApp receipts ({waLogs.length})
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {waLogs.slice(0, 6).map((w) => (
              <div key={w.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0B1026] dark:text-white">
                    {w.orgName} · <span className="font-mono-num">{w.recipientPhone}</span>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 truncate">{w.messagePreview}</p>
                </div>
                <span className="font-mono-num font-bold text-[#0D9488] dark:text-[#2DD4BF] shrink-0">
                  {formatKes(w.feeKes, true)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Your Platform Billing Channel (Charging Orgs for Plans & Service Wallet) */}
      <section className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0B1026] dark:text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#0D9488] dark:text-[#2DD4BF]" />
              Your Platform Billing Channel (Charging Organizations)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
              Supporter checkouts settle directly into each organization&apos;s own Till/Paybill. Service Wallet top-ups (min KES 200) and Package renewals (KES 800 / 1,200 / 2,900) settle into <strong>your PayHero Channel ID</strong> configured here or in <span className="font-mono-num">FUNDTRACKA_PLATFORM_CHANNEL_ID</span>.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-xl text-xs font-bold ${
              health?.platformBillingChannelConfigured || setupStatus?.has_mpesa
                ? 'bg-[#0D9488]/12 text-[#0D9488] dark:text-[#2DD4BF]'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
            }`}
          >
            {setupStatus?.has_mpesa
              ? `M-Pesa Connected${setupStatus.channel_id ? ` · #${setupStatus.channel_id}` : ''}`
              : health?.platformBillingChannelConfigured
              ? `Configured${health.platformBillingChannelId ? ` · #${health.platformBillingChannelId}` : ''}`
              : 'Action needed before charging orgs'}
          </span>
        </div>

        {/* Nagato Orchestrator Setup Wizard (shown strictly when has_mpesa === false) */}
        {setupStatus?.configured && (
          <div className="rounded-2xl border border-[#2563EB]/25 bg-[#2563EB]/6 dark:bg-[#2563EB]/12 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#0B1026] dark:text-white">
                {setupStatus.has_mpesa
                  ? `Nagato Till/Paybill Connected${setupStatus.channel_id ? ` (Channel #${setupStatus.channel_id})` : ''}`
                  : 'Connect your Till or Paybill via Nagato Setup Wizard'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {setupStatus.has_mpesa
                  ? 'Automatic PayHero setup is verified and ready for live M-Pesa prompts.'
                  : 'Launch the guided setup wizard to automatically bind your Till/Paybill to this app.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleRefreshSetupStatus()}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1629] text-xs font-semibold text-[#0B1026] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Re-check Status
              </button>
              {!setupStatus.has_mpesa && (
                <button
                  type="button"
                  disabled={startingWizard}
                  onClick={() => void handleLaunchSetupWizard()}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {startingWizard ? 'Opening Wizard...' : 'Set up Till/Paybill'}
                </button>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSavePlatformChannel} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Channel Type
            </label>
            <select
              value={platChannelType}
              onChange={(e) => setPlatChannelType(e.target.value as DestinationType)}
              className={inputClass}
            >
              <option value="till">Buy Goods Till</option>
              <option value="paybill">Paybill</option>
              <option value="bank">Bank Account</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Your Till / Paybill No.
            </label>
            <input
              type="text"
              value={platShortCode}
              onChange={(e) => setPlatShortCode(e.target.value)}
              placeholder="e.g. 5482910"
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Account Ref (if Paybill/Bank)
            </label>
            <input
              type="text"
              value={platAccountNumber}
              onChange={(e) => setPlatAccountNumber(e.target.value)}
              placeholder="Optional"
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              PayHero Channel ID
            </label>
            <input
              type="number"
              min={1}
              value={platChannelId}
              onChange={(e) => setPlatChannelId(e.target.value)}
              placeholder="From PayHero (e.g. 1234)"
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              Business Name
            </label>
            <input
              type="text"
              value={platAccountName}
              onChange={(e) => setPlatAccountName(e.target.value)}
              placeholder="FundTracka Platform"
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              In Nagato Dashboard → Applications → FundTracka, set <strong>PayHero Channel ID Override</strong> to this same Channel ID so Nagato routes wallet &amp; plan charges straight to you.
            </p>
            <button
              type="submit"
              disabled={savingChannel}
              className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {savingChannel ? 'Connecting...' : 'Save & Connect Billing Channel'}
            </button>
          </div>
        </form>
      </section>

      {/* Pre-Launch Testing -> Fresh Clean Live DB Reset */}
      <section className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60 rounded-3xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Database className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white flex items-center gap-2">
              Go Live Fresh: Clear Test Database
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-2xl">
              After testing your deployment on your VPS, switch <span className="font-mono-num font-semibold">SEED_DEMO_DATA=false</span> in <span className="font-mono-num">.env</span>, restart Docker, then type <span className="font-mono-num font-bold">CLEAR LIVE</span> below. This wipes all sample/test organizations, transactions, QR tickets, expenses, and WhatsApp logs while preserving your Operator login, Nagato API keys, pricing rules, and billing channel.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={resetConfirmText}
            onChange={(e) => setResetConfirmText(e.target.value)}
            placeholder="Type CLEAR LIVE to confirm"
            className={`max-w-xs ${inputClass} font-mono-num`}
          />
          <button
            type="button"
            disabled={resetConfirmText.trim() !== 'CLEAR LIVE' || resettingDb}
            onClick={() => void handleResetFreshDb()}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-sm font-semibold cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            {resettingDb ? 'Clearing Database...' : 'Wipe Test Data & Go Live Fresh'}
          </button>
        </div>
      </section>

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-[#0B1026] dark:bg-slate-800 text-white text-xs font-semibold shadow-xl inline-flex items-center gap-2 animate-ft-rise"
        >
          <CheckCircle2 className="w-4 h-4 text-[#2DD4BF]" />
          {toast}
        </div>
      )}
    </main>
  );
}
