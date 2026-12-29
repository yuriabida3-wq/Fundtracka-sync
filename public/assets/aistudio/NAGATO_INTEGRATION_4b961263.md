# NAGATO INTEGRATION — ONE-PROMPT CONTRACT FOR AI BUILDERS

You are building an app that connects to **Nagato** for M-Pesa payments,
WhatsApp, and automatic Till/Paybill setup. Nagato is the middleman — your
app NEVER calls Safaricom, PayHero, or the wizard host directly. Nagato is
the only payment path.

────────────────────────────────────────────────────────────────────────
ARCHITECTURE
────────────────────────────────────────────────────────────────────────

  ┌──────────┐   X-Nagato-App-Key   ┌──────────┐   Daraja/STK   ┌──────────┐
  │ Your App │ ───────────────────► │  Nagato  │ ─────────────► │ M-Pesa   │
  │ (server) │ ◄─────────────────── │ :4100    │ ◄───────────── │ callback │
  └────┬─────┘   webhook callback   └────┬─────┘                └──────────┘
       │                                 │
       │ user clicks "Set up Till"       │ signed ticket
       ▼                                 │
  ┌──────────────┐   POST setup/complete  │
  │ Orchestrator │ ───────────────────────┘
  │ (wizard host)│  (verifies HMAC + ticket, then writes mapping to Nagato)
  └──────────────┘

Components:
- Your app        → server-side only, holds NAGATO_APP_KEY
- Nagato :4100    → gateway (app-facing) + dashboard (browser, JWT) + worker
- Orchestrator    → pay.fundtracka.store wizard (behind nginx, no public /api)
- Postgres        → app_wallets, app_wallet_ledger, payhero_channel_mappings,
                    setup_ticket_nonces, transactions, applications, ...

