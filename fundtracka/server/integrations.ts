import crypto from 'node:crypto';
import type {
  EventTicket,
  HubHealthStatus,
  IntegrationMode,
  NagatoSetupStatus,
  NagatoWalletBalance,
  Organization,
  PaymentDestination,
  PlatformBillingChannel,
  PlatformSettings,
  Transaction,
} from '../src/types/fundtracka';

function cleanUrl(v: string | undefined): string {
  return (v || '').trim().replace(/\/+$/, '');
}

function maskUrl(url: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return 'configured';
  }
}

export function getIntegrationConfig() {
  const nagatoBaseUrl = cleanUrl(process.env.NAGATO_BASE_URL);
  const nagatoAppId = (process.env.NAGATO_APP_ID || '').trim();
  const nagatoAppKey = (process.env.NAGATO_APP_KEY || '').trim();
  const nagatoBusinessId = (process.env.NAGATO_BUSINESS_ID || '').trim();
  const nagatoWebhookSecret = (process.env.NAGATO_WEBHOOK_SECRET || '').trim();
  const appUrl = cleanUrl(process.env.APP_URL);
  const rawPlatformChannel = Number((process.env.FUNDTRACKA_PLATFORM_CHANNEL_ID || '').trim());
  const platformChannelId =
    Number.isInteger(rawPlatformChannel) && rawPlatformChannel > 0 ? rawPlatformChannel : undefined;
  const nagatoConfigured = Boolean(nagatoBaseUrl && nagatoAppKey);

  const paymentMode: IntegrationMode = nagatoConfigured ? 'nagato' : 'sandbox';
  const whatsappMode: IntegrationMode = nagatoConfigured ? 'nagato' : 'sandbox';

  return {
    nagatoBaseUrl,
    nagatoAppId,
    nagatoAppKey,
    nagatoBusinessId,
    nagatoWebhookSecret,
    appUrl,
    platformChannelId,
    nagatoConfigured,
    payheroConfigured: nagatoConfigured,
    whatsappConfigured: nagatoConfigured,
    paymentMode,
    whatsappMode,
  };
}

function isSafeWizardUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return true;
    if (
      process.env.NODE_ENV !== 'production' &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function getNagatoSetupStatus(): Promise<NagatoSetupStatus> {
  const cfg = getIntegrationConfig();
  if (!cfg.nagatoConfigured) {
    return {
      configured: false,
      has_mpesa: false,
      channel_id: null,
      wizard_url: '',
    };
  }
  const res = await fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/setup/status`, {
    headers: {
      'X-Nagato-App-Key': cfg.nagatoAppKey,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.error || `Nagato setup status returned HTTP ${res.status}.`));
  }
  const rawWizardUrl = typeof data.wizard_url === 'string' ? data.wizard_url.trim() : '';
  return {
    configured: true,
    has_mpesa: Boolean(data.has_mpesa),
    channel_id:
      typeof data.channel_id === 'number' && Number.isFinite(data.channel_id)
        ? data.channel_id
        : null,
    wizard_url: isSafeWizardUrl(rawWizardUrl) ? rawWizardUrl : '',
  };
}

export async function startNagatoSetupWizard(): Promise<{
  ticket: string;
  expires_at: string;
  wizard_url: string;
}> {
  const cfg = getIntegrationConfig();
  if (!cfg.nagatoConfigured) {
    const err = new Error(
      'Nagato gateway is not configured yet. Set NAGATO_BASE_URL and NAGATO_APP_KEY on the server first.'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }
  const res = await fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/setup/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Nagato-App-Key': cfg.nagatoAppKey,
      Accept: 'application/json',
    },
    body: JSON.stringify({}),
    signal: AbortSignal.timeout(10000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = new Error(
      String(data.error || `Nagato setup wizard could not start (HTTP ${res.status}).`)
    ) as Error & { statusCode?: number };
    err.statusCode = res.status >= 400 && res.status < 600 ? res.status : 502;
    throw err;
  }
  const wizardUrl = typeof data.wizard_url === 'string' ? data.wizard_url.trim() : '';
  if (!isSafeWizardUrl(wizardUrl)) {
    throw new Error('Nagato returned an invalid setup wizard URL.');
  }
  return {
    ticket: typeof data.ticket === 'string' ? data.ticket : '',
    expires_at: typeof data.expires_at === 'string' ? data.expires_at : '',
    wizard_url: wizardUrl,
  };
}

export async function getNagatoWalletBalance(): Promise<NagatoWalletBalance> {
  const cfg = getIntegrationConfig();
  if (!cfg.nagatoConfigured) {
    return {
      configured: false,
      wallet_enabled: false,
      balance_minor: 0,
      fee_flat_minor: 0,
      fee_percent_bps: 0,
      min_balance_minor: 0,
    };
  }
  const res = await fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/wallet/balance`, {
    headers: {
      'X-Nagato-App-Key': cfg.nagatoAppKey,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.error || `Nagato wallet balance returned HTTP ${res.status}.`));
  }
  return {
    configured: true,
    wallet_enabled: Boolean(data.wallet_enabled),
    balance_minor: Number(data.balance_minor) || 0,
    fee_flat_minor: Number(data.fee_flat_minor) || 0,
    fee_percent_bps: Number(data.fee_percent_bps) || 0,
    min_balance_minor: Number(data.min_balance_minor) || 0,
  };
}

