# FundTracka (`fundtracka.store`)

Direct-settlement M-Pesa campaign, QR code, and fund accountability platform for churches, landlords, organizations, and events — integrated directly with **Nagato CRM** and **PayHero v2** payment channels.

## Quick Start

```bash
cd fundtracka
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3100`.

## Connecting to Nagato CRM

1. Open Nagato → **Applications → Register application** and register `FundTracka`.
2. Copy the issued `X-Nagato-App-Key` (`ngt_...`) into `fundtracka/.env`:
   ```env
   NAGATO_BASE_URL=https://your-nagato-host
   NAGATO_APP_KEY=ngt_...
   ```
3. Open **Operator CRM** (`/#/operator`) in FundTracka to claim your operator password, generate a **FundTracka CRM API key** (`ftk_...`), test the Nagato ping, and configure PayHero tiered percentage markup brackets and the KES 1.50 WhatsApp rate.

## Inbound CRM API Endpoints (`X-FundTracka-Key`)

- `GET /api/v1/crm/overview` — Cross-tenant KPIs, wallet floats, plan revenue, markup schedule
- `GET /api/v1/crm/organizations` — All registered orgs, channels, and balances
- `PATCH /api/v1/crm/settings` — Update tiered percentage markup brackets, WhatsApp fee, or plan pricing
- `POST /api/v1/crm/organizations/:orgId/wallet/adjust` — Credit or debit an org's service wallet float
- `POST /api/v1/crm/organizations/:orgId/channel/verify` — Mark or update an org's PayHero channel registration
- `GET /api/v1/crm/transactions` — Paginated verified ledger for CRM sync and reconciliation
- `GET /api/v1/crm/whatsapp-log` — Delivered WhatsApp receipt log billed at KES 1.50/msg

## Demo Accounts (Seeded Sandbox)

- **Grace Chapel Karen (Church)**: `pastor@gracechapel.ke` / `fundtracka123` (Owner) · `treasurer@gracechapel.ke` / `fundtracka123` (Treasurer)
- **Acacia Court Apartments (Landlord)**: `manager@acaciacourt.ke` / `fundtracka123` (Owner)
- **Nairobi Impact Gala (Event Pass)**: `events@nairobiimpact.ke` / `fundtracka123` (Owner)

## VPS Deployment (Docker)

```bash
cd fundtracka
cp .env.example .env
# Fill in NAGATO_BASE_URL, NAGATO_APP_KEY, RESEND_API_KEY, OTP_FROM_EMAIL, OPERATOR_PASSCODE
docker build -t fundtracka .
docker run -d --name fundtracka \
  --restart unless-stopped \
  -p 3100:3100 \
  --env-file .env \
  -v $(pwd)/data:/app/data \
  fundtracka
```

- Persistent data and compressed campaign photos live in `/app/data` (mount a host volume so redeploys never wipe records).
- Set `RESEND_API_KEY` and `OTP_FROM_EMAIL` in `.env` so registration 6-digit Email OTP codes deliver to real inboxes instead of preview mode.
- Point Nginx or Caddy with HTTPS (`fundtracka.store`) to `http://127.0.0.1:3100`.
- Service wallet top-ups enforce a **KES 200** minimum server-side (`POST /api/v1/dashboard/wallet/topup`).
- Health check endpoint: `GET /api/v1/health`.
