# FundTracka (`fundtracka.store`) — Complete Production VPS Deployment, Testing, Monitoring & Go-Live Runbook

Tailored specifically to your **Interserver VPS (`vps3947381`)** layout, **1 shared PostgreSQL server**, **Nagato hub**, **n8n**, and your **4 GB RAM** budget.
Follow the steps in exact order — copy and paste one code block at a time inside Termux (with Tailscale turned **On**).

---

## 0. Your Server Map & Memory Budget

| Service | Folder / Address | Port / Access | RAM Cap |
| :--- | :--- | :--- | :--- |
| **PostgreSQL (Shared DB)** | Host / shared DB container | `5432` (localhost + `docker0` only) | Shared |
| **OpenCode** | `/srv/apps/opencode` | Tailscale HTTPS `8443` | `2 GB` |
| **n8n (Workflows)** | `/srv/apps/n8n` | Tailscale HTTPS `8444` | `1 GB` |
| **Nagato Hub** | Nagato gateway service | `127.0.0.1:4100` | ~`256 MB` |
| **FundTracka** | `/srv/apps/fundtracka` | `127.0.0.1:3100` → Tailscale `8445` → Nginx `https://fundtracka.store` | `512 MB` |

> **Why `127.0.0.1:3100` matters:** Docker bypasses Ubuntu UFW if you expose a port as `3100:3100`. FundTracka's `docker-compose.yml` binds strictly to `127.0.0.1:3100:3100` so **only** Nginx (public `80/443`) and Tailscale Serve (`8445`) can reach it.

---

## Phase 1: Pre-Flight Check on Your VPS

1. Turn **Tailscale On** on your phone, open **Termux**, and SSH into your VPS:
   ```bash
   nagato
   ```
2. Check available RAM, disk, and currently running containers:
   ```bash
   free -h
   df -h /
   docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
   ```
3. Confirm whether your single **PostgreSQL** runs directly on Ubuntu (`systemd`) or inside a Docker container:
   ```bash
   sudo systemctl status postgresql --no-pager || true
   docker ps --filter "ancestor=postgres" --format "table {{.Names}}\t{{.Ports}}"
   ```

---

## Phase 2: Create an Isolated `fundtracka` Database Inside Your 1 Shared PostgreSQL

Even though all your apps share **1 PostgreSQL server**, giving FundTracka its own database (`fundtracka`) and user (`fundtracka_user`) keeps all tables (`fundtracka_store_state`, `fundtracka_events_audit`, `fundtracka_sessions`) cleanly separated from Nagato and n8n.

### Option A — PostgreSQL runs directly on Ubuntu (`postgresql.service` is active)
1. Create the dedicated database & user:
   ```bash
   read -rsp "Choose a strong FundTracka DB password: " FT_DB_PASS; echo
   sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
   CREATE USER fundtracka_user WITH PASSWORD '${FT_DB_PASS}';
   CREATE DATABASE fundtracka OWNER fundtracka_user;
   GRANT ALL PRIVILEGES ON DATABASE fundtracka TO fundtracka_user;
   SQL
   unset FT_DB_PASS
   ```
2. Allow Docker containers on `docker0` to reach host Postgres port `5432` **without** exposing `5432` to the internet:
   ```bash
   sudo ufw allow in on docker0 to any port 5432 proto tcp
   PG_VER=$(ls /etc/postgresql | sort -V | tail -n 1)
   echo "Detected PostgreSQL $PG_VER"
   sudo grep -n "listen_addresses" /etc/postgresql/$PG_VER/main/postgresql.conf
   sudo tail -n 15 /etc/postgresql/$PG_VER/main/pg_hba.conf
   ```
   Make sure:
   - `/etc/postgresql/$PG_VER/main/postgresql.conf` includes `listen_addresses = 'localhost,172.17.0.1'` (or `'*'` while UFW stays active blocking external port `5432`)
   - `/etc/postgresql/$PG_VER/main/pg_hba.conf` contains:
     ```
     host    all             all             172.16.0.0/12           scram-sha-256
     ```
   Then restart PostgreSQL:
   ```bash
   sudo systemctl restart postgresql
   ```