export function buildNagatoCallbackUrl(appUrl: string): string | undefined {
  if (!appUrl) return undefined;
  try {
    const parsed = new URL(appUrl);
    if (parsed.protocol === 'https:') {
      return `${appUrl}/api/v1/webhooks/nagato`;
    }
    if (
      process.env.NODE_ENV !== 'production' &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return `${appUrl}/api/v1/webhooks/nagato`;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function probeIntegrationHealth(
  probeNagato = false,
  platformSettings?: PlatformSettings
): Promise<HubHealthStatus> {
  const cfg = getIntegrationConfig();
  const seedDemoData = String(process.env.SEED_DEMO_DATA || 'true').trim().toLowerCase() !== 'false';
  const storedBilling = platformSettings?.platformBillingChannel;
  const effectivePlatformChannelId = cfg.platformChannelId || storedBilling?.payheroChannelId || undefined;
  const platformBillingChannelConfigured = Boolean(
    effectivePlatformChannelId ||
      (storedBilling && storedBilling.channelStatus !== 'unconfigured' && storedBilling.shortCode)
  );
  let ok = true;
  let nagatoBusinessIdMatched: boolean | undefined;
  let nagatoApplication: string | undefined;
  let nagatoBusinessName: string | undefined;
  let nagatoBusinessId: string | undefined;
  let nagatoCapabilities: string[] | undefined;
  let nagatoHasMpesa: boolean | undefined;
  let nagatoSetupChannelId: number | null | undefined;
  let nagatoWallet: NagatoWalletBalance | null | undefined;
  let whatsappQueueSummary: Record<string, unknown> | undefined;

  let message = cfg.nagatoConfigured
    ? 'Connected to Nagato hub for PayHero M-Pesa STK pushes, setup wizard, and WhatsApp queue.'
    : 'Running in interactive sandbox mode. Set NAGATO_BASE_URL, NAGATO_APP_ID, NAGATO_APP_KEY, NAGATO_BUSINESS_ID, and NAGATO_WEBHOOK_SECRET in .env to go live.';

  if (cfg.nagatoConfigured && !cfg.nagatoWebhookSecret) {
    message = `${message} Set NAGATO_WEBHOOK_SECRET to verify signed Nagato webhooks.`;
  }

  if (probeNagato && cfg.nagatoConfigured) {
    try {
      const headers = {
        'X-Nagato-App-Key': cfg.nagatoAppKey,
        Accept: 'application/json',
      };
      const [pingRes, ctxRes, queueRes, setupRes, walletRes] = await Promise.all([
        fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/ping`, {
          headers,
          signal: AbortSignal.timeout(6000),
        }),
        fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/context`, {
          headers,
          signal: AbortSignal.timeout(6000),
        }).catch(() => null),
        fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/whatsapp/queue`, {
          headers,
          signal: AbortSignal.timeout(6000),
        }).catch(() => null),
        getNagatoSetupStatus().catch(() => null),
        getNagatoWalletBalance().catch(() => null),
      ]);

      const pingBody = (await pingRes.json().catch(() => ({}))) as Record<string, unknown>;
      ok = pingRes.ok;

      if (pingRes.ok) {
        nagatoApplication = typeof pingBody.application === 'string' ? pingBody.application : undefined;
        nagatoBusinessId = typeof pingBody.business_id === 'string' ? pingBody.business_id : undefined;

        if (setupRes) {
          nagatoHasMpesa = setupRes.has_mpesa;
          nagatoSetupChannelId = setupRes.channel_id;
        }
        if (walletRes) {
          nagatoWallet = walletRes;
        }

        if (ctxRes?.ok) {
          const ctxBody = (await ctxRes.json().catch(() => ({}))) as Record<string, unknown>;
          const biz =
            ctxBody.business && typeof ctxBody.business === 'object'
              ? (ctxBody.business as Record<string, unknown>)
              : null;
          const app =
            ctxBody.application && typeof ctxBody.application === 'object'
              ? (ctxBody.application as Record<string, unknown>)
              : null;
          if (biz?.name) nagatoBusinessName = String(biz.name);
          if (biz?.id && !nagatoBusinessId) nagatoBusinessId = String(biz.id);
          if (Array.isArray(app?.capabilities)) {
            nagatoCapabilities = app.capabilities.map((c) => String(c));
          }
          if (ctxBody.whatsapp_queue && typeof ctxBody.whatsapp_queue === 'object') {
            whatsappQueueSummary = ctxBody.whatsapp_queue as Record<string, unknown>;
          }
        }

        if (queueRes?.ok) {
          const qBody = (await queueRes.json().catch(() => ({}))) as Record<string, unknown>;
          whatsappQueueSummary = qBody;
        }

        if (cfg.nagatoBusinessId && nagatoBusinessId) {
          nagatoBusinessIdMatched = cfg.nagatoBusinessId === nagatoBusinessId;
          if (!nagatoBusinessIdMatched) {
            ok = false;
            message = `Nagato ping succeeded (${nagatoApplication || 'app'}), but NAGATO_BUSINESS_ID (${cfg.nagatoBusinessId}) does not match key business_id (${nagatoBusinessId}).`;
          }
        }

        if (ok) {
          message = `Nagato gateway healthy (${nagatoBusinessName || nagatoBusinessId || 'connected'}${nagatoApplication ? ` · ${nagatoApplication}` : ''}).`;
          if (!cfg.nagatoWebhookSecret) {
            message += ' Warning: NAGATO_WEBHOOK_SECRET is not set yet.';
          }
        }
      } else {
        message = String(
          pingBody.error ||
            `Nagato gateway returned HTTP ${pingRes.status}. Check NAGATO_BASE_URL and NAGATO_APP_KEY.`
        );
      }
    } catch (err) {
      ok = false;
      message = err instanceof Error ? `Nagato ping failed: ${err.message}` : 'Nagato ping failed.';
    }
  }

  return {
    ok,
    seedDemoData,
    paymentMode: cfg.paymentMode,
    whatsappMode: cfg.whatsappMode,
    nagatoConfigured: cfg.nagatoConfigured,
    nagatoBaseUrlMasked: maskUrl(cfg.nagatoBaseUrl),
    nagatoAppIdConfigured: Boolean(cfg.nagatoAppId),
    nagatoBusinessIdConfigured: Boolean(cfg.nagatoBusinessId),
    nagatoBusinessIdMatched,
    nagatoWebhookSecretConfigured: Boolean(cfg.nagatoWebhookSecret),
    nagatoApplication,
    nagatoBusinessName,
    nagatoBusinessId,
    nagatoCapabilities,
    nagatoHasMpesa,
    nagatoSetupChannelId,
    nagatoWallet,
    whatsappQueueSummary,
    platformBillingChannelConfigured,
    platformBillingChannelId: effectivePlatformChannelId || nagatoSetupChannelId || undefined,
    platformBillingShortCode: storedBilling?.shortCode || undefined,
    payheroConfigured: cfg.payheroConfigured,
    whatsappConfigured: cfg.whatsappConfigured,
    webhookPath: '/api/v1/webhooks/nagato',
    checkedAtMs: Date.now(),
    message,
  };
}

/**
 * Registers / reuses an organization's Till, Paybill, or Bank destination in Nagato
 * via POST /api/v1/gateway/payhero/channels (idempotent per org).
 */
export async function autoRegisterPayHeroChannel(
  org: Organization,
  destination: PaymentDestination
): Promise<{
  channelId: number;
  status: 'registered' | 'verified';
  mode: IntegrationMode;
  message: string;
}> {
  const cfg = getIntegrationConfig();

  if (cfg.paymentMode === 'nagato') {
    const numericShortCode = Number(String(destination.shortCode || '').replace(/\D/g, ''));
    if (!Number.isInteger(numericShortCode) || numericShortCode <= 0) {
      throw new Error('Till, Paybill, or Bank short code must be numeric to register with Nagato.');
    }

    const res = await fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/payhero/channels`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Nagato-App-Key': cfg.nagatoAppKey,
      },
      body: JSON.stringify({
        external_entity_id: org.id,
        channel_type: destination.type,
        short_code: numericShortCode,
        account_number:
          (destination.type === 'paybill' || destination.type === 'bank') && destination.accountNumber
            ? destination.accountNumber
            : undefined,
        description: `FundTracka: ${org.name} (${destination.accountName})`,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.status === 404) {
      return {
        channelId: destination.payheroChannelId || 0,
        status: 'verified',
        mode: 'nagato',
        message: `Connected ${destination.shortCode} (using Nagato application channel routing).`,
      };
    }
    if (!res.ok) {
      throw new Error(
        String(data.error || `Nagato channel registration failed (${res.status})`)
      );
    }

    const channelId = Number(data.channel_id || destination.payheroChannelId || 0);
    const reused = Boolean(data.reused);
    return {
      channelId,
      status: 'registered',
      mode: 'nagato',
      message: `PayHero channel #${channelId || 'mapped'} ${reused ? 'reused' : 'registered'} in Nagato for ${destination.shortCode}.`,
    };
  }

  // Deterministic preview channel ID in sandbox mode
  const hashNum = parseInt(
    crypto.createHash('sha256').update(`${org.slug}:${destination.shortCode}`).digest('hex').slice(0, 4),
    16
  );
  const channelId = 1200 + (hashNum % 7800);
  return {
    channelId,
    status: 'verified',
    mode: 'sandbox',
    message: `Direct settlement channel #${channelId} connected to ${destination.type.toUpperCase()} ${destination.shortCode}.`,
  };
}

export async function registerPlatformBillingChannel(input: {
  channelType: PlatformBillingChannel['channelType'];
  shortCode: string;
  accountNumber?: string;
  accountName: string;
  payheroChannelId?: number;
}): Promise<{ channel: PlatformBillingChannel; message: string }> {
  const cfg = getIntegrationConfig();
  const manualChannelId =
    input.payheroChannelId && Number.isInteger(input.payheroChannelId) && input.payheroChannelId > 0
      ? input.payheroChannelId
      : cfg.platformChannelId;
  const cleanShortCode = input.shortCode.trim();
  const cleanAccountName = input.accountName.trim() || 'FundTracka Platform';
  const cleanAccountNum = input.accountNumber?.trim() || undefined;

  if (cfg.paymentMode === 'nagato' && cleanShortCode) {
    const numericShortCode = Number(cleanShortCode.replace(/\D/g, ''));
    if (!Number.isInteger(numericShortCode) || numericShortCode <= 0) {
      throw new Error('Platform Till, Paybill, or Bank short code must be numeric.');
    }
    try {
      const res = await fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/payhero/channels`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Nagato-App-Key': cfg.nagatoAppKey,
        },
        body: JSON.stringify({
          external_entity_id: 'fundtracka-platform',
          channel_type: input.channelType,
          short_code: numericShortCode,
          account_number:
            (input.channelType === 'paybill' || input.channelType === 'bank') && cleanAccountNum
              ? cleanAccountNum
              : undefined,
          description: `FundTracka Platform Billing (${cleanAccountName})`,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok) {
        const regId = Number(data.channel_id || manualChannelId || 0) || undefined;
        return {
          channel: {
            channelType: input.channelType,
            shortCode: cleanShortCode,
            accountNumber: cleanAccountNum,
            accountName: cleanAccountName,
            payheroChannelId: regId,
            channelStatus: 'registered',
          },
          message: `Platform billing channel #${regId || 'mapped'} registered in Nagato for org wallet top-ups & plans.`,
        };
      }
      if (res.status !== 404) {
        throw new Error(String(data.error || `Nagato channel registration returned HTTP ${res.status}`));
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes('404')) {
        throw err;
      }
    }
  }

  return {
    channel: {
      channelType: input.channelType,
      shortCode: cleanShortCode,
      accountNumber: cleanAccountNum,
      accountName: cleanAccountName,
      payheroChannelId: manualChannelId,
      channelStatus: manualChannelId || cleanShortCode ? 'configured' : 'unconfigured',
    },
    message: manualChannelId
      ? `Saved Platform PayHero Channel ID #${manualChannelId}. Make sure your FundTracka app in Nagato uses this Channel ID as its override.`
      : 'Platform billing account saved. Add your PayHero Channel ID (or set FUNDTRACKA_PLATFORM_CHANNEL_ID in .env) so org charges settle into your account.',
  };
}

export async function dispatchStkPush(params: {
  org: Organization;
  tx: Transaction;
  platformBillingChannel?: PlatformBillingChannel;
}): Promise<{
  ok: boolean;
  mode: IntegrationMode;
  reference: string;
  nagatoReference?: string;
  ambiguous?: boolean;
  message: string;
}> {
  const { org, tx, platformBillingChannel } = params;
  const cfg = getIntegrationConfig();

  if (cfg.paymentMode === 'nagato') {
    const wholeKes = Math.round(tx.grossAmountKes);
    if (!Number.isInteger(wholeKes) || wholeKes < 1) {
      throw new Error('Payment amount must be a whole integer KES value (minimum KES 1).');
    }

    const isWalletTopup = tx.kind === 'wallet_topup';
    const isPlanPayment = tx.kind === 'plan_payment';
    const isPlatformCharge = isWalletTopup || isPlanPayment;
    const platformChannelId = cfg.platformChannelId || platformBillingChannel?.payheroChannelId;
    const callbackUrl = buildNagatoCallbackUrl(cfg.appUrl);

    const metadata: Record<string, unknown> = isPlatformCharge
      ? {
          wallet_topup_org_id: org.id,
          org_slug: org.slug,
          transaction_id: tx.id,
          purpose: isPlanPayment ? 'plan_subscription' : 'service_wallet_topup',
          ...(tx.planTypePaid ? { plan_type: tx.planTypePaid } : {}),
          ...(platformChannelId ? { channel_id: platformChannelId, platform_channel_id: platformChannelId } : {}),
          ...(platformBillingChannel?.channelStatus === 'registered'
            ? { org_id: 'fundtracka-platform' }
            : {}),
        }
      : {
          org_id: org.id,
          org_slug: org.slug,
          campaign_id: tx.campaignId,
          campaign_title: tx.campaignTitle,
          transaction_id: tx.id,
          unit_ref: tx.unitRef,
        };

    const res = await fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/payments/initiate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Nagato-App-Key': cfg.nagatoAppKey,
      },
      body: JSON.stringify({
        amount: wholeKes,
        phone_number: tx.payerPhone,
        external_reference: tx.reference,
        customer_name: tx.payerName,
        idempotency_key: `pay-${tx.reference}-1`,
        ...(callbackUrl ? { callback_url: callbackUrl } : {}),
        metadata,
      }),
      signal: AbortSignal.timeout(18000),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      if (res.status === 402) {
        const err = new Error(
          String(
            data.error ||
              'Gateway wallet balance is low — please top up via admin before sending another M-Pesa prompt.'
          )
        ) as Error & { statusCode?: number };
        err.statusCode = 402;
        throw err;
      }
      if (res.status === 429) {
        const err = new Error(
          'Too many M-Pesa prompts for this phone or channel right now. Please wait a minute.'
        ) as Error & { statusCode?: number };
        err.statusCode = 429;
        throw err;
      }
      if (res.status === 503) {
        const err = new Error(
          'Live M-Pesa gateway is not configured on Nagato yet. Try again shortly.'
        ) as Error & { statusCode?: number };
        err.statusCode = 503;
        throw err;
      }
      throw new Error(String(data.error || `Nagato payment error (${res.status})`));
    }

    const txObj =
      data.transaction && typeof data.transaction === 'object'
        ? (data.transaction as Record<string, unknown>)
        : data;
    const nagatoReference =
      typeof txObj.nagato_reference === 'string' && txObj.nagato_reference
        ? txObj.nagato_reference
        : undefined;
    const ambiguous = Boolean(data.ambiguous || txObj.status === 'PENDING');

    return {
      ok: true,
      mode: 'nagato',
      reference: tx.reference,
      nagatoReference,
      ambiguous,
      message: isPlanPayment
        ? 'M-Pesa STK prompt sent. Enter your PIN on your phone—your FundTracka plan will activate automatically once confirmed.'
        : isWalletTopup
        ? 'M-Pesa STK prompt sent. Confirm PIN on your phone—your Service Wallet will credit automatically once verified.'
        : ambiguous
        ? `M-Pesa prompt dispatched (pending verification). Enter your PIN on your phone; confirming automatically...`
        : `M-Pesa STK prompt sent. Funds settle directly to ${org.destination.shortCode}.`,
    };
  }

  return {
    ok: true,
    mode: 'sandbox',
    reference: tx.reference,
    message: `Demo M-Pesa prompt ready for ${org.name} (${org.destination.type.toUpperCase()} ${org.destination.shortCode}). Tap Confirm Payment to simulate receipt.`,
  };
}

export async function queryNagatoPaymentStatus(reference: string): Promise<{
  status: 'QUEUED' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED';
  nagatoReference?: string;
  providerReference?: string;
  verifiedAt?: string;
} | null> {
  const cfg = getIntegrationConfig();
  if (!cfg.nagatoConfigured || !reference) return null;

  try {
    const res = await fetch(
      `${cfg.nagatoBaseUrl}/api/v1/gateway/payments/${encodeURIComponent(reference)}`,
      {
        headers: {
          'X-Nagato-App-Key': cfg.nagatoAppKey,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const txObj =
      data.transaction && typeof data.transaction === 'object'
        ? (data.transaction as Record<string, unknown>)
        : data;
    const rawStatus = String(txObj.status || '').toUpperCase();
    if (
      rawStatus !== 'QUEUED' &&
      rawStatus !== 'PENDING' &&
      rawStatus !== 'SUCCESS' &&
      rawStatus !== 'FAILED' &&
      rawStatus !== 'CANCELLED'
    ) {
      return null;
    }
    return {
      status: rawStatus,
      nagatoReference:
        typeof txObj.nagato_reference === 'string' ? txObj.nagato_reference : undefined,
      providerReference:
        typeof txObj.provider_reference === 'string' && txObj.provider_reference
          ? txObj.provider_reference
          : typeof txObj.mpesa_receipt === 'string'
          ? txObj.mpesa_receipt
          : undefined,
      verifiedAt: typeof txObj.verified_at === 'string' ? txObj.verified_at : undefined,
    };
  } catch {
    return null;
  }
}

export async function dispatchWhatsAppReceipt(params: {
  org: Organization;
  tx: Transaction;
  tickets?: EventTicket[];
}): Promise<{ ok: boolean; status: 'sent' | 'sandbox' | 'failed'; messageText: string; detail: string }> {
  const { org, tx, tickets } = params;
  const cfg = getIntegrationConfig();

  let messageText = (
    org.whatsappTemplate ||
    'Hello {name}, thank you for your verified payment of KES {amount} to {org} ({campaign}). M-Pesa Ref: {receipt}. Funds settled directly to {destination}.'
  )
    .replaceAll('{name}', tx.payerName || 'Supporter')
    .replaceAll('{amount}', tx.grossAmountKes.toLocaleString('en-KE'))
    .replaceAll('{org}', org.name)
    .replaceAll('{campaign}', tx.campaignTitle)
    .replaceAll('{receipt}', tx.mpesaReceipt || tx.reference)
    .replaceAll('{destination}', `${org.destination.type.toUpperCase()} ${org.destination.shortCode}`);

  if (tickets && tickets.length > 0) {
    const codes = tickets.map((t) => t.shortCode).join(', ');
    messageText += ` | Gate Pass: ${codes} (single-use QR receipt — scan once at check-in).`;
  }

  if (tx.isProductOrder) {
    const itemList =
      tx.orderItems && tx.orderItems.length > 0
        ? tx.orderItems.map((i) => `${i.quantity}x ${i.title}`).join(', ')
        : tx.campaignTitle;
    const modeLabel =
      tx.fulfillmentMode === 'delivery' ? 'Delivery' : 'Store Pickup';
    const destDetails =
      tx.fulfillmentMode === 'delivery'
        ? [
            tx.deliveryAddress ? `Address: ${tx.deliveryAddress}` : '',
            typeof tx.deliveryLat === 'number' &&
            typeof tx.deliveryLng === 'number' &&
            Number.isFinite(tx.deliveryLat) &&
            Number.isFinite(tx.deliveryLng)
              ? `GPS pin: https://www.google.com/maps/search/?api=1&query=${tx.deliveryLat.toFixed(6)},${tx.deliveryLng.toFixed(6)}`
              : '',
            tx.deliveryNotes ? `Note: ${tx.deliveryNotes}` : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : org.storePickupAddress
        ? `Pickup at: ${org.storePickupAddress}`
        : '';
    messageText += ` | Items: ${itemList} | ${modeLabel}${destDetails ? ` (${destDetails})` : ''}`;
  }

  messageText = messageText.slice(0, 4096);

  try {
    if (cfg.whatsappMode === 'nagato') {
      const res = await fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/whatsapp/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Nagato-App-Key': cfg.nagatoAppKey,
        },
        body: JSON.stringify({
          to: tx.payerPhone,
          text: messageText,
          urgent: true,
          idempotency_key: `ft-wa-${tx.id}`,
        }),
        signal: AbortSignal.timeout(12000),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        return {
          ok: false,
          status: 'failed',
          messageText,
          detail: String(data.error || `Nagato WhatsApp HTTP ${res.status}`),
        };
      }
      if (data.suppressed) {
        return {
          ok: true,
          status: 'sent',
          messageText,
          detail: 'WhatsApp skipped (recipient opted out or suppressed by Nagato policy).',
        };
      }
      const pos = typeof data.queue_position === 'number' ? ` (queue #${data.queue_position})` : '';
      return {
        ok: true,
        status: 'sent',
        messageText,
        detail: `Queued safely in Nagato WhatsApp queue${pos}.`,
      };
    }

    return {
      ok: true,
      status: 'sandbox',
      messageText,
      detail: 'WhatsApp preview receipt logged (configure Nagato env keys for live sending).',
    };
  } catch (err) {
    return {
      ok: false,
      status: 'failed',
      messageText,
      detail: err instanceof Error ? err.message : 'WhatsApp delivery error',
    };
  }
}

export async function dispatchPlatformWhatsApp(params: {
  recipientPhone: string;
  messageText: string;
  idempotencyKey: string;
}): Promise<{ ok: boolean; status: 'sent' | 'sandbox' | 'failed'; detail: string }> {
  const cfg = getIntegrationConfig();
  const cleanText = String(params.messageText || '').trim().slice(0, 4096);
  const cleanPhone = String(params.recipientPhone || '').trim();
  if (!cleanPhone || !cleanText) {
    return { ok: false, status: 'failed', detail: 'Missing phone or message text.' };
  }
  try {
    if (cfg.whatsappMode === 'nagato') {
      const res = await fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/whatsapp/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Nagato-App-Key': cfg.nagatoAppKey,
        },
        body: JSON.stringify({
          to: cleanPhone,
          text: cleanText,
          urgent: true,
          idempotency_key: params.idempotencyKey.slice(0, 120),
        }),
        signal: AbortSignal.timeout(12000),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        return {
          ok: false,
          status: 'failed',
          detail: String(data.error || `Nagato WhatsApp HTTP ${res.status}`),
        };
      }
      return {
        ok: true,
        status: 'sent',
        detail: data.suppressed
          ? 'Skipped (recipient opted out).'
          : 'Queued via Nagato WhatsApp.',
      };
    }
    return {
      ok: true,
      status: 'sandbox',
      detail: 'Logged locally (configure Nagato env keys for live WhatsApp delivery).',
    };
  } catch (err) {
    return {
      ok: false,
      status: 'failed',
      detail: err instanceof Error ? err.message : 'WhatsApp delivery error',
    };
  }
}

export async function syncTransactionToNagato(org: Organization, tx: Transaction): Promise<void> {
  const cfg = getIntegrationConfig();
  if (!cfg.nagatoConfigured || tx.status !== 'paid') return;
  try {
    await fetch(`${cfg.nagatoBaseUrl}/api/v1/gateway/ingest/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Nagato-App-Key': cfg.nagatoAppKey,
      },
      body: JSON.stringify({
        idempotency_key: `ft-tx-paid-${tx.id}`,
        customers: [
          {
            external_id: `${org.slug}:${tx.payerPhone}`,
            name: tx.payerName,
            phone: tx.payerPhone,
          },
        ],
        transactions: [
          {
            external_id: tx.reference,
            amount: tx.grossAmountKes,
            status: 'SUCCESS',
            provider_reference: tx.mpesaReceipt || tx.reference,
            customer_external_id: `${org.slug}:${tx.payerPhone}`,
            channel: org.destination.type,
            description: `${org.name} — ${tx.campaignTitle}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // Non-blocking CRM sync
  }
}

export function safeCompareHex(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (!cleanA || !cleanB || cleanA.length !== cleanB.length) return false;
  const bufA = Buffer.from(cleanA, 'utf8');
  const bufB = Buffer.from(cleanB, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Nagato outbound webhook HMAC-SHA256 signature.
 * Supports both the current raw-body contract (`X-Nagato-Signature: sha256=<hex>` over rawBody)
 * and the legacy timestamped format (`${timestamp}.${rawBody}` with 5-minute replay window).
 */
export function verifyNagatoWebhookSignature(
  rawBody: Buffer | undefined,
  headers: Record<string, string | string[] | undefined>
): { ok: true } | { ok: false; status: number; error: string } {
  const { nagatoWebhookSecret } = getIntegrationConfig();
  if (!nagatoWebhookSecret) {
    return {
      ok: false,
      status: 503,
      error: 'NAGATO_WEBHOOK_SECRET is not configured on the server.',
    };
  }
  if (!rawBody || rawBody.length === 0) {
    return { ok: false, status: 401, error: 'Missing raw webhook payload.' };
  }

  const pickHeader = (names: string[]): string => {
    for (const n of names) {
      const val = headers[n];
      if (typeof val === 'string' && val.trim()) return val.trim();
      if (Array.isArray(val) && val[0]?.trim()) return val[0].trim();
    }
    return '';
  };

  const rawSig = pickHeader(['x-nagato-signature', 'x-webhook-signature', 'x-signature']);
  const rawTs = pickHeader(['x-nagato-timestamp', 'x-webhook-timestamp', 'x-timestamp']);

  if (!rawSig) {
    return { ok: false, status: 401, error: 'Missing webhook signature header.' };
  }

  const cleanSig = rawSig.replace(/^sha256=/i, '').replace(/^v1=/i, '').trim();

  // Current Nagato contract: HMAC-SHA256(secret, rawBody) with no timestamp header required
  if (!rawTs) {
    const expectedRaw = crypto
      .createHmac('sha256', nagatoWebhookSecret)
      .update(rawBody)
      .digest('hex');
    if (safeCompareHex(cleanSig, expectedRaw)) {
      return { ok: true };
    }
    return { ok: false, status: 401, error: 'Invalid Nagato webhook signature.' };
  }

  // Legacy timestamped Nagato webhooks: enforce 5-minute replay window
  const numericTs = Number(rawTs);
  if (!Number.isFinite(numericTs)) {
    return { ok: false, status: 401, error: 'Invalid webhook timestamp.' };
  }
  const tsMs = numericTs < 1e12 ? numericTs * 1000 : numericTs;
  const ageMs = Math.abs(Date.now() - tsMs);
  if (ageMs > 5 * 60 * 1000) {
    return { ok: false, status: 401, error: 'Webhook timestamp expired (> 5 minutes).' };
  }

  const rawStr = rawBody.toString('utf8');
  const expectedPrimary = crypto
    .createHmac('sha256', nagatoWebhookSecret)
    .update(`${rawTs}.${rawStr}`)
    .digest('hex');
  if (safeCompareHex(cleanSig, expectedPrimary)) {
    return { ok: true };
  }

  const expectedAlt = crypto
    .createHmac('sha256', nagatoWebhookSecret)
    .update(`${rawStr}${rawTs}`)
    .digest('hex');
  if (safeCompareHex(cleanSig, expectedAlt)) {
    return { ok: true };
  }

  const expectedRaw = crypto
    .createHmac('sha256', nagatoWebhookSecret)
    .update(rawBody)
    .digest('hex');
  if (safeCompareHex(cleanSig, expectedRaw)) {
    return { ok: true };
  }

  return { ok: false, status: 401, error: 'Invalid Nagato webhook signature.' };
}
