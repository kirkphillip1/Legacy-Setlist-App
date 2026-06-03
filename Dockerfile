# =============================================================================
# SetlistPRO — multi-stage image: Vite frontend + Hono API in one container
# =============================================================================

# ── Stage 1: Frontend build ───────────────────────────────────────────────────
FROM node:20-alpine AS frontend-build

WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN set -eux; \
  node -e "const l=require('./package-lock.json'); if(!l.lockfileVersion) throw new Error('package-lock.json is missing lockfileVersion — use a full git clone with package-lock.json committed')"; \
  npm install --no-audit --no-fund

COPY tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src

ARG VITE_API_URL=
ARG VITE_SPOTIFY_CLIENT_ID=
ARG VITE_GOOGLE_CLIENT_ID=
ARG VITE_SENTRY_DSN=
ARG VITE_APPLE_APP_STORE_URL=
ARG VITE_GOOGLE_PLAY_STORE_URL=

ENV VITE_API_URL=$VITE_API_URL \
    VITE_SPOTIFY_CLIENT_ID=$VITE_SPOTIFY_CLIENT_ID \
    VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID \
    VITE_SENTRY_DSN=$VITE_SENTRY_DSN \
    VITE_APPLE_APP_STORE_URL=$VITE_APPLE_APP_STORE_URL \
    VITE_GOOGLE_PLAY_STORE_URL=$VITE_GOOGLE_PLAY_STORE_URL

RUN npm run build:docker

# ── Stage 2: Server build ─────────────────────────────────────────────────────
FROM node:20-alpine AS server-build

WORKDIR /app/server

COPY server/package.json server/package-lock.json server/.npmrc ./
RUN set -eux; \
  node -e "const l=require('./package-lock.json'); if(!l.lockfileVersion) throw new Error('server/package-lock.json is invalid')"; \
  npm install --no-audit --no-fund

COPY server/tsconfig.json ./
COPY server/src ./src
COPY server/migrations ./migrations

RUN npm run build

# ── Stage 2b: Migrations only (no frontend build) ─────────────────────────────
FROM server-build AS migrate
WORKDIR /app/server
CMD ["node", "dist/db/migrate.js"]

# ── Stage 3: Production runtime ───────────────────────────────────────────────
FROM node:20-alpine AS production

WORKDIR /app

ENV NODE_ENV=production \
    STATIC_DIR=/app/dist \
    SERVE_STATIC=true

COPY --from=frontend-build /app/dist ./dist
COPY --from=server-build /app/server/dist ./server/dist
COPY --from=server-build /app/server/package.json ./server/package.json
COPY --from=server-build /app/server/package-lock.json ./server/package-lock.json
COPY --from=server-build /app/server/migrations ./server/migrations
COPY server/.npmrc ./server/.npmrc

RUN cd server && npm install --omit=dev --no-audit --no-fund

EXPOSE 8300

CMD ["node", "server/dist/index.js"]