### Option B — PostgreSQL runs inside a Docker container (e.g. named `postgres` or `nagato-postgres`)
Replace `YOUR_PG_CONTAINER` with your container name from `docker ps`:
```bash
read -rsp "Choose a strong FundTracka DB password: " FT_DB_PASS; echo
docker exec -i YOUR_PG_CONTAINER psql -U postgres -v ON_ERROR_STOP=1 <<SQL
CREATE USER fundtracka_user WITH PASSWORD '${FT_DB_PASS}';
CREATE DATABASE fundtracka OWNER fundtracka_user;
GRANT ALL PRIVILEGES ON DATABASE fundtracka TO fundtracka_user;
SQL
unset FT_DB_PASS
```
*(Note: If Postgres is in Docker on a custom network, either bind its port to `127.0.0.1:5432:5432` + `172.17.0.1:5432:5432`, or attach FundTracka to the same Docker network as Postgres & Nagato.)*

---

## Phase 3: Clone Code & Configure `.env` for Testing

1. Create `/srv/apps/fundtracka` and clone your repository:
   ```bash
   sudo mkdir -p /srv/apps/fundtracka
   sudo chown -R $USER:$USER /srv/apps/fundtracka
   cd /srv/apps/fundtracka
   git clone https://github.com/yuriabida3-wq/YOUR_REPO_NAME.git .
   ```
   *(If `fundtracka/` is a subfolder inside your repo, `cd /srv/apps/fundtracka/fundtracka` for the commands below.)*

2. Create a secure `.env` file (`chmod 600` keeps secrets readable only by your user):
   ```bash
   cp .env.example .env
   chmod 600 .env
   nano .env
   ```

3. Fill in `.env` carefully:
   ```env
   PORT=3100
   APP_URL=https://fundtracka.store

   # Dedicated database inside your single shared PostgreSQL server
   DATABASE_URL=postgresql://fundtracka_user:YOUR_DB_PASSWORD@host.docker.internal:5432/fundtracka
   PG_SCHEMA=public
   PGSSL=false

   # Nagato Hub connection (check exact host/port where Nagato runs)
   NAGATO_BASE_URL=http://host.docker.internal:4100
   NAGATO_APP_KEY=ngt_your_fundtracka_app_key_from_nagato
   NAGATO_BUSINESS_ID=your_nagato_business_uuid
   NAGATO_WEBHOOK_SECRET=your_webhook_hmac_secret_from_nagato

   # Strong passcode for /operator CRM hub (keep private!)
   OPERATOR_PASSCODE=choose_a_long_random_passcode_here
   FUNDTRACKA_MASTER_CRM_KEY=optional_long_key_for_nagato_and_n8n

   # Your PayHero Channel ID for charging orgs (Wallet top-ups & KES 800/1200/2900 plans)
   # Leave blank if you prefer setting it inside /operator UI in Phase 5
   FUNDTRACKA_PLATFORM_CHANNEL_ID=

   # PHASE A TESTING: keep true while testing so sample campaigns exist; switch to false before going live!
   SEED_DEMO_DATA=true

   # Optional real Email OTP delivery via Resend.com
   RESEND_API_KEY=
   OTP_FROM_EMAIL=noreply@fundtracka.store
   ```
   Save in nano: `Ctrl + O` -> `Enter` -> `Ctrl + X`.

> **CRITICAL Docker Tip:** Whenever you edit `.env` later, `docker compose restart` does **NOT** reload `.env`! Always run:
> ```bash
> docker compose up -d
> ```

---

## Phase 4: Build, Start & Open Private Tailscale Preview (`8445`)

1. Build and boot FundTracka:
   ```bash
   cd /srv/apps/fundtracka
   docker compose up -d --build
   ```
2. Watch the startup logs to confirm Postgres connected cleanly:
   ```bash
   docker compose logs -f --tail=50
   ```
   Look for:
   ```
   FundTracka store initialized (postgresql)
   FundTracka server listening on http://localhost:3100 (db=postgresql)
   ```
   Press `Ctrl + C` to exit log view.
