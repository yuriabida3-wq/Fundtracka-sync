# Step-by-Step Guide: Deploying FundTracka (`fundtracka.store`) on Your Interserver VPS

> **Full Production Checklist:** For complete monitoring commands, nightly Postgres backups, bug troubleshooting, setting your PayHero Billing Channel ID, testing, and clearing the DB fresh before going live, also see [`DEPLOYMENT_RUNBOOK.md`](./DEPLOYMENT_RUNBOOK.md).

Written for beginners — just copy and paste **one block at a time** into Termux (after connecting to Tailscale). Never skip checking the output!

---

## Step 1: Connect to Your Server
1. Open the **Tailscale** app on your phone and turn it **On**.
2. Open **Termux** and run:
   ```bash
   nagato
   ```
3. Confirm everything is healthy:
   ```bash
   free -h
   docker ps
   ```

---

## Step 2: Clone / Upload FundTracka into `/srv/apps/fundtracka`
Create the folder cleanly alongside `opencode` and `n8n`:
```bash
sudo mkdir -p /srv/apps/fundtracka
sudo chown -R $USER:$USER /srv/apps/fundtracka
cd /srv/apps/fundtracka
```
Clone your repository here (if your repo has `fundtracka/` as a subfolder, move `fundtracka/*` up into `/srv/apps/fundtracka`, or `cd fundtracka` inside it):
```bash
git clone YOUR_GIT_REPO_URL .
```

---

## Step 3: Connect Your Single Shared PostgreSQL Database Safely
You have **1 PostgreSQL server** shared by all your apps. We will create a dedicated database (`fundtracka`) and dedicated login (`fundtracka_user`) inside it so FundTracka never touches or mixes with your other apps.

### A. Create the database & user
Run on the VPS:
```bash
read -rsp "Choose a strong password for fundtracka_user: " FT_DB_PASS; echo
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
CREATE USER fundtracka_user WITH PASSWORD '${FT_DB_PASS}';
CREATE DATABASE fundtracka OWNER fundtracka_user;
GRANT ALL PRIVILEGES ON DATABASE fundtracka TO fundtracka_user;
SQL
unset FT_DB_PASS
```
*(Note: If your Postgres runs inside a Docker container instead of on the VPS host, replace `sudo -u postgres psql` with `docker exec -i YOUR_POSTGRES_CONTAINER psql -U postgres`.)*

### B. Make sure Docker can reach host PostgreSQL (if Postgres is on Ubuntu host)
If Postgres runs directly on Ubuntu (`sudo systemctl status postgresql`), allow Docker's bridge interface in Postgres (`listen_addresses` + `ufw`) safely without opening Postgres to the internet:
```bash
PG_VER=$(ls /etc/postgresql | sort -V | tail -n 1)
echo "Detected Postgres version: $PG_VER"
sudo ufw allow in on docker0 to any port 5432 proto tcp
```
Check `/etc/postgresql/$PG_VER/main/postgresql.conf` has `listen_addresses = 'localhost,172.17.0.1'` (or `'*'` only while UFW blocks 5432 publicly!) and `/etc/postgresql/$PG_VER/main/pg_hba.conf` allows `172.16.0.0/12` with `scrypt-sha-256`, then reload:
```bash
sudo systemctl restart postgresql
```
*(FundTracka automatically creates its own `fundtracka_store_state`, `fundtracka_events_audit`, and `fundtracka_sessions` tables on startup — zero manual SQL migrations needed!)*

---

## Step 4: Create Your Secret `.env` File
Never put passwords inside chat or git. Create `.env` securely (`chmod 600`):
```bash
cd /srv/apps/fundtracka
cp .env.example .env
chmod 600 .env
nano .env
```
Fill in these key lines:
- `PORT=3100`
- `APP_URL=https://fundtracka.store`
- `DATABASE_URL=postgresql://fundtracka_user:YOUR_CHOSEN_PASSWORD@host.docker.internal:5432/fundtracka`
- `NAGATO_BASE_URL=http://nagato:4100` (or `http://host.docker.internal:4100` if Nagato is on host port 4100)
- `NAGATO_APP_KEY=ngt_...` (copy from Nagato Dashboard → Applications → FundTracka → New API Key)
- `NAGATO_BUSINESS_ID=...` (Business UUID from Nagato Dashboard)
- `NAGATO_WEBHOOK_SECRET=...` (HMAC secret set for FundTracka webhook `https://fundtracka.store/api/v1/webhooks/nagato` in Nagato)
- `OPERATOR_PASSCODE=...` (strong password for `/operator` hub)
- `RESEND_API_KEY=re_...` (from resend.com so 6-digit registration OTP emails reach real inboxes!)
- `OTP_FROM_EMAIL=noreply@fundtracka.store`

Save in nano (`Ctrl + O`, `Enter`, `Ctrl + X`).

---

## Step 5: Build & Start the Container (Localhost-Only!)
```bash
cd /srv/apps/fundtracka
docker compose up -d --build
```
Verify it is running and listening **only** on `127.0.0.1:3100`:
```bash
docker ps --format "{{.Names}} {{.Ports}}"
curl -s http://127.0.0.1:3100/api/v1/health
```
Look for `"databaseMode":"postgresql"` and `"ok":true`!

---

## Step 6: Test Privately Over Tailscale First (Port 8445)
Just like OpenCode (`8443`) and n8n (`8444`):
```bash
sudo ufw allow in on tailscale0 to any port 8445 proto tcp
sudo tailscale serve --bg --https=8445 3100
```
Open `https://vps3947381.taildac25d.ts.net:8445` on your phone to test everything privately!

---

## Step 7: Point `fundtracka.store` Live with Nginx + HTTPS
1. In your domain registrar (where you bought `fundtracka.store`), add **two DNS A records** pointing to your VPS Public IP **`74.50.87.115`**:
   - `@` → `74.50.87.115`
   - `www` → `74.50.87.115`
2. Install the Nginx config and enable free Let's Encrypt HTTPS:
   ```bash
   sudo cp /srv/apps/fundtracka/deploy/nginx-fundtracka.store.conf /etc/nginx/sites-available/fundtracka.store
   sudo ln -s /etc/nginx/sites-available/fundtracka.store /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl reload nginx
   sudo certbot --nginx -d fundtracka.store -d www.fundtracka.store
   ```
3. Verify SEO & AEO endpoints on your live domain:
   - `https://fundtracka.store/robots.txt`
   - `https://fundtracka.store/sitemap.xml`
   - `https://fundtracka.store/llms.txt`

---

## Step 8: Submitting for Fast Google & AI Discovery
Once `https://fundtracka.store` is live with HTTPS:
1. Open **Google Search Console**, verify `fundtracka.store`, and submit `https://fundtracka.store/sitemap.xml`.
2. Open **Bing Webmaster Tools** (powers ChatGPT Search & Copilot), verify `fundtracka.store`, and submit `https://fundtracka.store/sitemap.xml`.
3. Whenever you update code later, just run:
   ```bash
   cd /srv/apps/fundtracka && git pull && docker compose up -d --build
   ```
