# FundTracka

FundTracka is a direct-settlement M-Pesa payment portal, printable QR poster studio, single-use event ticket QR scanner, prepaid service wallet, and operator billing console (`fundtracka/`), with REST & webhook endpoints configured to connect to your external Nagato hub running on your VPS.

## Quick Start

```bash
npm run dev
```

Root `server.ts` starts FundTracka on port `3000`.

## Scripts

- `npm run dev` — Start FundTracka on port `3000`
- `npm run lint` — Type-check root launcher and FundTracka
- `npm run build` — Build root launcher and FundTracka for production
- `npm start` — Run built production bundle

## VPS Deployment & External Nagato Integration

- FundTracka VPS Deployment Runbook: [`fundtracka/deploy/DEPLOYMENT_RUNBOOK.md`](fundtracka/deploy/DEPLOYMENT_RUNBOOK.md)
- Nagato Integration Guide: [`public/assets/aistudio/NAGATO_PLATFORM_INTEGRATION_GUIDE_265ac113.md`](public/assets/aistudio/NAGATO_PLATFORM_INTEGRATION_GUIDE_265ac113.md)