3. Verify the local health endpoint:
   ```bash
   curl -s http://127.0.0.1:3100/api/v1/health | python3 -m json.tool
   ```
   Check:
   - `"databaseMode": "postgresql"`
   - `"nagatoConfigured": true`
   - `"nagatoWebhookSecretConfigured": true`
   - `"ok": true`
4. Open private Tailscale HTTPS on port **8445** (never public!) to test before DNS cutover:
   ```bash
   sudo ufw allow in on tailscale0 to any port 8445 proto tcp
   sudo tailscale serve --bg --https=8445 3100
   ```
   Now open `https://vps3947381.taildac25d.ts.net:8445` on your phone browser!

---

## Phase 5: Configure Your Platform Billing Channel ID (So Orgs Pay You!)

There are **two completely separate payment paths** in FundTracka:
1. **Customers / Supporters -> Organization (`0%` platform custody):** Money goes straight to each organization's own M-Pesa Till, Paybill, or Bank Account.
2. **Organizations -> YOU (`Service Wallet Top-Ups` min KES 200 & `Packages` KES 800 / 1,200 / 2,900):** Money must settle into **YOUR PayHero Channel ID**.

### How to wire your own PayHero Channel ID in 2 minutes:
1. Open your **PayHero Dashboard** -> **Payment Channels** and copy the numeric **Channel ID** for your Till/Paybill (or create a channel for your own Till/Paybill first).
2. Open your **Nagato Hub** -> **Applications** -> **FundTracka** and set:
   - **PayHero Channel ID Override** = your numeric Channel ID
   - **Webhook URL** = `https://fundtracka.store/api/v1/webhooks/nagato`
   - Copy the generated **Webhook Secret** into `.env` -> `NAGATO_WEBHOOK_SECRET=...` (then `docker compose up -d`).
3. Open `https://fundtracka.store/operator` (or your `:8445/operator` preview), sign in with `OPERATOR_PASSCODE`, and:
   - Click **Ping Nagato Gateway** (confirm Business ID match + Webhook Secret green).
   - Scroll to **Your Platform Billing Channel (Charging Organizations)**, enter your Till/Paybill + **PayHero Channel ID**, and click **Save & Connect Billing Channel**.
   - *(Optional)* Put `FUNDTRACKA_PLATFORM_CHANNEL_ID=YOUR_ID` in `.env` as well so it persists even across fresh environments.

---

## Phase 6: Connecting Nginx, Free HTTPS (`fundtracka.store`) & n8n

### A. DNS + Nginx + SSL
1. At your domain registrar for `fundtracka.store`, point DNS A records to your VPS public IP:
   - `@` -> `74.50.87.115`
   - `www` -> `74.50.87.115`
2. Enable the Nginx site and install Let's Encrypt HTTPS:
   ```bash
   sudo cp /srv/apps/fundtracka/deploy/nginx-fundtracka.store.conf /etc/nginx/sites-available/fundtracka.store
   sudo ln -s /etc/nginx/sites-available/fundtracka.store /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl reload nginx
   sudo certbot --nginx -d fundtracka.store -d www.fundtracka.store
   ```
3. Verify SEO & AEO endpoints:
   ```bash
   curl -sI https://fundtracka.store/robots.txt | head -n 5
   curl -s https://fundtracka.store/sitemap.xml | head -n 10
   curl -s https://fundtracka.store/llms.txt | head -n 15
   ```

### B. Connecting n8n & WhatsApp Alerts (Zero Duplicate DB Needed)
- **WhatsApp Delivery:** Handled automatically through Nagato (`POST /api/v1/gateway/whatsapp/send`), which saves outbound messages inside Nagato's own `whatsapp_outbox` Postgres queue and throttles sends safely so your WhatsApp session stays healthy.
- **n8n Automations:** Inside `/operator`, generate a **FundTracka CRM API Key** (`X-FundTracka-Key`). In n8n (`:8444`), call:
  - `GET https://fundtracka.store/api/v1/crm/overview`
  - `GET https://fundtracka.store/api/v1/crm/organizations` (e.g., to trigger low-wallet alerts when `walletBalanceKes < lowBalanceThresholdKes`)
  - `GET https://fundtracka.store/api/v1/crm/transactions`

