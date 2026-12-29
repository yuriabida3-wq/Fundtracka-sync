# NAGATO PLATFORM INTEGRATION GUIDE

Version: 1.0 · Commit: 4c3f1b5 · Branch: feat/payhero-enforcement
Base URL (host):      http://127.0.0.1:4100
Base URL (container): http://nagato:4100
Doc date: 2026-12-27

Use Nagato as your central hub for: PayHero payments, WhatsApp sending,
cross-app event ingestion, and per-business tenant isolation.
Your website keeps its own backend + database. Nagato mirrors what you send.

============================================================
1. QUICK START (5 minutes)
============================================================

1. In Nagato dashboard → Applications → your app → "New API Key".
   Copy the key (starts with ngt_). Nagato only stores its hash.
2. Save these three values in your app's env:
      NAGATO_BASE_URL   = http://nagato:4100   (or http://127.0.0.1:4100 from host)
      NAGATO_APP_KEY    = ngt_...
      NAGATO_BUSINESS_ID = <uuid>              (visible in dashboard)
3. Verify connection:
      curl -H "X-Nagato-App-Key: $NAGATO_APP_KEY" \
           $NAGATO_BASE_URL/api/v1/gateway/ping
   Expected: 200 {"ok":true,"application":"your-slug",...}
4. That's it. You can now call any endpoint in §3.

============================================================
2. AUTHENTICATION
============================================================