Two auth styles on Nagato:
- X-Nagato-App-Key  → /api/v1/gateway/*   (your app calls this)
- Bearer JWT        → /api/v1/*           (Nagato dashboard UI only — never your app)

────────────────────────────────────────────────────────────────────────
ENV FOR YOUR APP (server only, never in browser bundles)
────────────────────────────────────────────────────────────────────────

  NAGATO_BASE_URL=http://nagato:4100
  NAGATO_APP_ID=<uuid>
  NAGATO_APP_KEY=ngt_<random>
  NAGATO_BUSINESS_ID=<uuid>
  NAGATO_WEBHOOK_SECRET=whsec_<random>

Rule: app key is a SECRET. If your app is pure frontend, add a tiny server
proxy route for every Nagato call. Grep your bundle for "ngt_" at the end.

────────────────────────────────────────────────────────────────────────
ENDPOINTS YOUR APP CALLS  (all need X-Nagato-App-Key header)
────────────────────────────────────────────────────────────────────────

PAYMENTS
  POST /api/v1/gateway/payments/initiate
    body: { amount, phone_number, idempotency_key, external_reference?,
            customer_name?, callback_url?, amount_in_minor_units?,
            metadata? }
    → 202 { ok, deduplicated, transaction_id, nagato_reference,
            status: "QUEUED", amount_minor, currency }
    Rules: amount is WHOLE KES (>=1). idempotency_key MANDATORY and unique
    per logical payment. Retry with SAME key = safe, NEW key = double charge.
    402 = wallet low (do not auto-retry — tell user "top up via admin").

  GET /api/v1/gateway/payments/:reference
    → { status, ... }  (fallback if callback missed)

SETUP WIZARD (auto-bind a Till/Paybill to this app)
  GET  /api/v1/gateway/setup/status
    → { has_mpesa: bool, channel_id: number|null, wizard_url: string }
    Show "Set up Till/Paybill" button ONLY when has_mpesa === false.

  POST /api/v1/gateway/setup/start
    body: {}
    → { ticket: "<b64>.<hmac>", expires_at: ISO8601,
        wizard_url: "https://pay.fundtracka.store/?ticket=<ticket>" }
    Your server returns wizard_url to the browser → browser navigates there.
    Do NOT build the URL yourself, do NOT sign anything — Nagato does it.
    After wizard finishes, next setup/status call returns has_mpesa:true.

  POST /api/v1/gateway/setup/complete  ← orchestrator calls this, NOT you.

WALLET (automatic — no config needed on your side)
  GET /api/v1/gateway/wallet/balance
    → { wallet_enabled, balance_minor, fee_flat_minor,
        fee_percent_bps, min_balance_minor }
    Optional: show balance in your admin UI.

  Enforcement is automatic inside payments/initiate when wallet_enabled:
  - Fee held (FOR UPDATE) on initiate: fee_flat + amount*percent/10000
  - If balance - fee < min_balance → 402, NO STK sent
  - Callback FAILED/CANCELLED → fee auto-refunded
  - Callback SUCCESS → fee kept
  Your app's ONLY job: handle 402 responses gracefully.

WHATSAPP
  POST /api/v1/gateway/whatsapp/send
    body: { to: "2547XXXXXXXX", text, idempotency_key }
    → 200 { ok, ... }  Nagato handles pacing/caps/opt-outs/dedup.

INGEST / CONTEXT
  GET  /api/v1/gateway/ping            → health / key check
  GET  /api/v1/gateway/context         → app + business config
  POST /api/v1/gateway/ingest/events   → push app events into Nagato
  POST /api/v1/gateway/payhero/channels → register a channel mapping manually

────────────────────────────────────────────────────────────────────────
WEBHOOKS NAGATO SENDS TO YOUR APP
────────────────────────────────────────────────────────────────────────

POST <callback_url>  (or app.webhook_url configured in Nagato)
Headers: X-Nagato-Signature: sha256=<hex>, Content-Type: application/json

Body: {
  event: "payment.succeeded" | "payment.failed" | "payment.cancelled",
  reference: "NGT_...",           // nagato_reference
  external_reference: "ORD-...",  // yours
  status: "SUCCESS" | "FAILED" | "CANCELLED",
  provider_reference: "SK4X9...", // M-Pesa receipt
  amount_minor, currency,
  phone_number, transaction_id
}

VERIFY (mandatory):
  const provided = req.headers['x-nagato-signature'].replace(/^sha256=/,'');
  const expected = crypto.createHmac('sha256', process.env.NAGATO_WEBHOOK_SECRET)
    .update(rawBody).digest('hex');
  if (provided !== expected) return res.status(401).end();

DEDUPE by transaction_id before acting. Nagato retries on failure.

────────────────────────────────────────────────────────────────────────
WHAT YOUR APP MUST IMPLEMENT — CHECKLIST
────────────────────────────────────────────────────────────────────────

[ ] .env with all 5 NAGATO_* vars, server-side only
[ ] POST /my/pay → forwards to Nagato payments/initiate with fresh
    idempotency_key (format: "order-<id>-attempt-<n>")
[ ] Webhook receiver at callback_url: verify sig + dedupe + update order
[ ] Handle 402 from initiate: show "wallet low, contact admin", no retry
[ ] Admin UI: "Set up Till/Paybill" button visible only when
    setup/status has_mpesa === false → server route → setup/start →
    window.location = wizard_url
[ ] After wizard: re-poll setup/status to hide the button
[ ] Optional: wallet balance display via /gateway/wallet/balance

────────────────────────────────────────────────────────────────────────
DO NOT
────────────────────────────────────────────────────────────────────────

✗ Call Safaricom, PayHero, pay.fundtracka.store directly for payment logic
✗ Put NAGATO_APP_KEY in NEXT_PUBLIC_* / VITE_* / any browser bundle
✗ Retry payments/initiate with a NEW idempotency_key for the same logical pay
✗ Skip X-Nagato-Signature verification on callbacks
✗ Process callbacks without dedup by transaction_id
✗ Build your own wallet/fee system — Nagato wallet is authoritative
✗ Write to Nagato's Postgres — only orchestrator's setup/complete does that
✗ Try to sign setup tickets yourself — Nagato + orchestrator own that secret

────────────────────────────────────────────────────────────────────────
UNITS & CONVENTIONS
────────────────────────────────────────────────────────────────────────

  Amounts (wallet, fees, balances): MINOR units (KES cents). 500 = KES 5.
  Payments amount: WHOLE KES unless amount_in_minor_units: true.
  Minimum payment: KES 1.
  Timestamps: UTC ISO-8601.
  Gateway API: v1 stable.

────────────────────────────────────────────────────────────────────────
FILE MAPS FOR DEBUGGING
────────────────────────────────────────────────────────────────────────

Nagato
  server/routes/gateway.ts        app-facing routes (setup/start, payments/initiate, ...)
  server/routes/dashboard.ts      admin UI routes (wallet, applications, ...)
  server/auth.ts                  requireAppAuth (X-Nagato-App-Key)
  server/services/payhero.ts      STK push + callback verify
  server/services/wallet.ts       fee hold/confirm/refund
  server/utils.ts                 signSetupTicket / verifySetupTicket
  db/schema.sql                   all tables
  src/components/WalletView.tsx   wallet dashboard UI

Orchestrator
  server.ts                       /api/setup/channels + verify/confirm
  src/components/SetupWizard.tsx  wizard UI (reads ?ticket=)
  server/security/auth.ts         verifySetupTicket (mirrors Nagato)
  server/nagato/client.ts         completeChannelSetup → calls Nagato

────────────────────────────────────────────────────────────────────────
END — any AI with this doc can wire an app to Nagato without further context.