---

## Phase 7: Pre-Launch End-to-End Test Checklist

Test all 7 real production flows **before** wiping test data:

1. **Health & DB Check:** `curl -s https://fundtracka.store/api/v1/health` returns `"ok": true`, `"databaseMode": "postgresql"`.
2. **Nagato Gateway Ping:** In `/operator`, click **Ping Nagato Gateway** -> Business ID matched, `NAGATO_WEBHOOK_SECRET` Verified, Billing Channel configured.
3. **Real Signup + Email OTP:** Create a test organization on `/onboarding` -> confirm 6-digit OTP arrives (or use preview code if `RESEND_API_KEY` isn't set yet).
4. **Live M-Pesa STK Checkout + Webhook:** Open your test org's public `/c/your-slug` link, pay `KES 10` (or test ticket) -> enter M-Pesa PIN -> verify status changes to `Confirmed` automatically via Nagato webhook + WhatsApp receipt queues in Nagato.
5. **Single-Use Event QR Scanner:** Buy a test event ticket -> open Dashboard -> **Door Scanner** -> scan QR code -> first scan shows **VALID PASS** (`Admitted`); scanning the exact same QR a second time MUST show red **ALREADY SCANNED**!
6. **Service Wallet Top-Up (into YOUR channel):** In Dashboard -> **Service Wallet** -> top up `KES 200` -> confirm STK push routes to your billing channel and wallet float credits automatically.
7. **Package Subscription Payment (into YOUR channel):** In Dashboard -> **Service Wallet** -> **Package & Plan Subscription** -> test paying for a plan (`KES 800` Event Pass or `KES 1,200` Organization) -> confirm `planStatus` switches to `ACTIVE`.

---

## Phase 8: Clear Test Data & Go Live Fresh!

Once Phase 7 passes completely, wipe all test organizations, dummy transactions, test QR tickets, and test logs cleanly so your launch starts at **0 real customers**:

1. Edit `.env` and switch `SEED_DEMO_DATA` to `false` (so future restarts never re-seed demo churches/apartments):
   ```bash
   cd /srv/apps/fundtracka
   sed -i 's/^SEED_DEMO_DATA=.*/SEED_DEMO_DATA=false/' .env
   grep SEED_DEMO_DATA .env
   ```
   *(If `SEED_DEMO_DATA=` wasn't in your `.env` yet, append `echo "SEED_DEMO_DATA=false" >> .env`.)*

2. Apply the updated `.env` to the container:
   ```bash
   docker compose up -d
   ```

3. Open `https://fundtracka.store/operator`, scroll to **Go Live Fresh: Clear Test Database**:
   - Type `CLEAR LIVE`
   - Click **Wipe Test Data & Go Live Fresh**
   - This clears **100%** of test organizations, users, campaigns, QR tickets, expenses, transactions, wallet ledgers, WhatsApp logs, org sessions, and Postgres `fundtracka_events_audit` rows — **while safely keeping** your Operator password, Nagato API keys, Package prices, Markup tiers, and Platform Billing Channel!

4. Confirm in PostgreSQL that everything is fresh and empty:
   ```bash
   sudo -u postgres psql -d fundtracka -c "SELECT jsonb_array_length(state->'organizations') AS orgs, jsonb_array_length(state->'transactions') AS txs, jsonb_array_length(state->'tickets') AS tickets FROM fundtracka_store_state WHERE id='primary';"
   ```
   You should see `orgs = 0 | txs = 0 | tickets = 0`.

5. **Submit for Google & AI Search Discovery:**
   - **Google Search Console** -> add `fundtracka.store` -> submit `https://fundtracka.store/sitemap.xml`
   - **Bing Webmaster Tools** -> add `fundtracka.store` -> submit `https://fundtracka.store/sitemap.xml`

---

## Phase 9: Live Monitoring, Daily Backups & Bug Troubleshooting Playbook

### A. Daily Health & Monitoring Commands (Run Anytime via `nagato`)
```bash
# 1. Container health, RAM & CPU check (make sure total VPS RAM has headroom)
free -h
docker stats --no-stream

# 2. Live FundTracka server logs (watch API requests, webhook hits, Postgres warnings)
cd /srv/apps/fundtracka && docker compose logs -f --tail=100

# 3. Nginx error logs (catches 502 / SSL / upload size issues)
sudo tail -n 50 /var/log/nginx/error.log

# 4. Quick live API + DB health JSON
curl -s https://fundtracka.store/api/v1/health | python3 -m json.tool

# 5. Inspect recent audit events inside Postgres
sudo -u postgres psql -d fundtracka -c "SELECT id, event_type, org_id, amount_kes, reference, created_at FROM fundtracka_events_audit ORDER BY id DESC LIMIT 15;"
```

### B. Automated Daily Nightly Backup (Your 1 Shared PostgreSQL)
Create a daily 02:30 AM backup script storing 14 days of compressed backups for **all** databases (`fundtracka` + `nagato`):
```bash
sudo mkdir -p /var/backups/postgres
sudo tee /etc/cron.d/postgres-daily-backup <<'EOF'
30 2 * * * postgres pg_dumpall | gzip > /var/backups/postgres/all_dbs_$(date +\%F).sql.gz && find /var/backups/postgres -type f -mtime +14 -delete
EOF
```
Test it once manually right now:
```bash
sudo -u postgres pg_dump fundtracka | gzip > /var/backups/postgres/fundtracka_test.sql.gz && ls -lh /var/backups/postgres/
```

### C. Quick Bug Troubleshooting Playbook

| Symptom | Most Likely Cause | Exact Fix |
| :--- | :--- | :--- |
| **`502 Bad Gateway` on `fundtracka.store`** | FundTracka container crashed or isn't listening on `3100` | Run `cd /srv/apps/fundtracka && docker compose ps && docker compose logs --tail=60`. Rebuild if stopped: `docker compose up -d`. |
| **`databaseMode: "json"` instead of `"postgresql"`** | `.env` missing `DATABASE_URL`, or Docker cannot reach host `5432` | Verify `DATABASE_URL` in `.env`, allow `ufw allow in on docker0 to any port 5432`, verify `listen_addresses` + `pg_hba.conf`, then run `docker compose up -d` (not `restart`!). |
| **M-Pesa prompt sends, paid on phone, but stays `Pending` on website** | Webhook URL or `NAGATO_WEBHOOK_SECRET` mismatch | Check Nagato webhook target is `https://fundtracka.store/api/v1/webhooks/nagato` and `NAGATO_WEBHOOK_SECRET` in `.env` matches Nagato exactly. Also check `docker compose logs` for `401 Invalid Nagato webhook signature`. |
| **Customer checkout / top-up fails with `503` or channel error** | PayHero credentials or `payhero_channel_id_override` not set in Nagato | In Nagato Dashboard -> Settings / Applications -> FundTracka, set PayHero credentials + your numeric Channel ID, then click **Ping Nagato Gateway** in `/operator`. |
| **429 `Too many M-Pesa prompts`** | Nagato's PayHero abuse guard triggered by repeated failed/cancelled tests on same phone | Wait a few minutes or test with a different Safaricom number so you don't trip PayHero's 24h cooldown. |
| **Container OOM / server slow** | Memory cap hit on 4 GB VPS | Run `free -h && docker stats --no-stream`. Check if OpenCode (`2 GB`) + n8n (`1 GB`) + builds ran simultaneously. Keep `mem_limit: 512m` in `docker-compose.yml`. |
| **Demo churches came back after restart** | `SEED_DEMO_DATA` still `true` when DB was empty | Set `SEED_DEMO_DATA=false` in `.env`, run `docker compose up -d`, and clear via `/operator` (`CLEAR LIVE`). |

---

## Deploying Future Code Updates Safely

Whenever you push code updates to GitHub:
```bash
nagato
cd /srv/apps/fundtracka
git pull
docker compose up -d --build
docker compose logs -f --tail=30
```
PostgreSQL data (`fundtracka_store_state`) and uploaded photos (`/srv/apps/fundtracka/data/uploads`) persist safely across every rebuild.
