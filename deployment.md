# SetlistPRO Deployment Guide

This guide covers deploying SetlistPRO with Docker on a Linux server (development and production). The stack runs:

- **PostgreSQL** on host port **8543** (container port 5432)
- **Application** (Vite UI + Hono API + WebSockets) on host port **8300**
- Production domain: **https://setlist.kirknet.io**

All configuration is driven by the root `.env` file. See `.env.example` for every variable.

---

## Prerequisites

- Docker Engine 24+ and Docker Compose v2
- Git
- DNS (production): `setlist.kirknet.io` → your server’s public IP
- Reverse proxy (production): nginx, Caddy, or Traefik terminating TLS and proxying to `127.0.0.1:8300`

Optional for local development without Docker:

- Node.js 20+
- PostgreSQL 16+

---

## Initial Server Setup

```bash
# Clone the repository
git clone <your-repo-url> setlistpro
cd setlistpro

# Create environment file from the template
cp .env.example .env
```

Edit `.env` and set at minimum:

| Variable | Purpose |
|----------|---------|
| `POSTGRES_PASSWORD` | Strong database password |
| `BETTER_AUTH_SECRET` | Random string (32+ characters) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | OAuth |
| `MAILJET_*` | Transactional email |
| `VITE_*` | Frontend build-time values (API URL, Sentry, etc.) |

For **single-container** deployment (UI + API on the same host/port), use:

```env
APP_URL=https://setlist.kirknet.io
API_URL=https://setlist.kirknet.io
BETTER_AUTH_URL=https://setlist.kirknet.io
VITE_API_URL=https://setlist.kirknet.io
APP_PORT=8300
PORT=8300
DB_PORT=8543
```

If the API is on a separate subdomain (`api.setlist.kirknet.io`), point `API_URL`, `BETTER_AUTH_URL`, and `VITE_API_URL` at that host instead, and set `COOKIE_DOMAIN=.kirknet.io` if needed.

---

## Third-party setup (OAuth, email, SMS)

### Google OAuth (Better Auth)