All /api/v1/gateway/* endpoints require the app key.

Send it ONE of these two ways:

    X-Nagato-App-Key: ngt_...
    Authorization: Bearer ngt_...

Auth failure meanings:
    401  missing or invalid key
    403  business is not active
    403  application is paused / error / disconnected
    403  insufficient dashboard role (for dashboard endpoints only)

Never log the key. Never expose it in frontend code.

============================================================
3. ENDPOINTS (gateway)
============================================================

3.1  GET  /api/v1/health                        no auth
3.2  GET  /api/v1/gateway/ping                  auth
3.3  GET  /api/v1/gateway/context               auth
3.4  POST /api/v1/gateway/payments/initiate     auth  [MONEY]
3.5  GET  /api/v1/gateway/payments/:reference   auth
3.6  POST /api/v1/gateway/payhero/channels      auth
3.7  POST /api/v1/gateway/ingest/events         auth
3.8  POST /api/v1/gateway/whatsapp/send         auth
3.9  GET  /api/v1/gateway/whatsapp/queue        auth

Only 3.4 can move money. Everything else is read-only, ingestion, or queueing.

------------------------------------------------------------
3.1  GET /api/v1/health  (no auth, for monitoring)
------------------------------------------------------------
    curl http://127.0.0.1:4100/api/v1/health

    200 {
      "status": "ok",
      "service": "nagato",
      "version": "1.0.0",
      "database": "connected",
      "worker_enabled": true,
      "timestamp": "..."
    }

Use for: uptime checks, "is Nagato alive" dashboards.

------------------------------------------------------------
3.2  GET /api/v1/gateway/ping
------------------------------------------------------------
Cheapest way to verify your key works. No DB write.

    200 {
      "ok": true,
      "application": "your-app-slug",
      "business_id": "uuid",
      "server_time": "2026-12-27T10:00:00.000Z"
    }

Use for: startup self-check, "connect to Nagato" wizard.

------------------------------------------------------------
3.3  GET /api/v1/gateway/context
------------------------------------------------------------
Returns your business info + app capabilities + WhatsApp queue stats.

    200 {
      "ok": true,
      "business": {
        "id": "uuid",
        "slug": "your-business",
        "name": "Your Business Ltd",
        "default_currency": "KES",
        "default_payhero_channel_id": 123,
        "default_waha_session": "default"
      },
      "application": {
        "id": "uuid",
        "slug": "your-app-slug",
        "name": "Your App",
        "capabilities": ["customers","sales","orders","transactions","payments","whatsapp"]
      },
      "whatsapp_queue": { ... }
    }

Use for: dashboard header info, capability gating.

------------------------------------------------------------
3.4  POST /api/v1/gateway/payments/initiate  [MOVES MONEY]
------------------------------------------------------------
Sends a PayHero M-Pesa STK Push on your behalf.
This is the ONLY endpoint that triggers an STK.

REQUEST:
    {
      "amount": 100,                  // REQUIRED. number or numeric string.
      "amount_in_minor_units": false, // optional (default false)
      "phone_number": "0712345678",   // REQUIRED. 07/01/254 + 9 digits
      "external_reference": "ORD-123",// optional (max 120)
      "customer_name": "Jane Doe",    // optional (max 120)
      "idempotency_key": "pay-ORD-123-1",   // REQUIRED (3-160 chars)
      "callback_url": "https://your.app/hook", // optional; default is your app's webhook_url
      "metadata": { "order_id": "..." }        // optional
    }

RESPONSE:
    202  new payment accepted
    200  deduplicated (same idempotency_key already seen for this app)
    400  validation error
    429  abuse guard or rate limit
    503  PayHero credentials not configured for this business

    Body (202):
    {
      "ok": true,
      "deduplicated": false,
      "transaction": {
        "id": "uuid",
        "nagato_reference": "NGT-...",
        "status": "QUEUED",
        "amount_minor": 10000,
        "phone_number": "254712345678",
        "created_at": "..."
      }
    }

    Body (200 deduplicated): same shape but "deduplicated": true.

    Body (202 ambiguous outcome — see §4.4):
    {
      "ok": true,
      "deduplicated": false,
      "ambiguous": true,
      "transaction": { "status": "PENDING", ... }
    }

CRITICAL RULES:
    - QUEUED means "request accepted". Money has NOT moved.
    - Only verification (worker) sets SUCCESS/FAILED/CANCELLED.
    - Repeating the same idempotency_key returns 200 + same transaction.
    - On 202 ambiguous, DO NOT retry with a new key. Poll status.
    - amount must be WHOLE KES (§3.4.1).

3.4.1 AMOUNT RULES
    PayHero requires integer KES. Nagato enforces at the boundary.

    amount (amount_in_minor_units false/unset):
        100      -> OK  (KES 100)
        100.00   -> OK  (KES 100)
        100.50   -> 400 (fractional KES rejected)
        100.001  -> 400
        0.99     -> 400 (min KES 1)
        -5       -> 400

    amount (amount_in_minor_units: true):
        10000    -> OK  (KES 100)
        10050    -> 400 (KES 100.50)
        50       -> 400 (below KES 1)

    Recommendation: use plain whole KES numbers, omit amount_in_minor_units.

------------------------------------------------------------
3.5  GET /api/v1/gateway/payments/:reference
------------------------------------------------------------
Read a transaction by any of:
    - Nagato reference (NGT-...)
    - Your external_reference (ORD-123)
    - Transaction UUID

Scoped to your app + business. Cannot see other apps' transactions.

    200 {
      "ok": true,
      "transaction": {
        "id": "uuid",
        "nagato_reference": "NGT-...",
        "origin_external_reference": "ORD-123",
        "status": "SUCCESS",
        "verified_at": "2026-12-27T10:01:23.000Z",
        "amount_minor": 10000,
        "raw_metadata": { "order_id": "..." }
      }
    }

POLLING GUIDANCE:
    - After 202 initiate: poll every 3-5s for up to 60s.
    - After that, rely on the outbound webhook (§7).
    - Do NOT poll in a tight loop. Nagato rate-limits.

------------------------------------------------------------
3.6  POST /api/v1/gateway/payhero/channels
------------------------------------------------------------
Map an external entity ID (e.g. sub-account, branch) to a PayHero channel.
Idempotent per (application_id, external_entity_id). Repeated calls return
the existing mapping (reused: true) instead of creating a new channel at
PayHero.

REQUEST:
    {
      "external_entity_id": "org-42",
      "channel_type": "till",        // till | paybill | bank
      "short_code": 123456,
      "account_number": "optional",  // paybill/bank only
      "description": "Org 42 till"
    }

RESPONSE:
    200 or 201 { "ok": true, "channel_id": 12345, "reused": false }

Use for: multi-tenant SaaS where each customer has its own till/paybill.

IMPORTANT: If external_entity_id is given at payment initiate (via
metadata.org_id) and NO mapping exists, Nagato fails fast with 400
instead of sending money to the wrong channel. Safe by default.

------------------------------------------------------------
3.7  POST /api/v1/gateway/ingest/events
------------------------------------------------------------
Push your own records into Nagato for reporting/dashboards.
NO money movement. Historical records only.

REQUEST:
    {
      "idempotency_key": "sync-2026-12-27",   // optional but recommended
      "customers":    [ { "external_id": "...", "phone": "...", "name": "..." } ],
      "orders":       [ { "external_id": "...", "customer_external_id": "...",
                          "amount": 2500, "status": "paid" } ],
      "sales":        [ { "external_id": "...", "customer_external_id": "...",
                          "amount": 2500, "channel": "till" } ],
      "transactions": [ { "external_id": "...", "amount": 2500,
                          "status": "SUCCESS",
                          "provider_reference": "QK12ABC" } ]
    }

    Each array is capped at 500 items. Split large batches.

    Field mapping to Nagato DB columns is controlled by your app's
    adapter_config (set in dashboard). See server/services/adapter.ts for
    the extractor schema. Common defaults work out of the box.

RESPONSE:
    200 { "ok": true, "status": "processed", "processed": { ... } }
    200 { "ok": true, "status": "duplicate", "processed": 0 }   // idempotency_key seen

IMPORTANT: transactions ingested here are tagged source='app_sync'.
They are NOT verified by PayHero. Nagato trusts what you send.
NEVER use this endpoint to mark a payment as paid without a real
PayHero verification. Use /payments/initiate for real payments.

------------------------------------------------------------
3.8  POST /api/v1/gateway/whatsapp/send
------------------------------------------------------------
Enqueue a WhatsApp message. Sent asynchronously by Nagato's existing
per-session FIFO queue (warm-up pacing, quiet hours, opt-out enforced).

REQUEST:
    {
      "to": "254712345678",             // REQUIRED
      "text": "Your order is ready.",   // REQUIRED (max 4096)
      "session_name": "optional",       // default = app's waha_session_override
      "reply_to": "optional-msg-id",
      "seen_message_id": "optional-msg-id",
      "urgent": false,                  // bypass some pacing
      "allow_broadcast_duplicate": false, // allow duplicate text
      "idempotency_key": "wa-ORD-123"   // optional but recommended
    }

RESPONSE:
    202 new message queued
    200 deduplicated or suppressed (e.g. opted-out user)
    400 validation error

    Body:
    {
      "ok": true,
      "deduplicated": false,
      "suppressed": false,
      "queue_id": "uuid",
      "status": "queued",
      "queue_position": 1,
      "estimated_send_after": "2026-12-27T10:00:12.000Z"
    }

MESSAGES ARE QUEUED, NOT SENT IMMEDIATELY.
Opt-out, quiet hours, duplicate guard, and 463 timelock all apply.
See server/services/whatsappQueue.ts and waha.ts for exact policy.

------------------------------------------------------------
3.9  GET /api/v1/gateway/whatsapp/queue
------------------------------------------------------------
Read current WhatsApp queue stats for your business (session counts,
paused sessions, opted-out count, etc.). Useful for "is Nagato healthy
on WhatsApp right now" checks before enqueueing a campaign.

============================================================
4. PAYMENT LIFECYCLE (PayHero)
============================================================

4.1 STATES
    QUEUED      accepted, waiting for verification. NO money moved yet.
    PENDING     awaiting outcome. Provider call was ambiguous (5xx/429/
                timeout/malformed 2xx) OR callback arrived before verify.
    SUCCESS     provider confirmed. Final. This is the ONLY way
                nagato_payhero becomes paid.
    FAILED      provider rejected, or verification returned FAILED. Final.
    CANCELLED   user cancelled (didn't enter PIN). Final.

4.2 VERIFICATION-FIRST
    Nagato NEVER marks a transaction SUCCESS from a callback.
    PayHero callback -> Nagato enqueues a payhero_verify job.
    Verify worker independently asks PayHero /api/v2/transaction-status.
    Only the verify worker promotes to SUCCESS/FAILED/CANCELLED.

    Consequence for your app: a Nagato webhook you receive is emitted
    ONLY AFTER independent verification. Trust it.

4.3 TIMING
    - Initiate returns within ~1s (HTTP call to PayHero may be 200ms-15s).
    - Verify job scheduled 18-30s after initiate (enough for user to enter PIN).
    - Typical SUCCESS arrives 15-60s after initiate.
    - If PayHero callback is late, verify worker still resolves it.

4.4 AMBIGUOUS OUTCOMES
    Triggered when:
      * HTTP 5xx from PayHero
      * HTTP 429 from PayHero
      * Network timeout / connection lost after sending
      * Malformed 2xx (success field missing, reference missing)

    Nagato behavior:
      * Marks transaction PENDING
      * Schedules verify job (30s delay)
      * Returns 202 with {"ambiguous": true}
      * DOES NOT retry the STK

    Your app behavior:
      * DO NOT retry initiate with a new idempotency_key.
      * Poll GET /payments/:reference until SUCCESS/FAILED/CANCELLED.
      * Or wait for the outbound webhook (§7).
      * The original idempotency_key is preserved — you may safely
        resend the exact same request body if you really need to.

4.5 IDEMPOTENCY (app-scoped)
    Key scope: (business_id, application_id, idempotency_key).
    - Same key + same app    -> 200 dedup, same transaction returned.
    - Same key + different app -> SUCCESSFUL new payment. No collision.
    - Same key + dashboard   -> separate namespace (application_id NULL).

    Best practice for the key:
      pay-${yourOrderId}-attempt-1
    Do NOT use timestamps or random values. Retries must reuse the key.

4.6 ABUSE GUARDS (per PayHero account)
    Nagato applies two safeguards keyed on the PayHero account (not per
    app or per business):
      - 10 consecutive FAILED/CANCELLED for the same phone within 24h
        -> that phone blocked (429)
      - 45 FAILED/CANCELLED across the account within 6h
        -> account paused (429)

    These protect against PayHero's documented anti-abuse limits.
    45 is a Nagato-side choice below PayHero's 50.

    If two of your apps share a PayHero account, they share the guard.
    If they have different accounts, they are isolated.

============================================================
5. OUTBOUND WEBHOOKS (Nagato -> your app)
============================================================

5.1 WHEN
    Nagato enqueues an app_webhook_deliver job on FINAL state:
      - payment.success
      - payment.failed
      - payment.cancelled

    Delivered to: the callback_url you set on initiate, OR your app's
    webhook_url from the dashboard.

5.2 PAYLOAD
    See server/services/webhooks.ts for the authoritative schema.
    Typical shape:
    {
      "eventType": "payment.success",
      "transaction": { ...full transaction row... }
    }

5.3 SIGNATURE VERIFICATION
    Nagato signs outbound webhooks with HMAC + timestamp headers.
    Header names and header construction: see server/services/webhooks.ts
    (function buildSignedWebhookHeaders).

    Your handler MUST:
      1. Read the signature headers.
      2. Recompute HMAC over the raw request body + timestamp.
      3. Compare with timing-safe equality.
      4. Reject if invalid or timestamp older than 5 minutes.

    Reject unsigned requests unconditionally.

5.4 DELIVERY GUARANTEE
    At-least-once. Retries on delivery failure with backoff.
    Your handler must be idempotent on transaction.id.

5.5 INBOUND WEBHOOKS (Nagato receives)
    POST /api/v1/webhooks/payhero    PayHero -> Nagato (basic auth)
    POST /api/v1/webhooks/waha       WAHA -> Nagato (signed)

    These are Nagato-internal. Your app does NOT call them. They are
    configured by the Nagato operator, not you.

============================================================
6. TENANT BOUNDARIES + SECURITY
============================================================

    - Every app key belongs to exactly one (business, application).
    - Reads are filtered by business_id (and application_id where it
      applies). Cross-app access is blocked at the SQL level.
    - Every payment is tagged with your application_id.
    - Dashboard payments have application_id = NULL (separate namespace).
    - Ingest writes only to your business.
    - Postgres-level uniqueness now separates apps (P1).

    If you find any way to see another app's data, report it — do NOT
    exploit it.

============================================================
7. ERRORS + RETRY POLICY
============================================================

Error body format:
    { "error": "Human-readable message" }
    { "error": "Validation error", "issues": [ ... ] }   // Zod issues

Status codes:
    200  OK / dedup
    202  Accepted (new payment / queued WhatsApp)
    400  Validation error, out-of-scope entity, missing channel mapping
    401  Missing/invalid app key
    403  Business inactive, app inactive, role not permitted
    404  Not found in your tenant scope
    429  Abuse guard OR rate limit
    503  PayHero credentials not configured

Retry rules:
    5xx   -> exponential backoff, retry with SAME idempotency_key
    429   -> backoff 30s-5min, retry with SAME key
    4xx   -> do NOT retry; fix the request
    timeout -> ambiguous; see §4.4, do NOT retry a fresh STK

============================================================
8. END-TO-END EXAMPLE (order -> payment -> WhatsApp)
============================================================

    // 1. Create order in your DB, mark status=PENDING.
    // 2. Initiate payment:
    POST /api/v1/gateway/payments/initiate
    {
      "amount": 2500,
      "phone_number": "0712345678",
      "external_reference": "ORD-123",
      "idempotency_key": "pay-ORD-123-1",
      "customer_name": "Jane Doe",
      "metadata": { "order_id": "ORD-123" }
    }
    -> 202 { transaction.status: "QUEUED", nagato_reference: "NGT-..." }

    // 3. Show user "Check your phone for the STK prompt".
    // 4. Poll every 5s (max 60s) OR wait for webhook:
    GET /api/v1/gateway/payments/ORD-123
    -> { transaction.status: "SUCCESS", verified_at: "..." }

    // 5. If SUCCESS: mark order paid in your DB, send receipt.
    POST /api/v1/gateway/whatsapp/send
    {
      "to": "254712345678",
      "text": "Payment received. Order ORD-123 confirmed.",
      "idempotency_key": "wa-ORD-123-receipt"
    }

    // 6. If FAILED/CANCELLED: show retry UI.
    //    New attempt gets a NEW idempotency_key:
    //    "pay-ORD-123-attempt-2" (only after explicit failure/cancel).

============================================================
9. TEST WITHOUT REAL MONEY
============================================================

    Path A — no-PayHero business (easiest):
      Create a test business + app key with no PayHero channel.
      - GET  /ping            -> 200 { ok: true }
      - GET  /context         -> 200
      - POST /payments/initiate -> 503 (proves auth + code path, no STK)
      - POST /whatsapp/send   -> 202 (queued; if test session configured)

    Path B — mocked PayHero endpoint:
      Set payment_integrations.base_url to a local echo server.
      Initiate -> 202 QUEUED (mock accepted).
      Poll for status -> still QUEUED until mock sends SUCCESS.

    Path C — idempotency proof (safe on prod):
      1. POST /payments/initiate with amount 10000 (KES 100) + a fresh key.
      2. Save the response.
      3. POST the EXACT SAME body again.
      4. Expect 200 with deduplicated: true and the SAME transaction.id.
      5. Then use a business with no PayHero channel for step 1 to avoid
         a real STK.

    NEVER send a real STK to a real phone during development.

============================================================
10. CONFIGURATION (names only — values are Nagato's concern)
============================================================

Your app's env:
    NAGATO_BASE_URL       http://127.0.0.1:4100  or  http://nagato:4100
    NAGATO_APP_KEY        ngt_...
    NAGATO_BUSINESS_ID    uuid

Nagato operator env (do NOT set these in your app):
    HOST, PORT
    DATABASE_URL
    PAYHERO_BASE_URL       default https://backend.payhero.co.ke
    PAYHERO_ACCOUNT_ID     fallback if integration has no account_id
    NAGATO_ALLOWED_CONNECTOR_HOSTS     SSRF allowlist (comma list)
    NAGATO_ALLOW_PRIVATE_CONNECTORS    true on Tailscale deployments

============================================================
11. RULES FOR YOUR APP
============================================================

    1. Never build your own PayHero integration. Always call Nagato.
    2. Never build your own WhatsApp queue alongside Nagato.
    3. Always set idempotency_key on payments. Reuse on retry.
    4. Never trust a callback alone — trust the Nagato outbound
       webhook (which is emitted only after verification).
    5. Handle all 5 payment states: QUEUED, PENDING, SUCCESS, FAILED, CANCELLED.
    6. On 202 ambiguous: poll, do NOT retry a new STK.
    7. Verify outbound webhook signatures. Be idempotent on transaction.id.
    8. Do not log API keys or secrets.
    9. Do not poll in a tight loop.
    10. Report security bugs to Nagato operator — do not exploit.

============================================================
12. QUICK REFERENCE
============================================================

BASE
    host:       http://127.0.0.1:4100
    container:  http://nagato:4100
    auth:       X-Nagato-App-Key: ngt_...   (or Authorization: Bearer)

ENDPOINTS
    GET  /api/v1/health                        no auth
    GET  /api/v1/gateway/ping                  auth
    GET  /api/v1/gateway/context               auth
    POST /api/v1/gateway/payments/initiate     auth  [money]
    GET  /api/v1/gateway/payments/:reference   auth
    POST /api/v1/gateway/payhero/channels      auth
    POST /api/v1/gateway/ingest/events         auth
    POST /api/v1/gateway/whatsapp/send         auth
    GET  /api/v1/gateway/whatsapp/queue        auth

STATUSES
    payment: QUEUED | PENDING | SUCCESS | FAILED | CANCELLED

FILES (see repo if anything is unclear)
    server/services/payhero.ts       payment logic
    server/services/adapter.ts       event ingestion
    server/services/whatsappQueue.ts WhatsApp queue
    server/services/webhooks.ts      signature construction
    server/routes/gateway.ts         all endpoints
    server/routes/dashboard.ts       settings + dashboard payments
    server/auth.ts                   auth
    db/schema.sql                    schema (idempotent)