Create a **Web application** OAuth client in [Google Cloud Console](https://console.cloud.google.com/apis/credentials) and copy the client ID and secret into `.env`:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `VITE_GOOGLE_CLIENT_ID` — same web client ID (used by the Capacitor Google Sign-In plugin on native)

Better Auth serves Google OAuth at `{BETTER_AUTH_URL}/api/auth/...`. The **redirect URI** Google must allow is:

| Deployment | Authorized redirect URI |
|------------|-------------------------|
| Production (single host) | `https://setlist.kirknet.io/api/auth/callback/google` |
| Production (API subdomain) | `https://api.setlist.kirknet.io/api/auth/callback/google` |
| Local dev | `http://localhost:3001/api/auth/callback/google` |

**Authorized JavaScript origins** (web sign-in):

| Environment | Origin |
|-------------|--------|
| Production | `https://setlist.kirknet.io` |
| Local dev | `http://localhost:5000` |

If you use a separate API subdomain, also add `https://api.setlist.kirknet.io` as an origin when the browser talks to that host directly.

**Native apps (iOS / Android):**

- iOS: configure the Google iOS client or reversed client ID in the Capacitor Google Auth plugin (see `ios/` project).
- Android: set `ANDROID_CERT_FINGERPRINT` in `.env` (SHA-256 of your signing key) for App Links / asset links.
- Apple: set `APPLE_TEAM_ID` for Universal Links (`/.well-known/apple-app-site-association`).

### Spotify (song metadata)

Create an app at [Spotify Developer Dashboard](https://developer.spotify.com/dashboard). Set:

- `VITE_SPOTIFY_CLIENT_ID`
- `VITE_SPOTIFY_CLIENT_SECRET` (server only — never expose in the frontend bundle)

The server calls Spotify from `/api/spotify`; no browser redirect URI is required for the current integration.

### Mailjet (email)

- `MAILJET_API_KEY`, `MAILJET_SECRET_KEY`
- Verify sender domain for `MAILJET_FROM_EMAIL` (default `noreply@setlist.kirknet.io`).

### Twilio (SMS / phone OTP, optional)

- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`

---

## Development Deployment (Docker on server)

Use this workflow when testing on your server before or alongside production.

### 1. Start PostgreSQL only

```bash
docker compose up -d db
docker compose ps
```

Verify the database is reachable from the host:

```bash
docker compose exec db psql -U setlistpro -d setlistpro -c 'SELECT 1'
# Or from the host (port 8543):
psql "postgresql://setlistpro:<password>@localhost:8543/setlistpro" -c 'SELECT 1'
```

### 2. Run database migrations

Before migrating, confirm lockfiles are present (each should be ~100KB+):

```bash
ls -la package-lock.json server/package-lock.json
```

If either file is missing, run `git pull` on the deployment branch — Docker cannot build without them.

```bash
docker compose --profile tools run --rm migrate
```

The `migrate` service builds only the server image (not the frontend), so it is faster and does not require the root `package-lock.json` to install frontend dependencies.

This applies SQL files in `server/migrations/` in order and records them in `_migrations`.

To re-run migrations locally without Docker:

```bash
cd server
DATABASE_URL="postgresql://setlistpro:<password>@localhost:8543/setlistpro" npm run migrate
```

### 3. Build and start the application

Verify lockfiles before building (each file should be hundreds of KB):

```bash
./scripts/verify-lockfiles.sh
docker compose build app
docker compose up -d app
```

### 4. Verify

```bash
# Health check (API)
curl -s http://localhost:8300/health | jq .

# Frontend (served by the same container)
curl -sI http://localhost:8300/ | head -5

# Logs
docker compose logs -f app
docker compose logs -f db
```

### 5. Development-oriented `.env` notes

- Set `NODE_ENV=development` only if you intentionally want extra dev CORS origins (see `DEV_TRUSTED_ORIGINS` in `.env.example`).
- For a dev hostname, add it to `TRUSTED_ORIGINS` and rebuild the app image if you change `VITE_*` values.

### 6. Stop / reset

```bash
docker compose down          # stop containers, keep DB volume
docker compose down -v       # WARNING: deletes PostgreSQL data volume
```

---

## Production Deployment

Production uses the same Compose file with production secrets and TLS in front of port **8300**.

### 1. Prepare production `.env`

```env
NODE_ENV=production
APP_URL=https://setlist.kirknet.io
API_URL=https://setlist.kirknet.io
BETTER_AUTH_URL=https://setlist.kirknet.io
VITE_API_URL=https://setlist.kirknet.io

APP_PORT=8300
PORT=8300
DB_PORT=8543

POSTGRES_USER=setlistpro
POSTGRES_PASSWORD=<strong-secret>
POSTGRES_DB=setlistpro
DATABASE_URL=postgresql://setlistpro:<strong-secret>@db:5432/setlistpro

BETTER_AUTH_SECRET=<strong-secret>
# ... Mailjet, Twilio, Google OAuth, etc.
```

Rebuild the app image whenever `VITE_*` variables change (they are embedded at build time).

### 2. Deploy services

```bash
docker compose pull   # if using a registry image in the future
docker compose build app
docker compose up -d db
docker compose --profile tools run --rm migrate
docker compose up -d app
```

### 3. Reverse proxy (nginx example)

Point **setlist.kirknet.io** to the app on localhost **8300**. Example server block:

```nginx
server {
    listen 443 ssl http2;
    server_name setlist.kirknet.io;

    # ssl_certificate / ssl_certificate_key — use certbot or your CA

    location / {
        proxy_pass http://127.0.0.1:8300;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /ws {
        proxy_pass http://127.0.0.1:8300;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }
}
```

Do **not** expose port 8543 publicly; restrict PostgreSQL to localhost or a private network.

### 4. Production checks

```bash
curl -s https://setlist.kirknet.io/health
curl -sI https://setlist.kirknet.io/
```

Confirm [Google OAuth redirect URIs](#google-oauth-better-auth) and Better Auth `trustedOrigins` include `https://setlist.kirknet.io` (configured automatically via `APP_URL` / `getTrustedOrigins()`).

### 5. Updates (rolling deploy)

```bash
git pull
docker compose build app
docker compose --profile tools run --rm migrate
docker compose up -d app
docker compose logs app --tail=50
```

---

## Port Reference

| Service | Host port | Container port | Notes |
|---------|-----------|----------------|-------|
| PostgreSQL | `8543` (`DB_PORT`) | `5432` | Host tools / backups |
| Application | `8300` (`APP_PORT`) | `8300` (`PORT`) | HTTP, API, static UI, `/ws` |

Inside the Docker network, the app connects to the database at `db:5432`, not `localhost:8543`.

---

## Local Development (without Docker)

```bash
# Terminal 1 — database (or use docker compose up -d db only)
# DATABASE_URL=postgresql://setlistpro:password@localhost:8543/setlistpro

cd server && npm install && npm run migrate && npm run dev

# Terminal 2 — frontend
cp .env.example .env   # set VITE_API_URL=http://localhost:3001
npm install && npm run dev
```

Frontend: http://localhost:5000  
API: http://localhost:3001  

Set `DEV_TRUSTED_ORIGINS=http://localhost:5000,http://localhost:3001` in `server/.env` if needed.

---

## Troubleshooting

| Symptom | Check |
|---------|--------|
| App exits on start | `docker compose logs app` — missing `DATABASE_URL` or DB not healthy |
| 401 / CORS errors | `APP_URL`, `API_URL`, and `TRUSTED_ORIGINS` match the browser URL |
| Blank UI | Rebuild after changing `VITE_*`; confirm `dist/index.html` exists in the image |
| Migrations fail | DB credentials; run `docker compose --profile tools run --rm migrate` |
| Frontend `npm ci` / lockfile errors | Run `./scripts/verify-lockfiles.sh`. Ensure `package-lock.json` is ~350KB+ (`git pull`). Docker uses `npm install` with lockfile validation. |
| WebSocket disconnects | Proxy must forward `Upgrade` headers on `/ws` |
| `ERR_MODULE_NOT_FOUND` `@opentelemetry/api` | Rebuild app image after `git pull` (runtime uses pruned `node_modules` from build stage) |

---

## File Reference

| File | Role |
|------|------|
| `.env.example` | Template for all environment variables |
| `Dockerfile` | Multi-stage build (frontend + server → single Node image) |
| `docker-compose.yml` | `db`, `app`, and optional `migrate` services |
| `server/migrations/*.sql` | Schema migrations |
| `server/src/db/migrate.ts` | Migration runner |
