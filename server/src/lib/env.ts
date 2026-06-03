/**
 * Central server environment configuration.
 * Prefer APP_URL / API_URL; FRONTEND_URL and BETTER_AUTH_URL remain supported for compatibility.
 */

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProduction = nodeEnv === 'production';

export const env = {
  nodeEnv,
  isProduction,

  port: parseInt(process.env.PORT ?? process.env.APP_PORT ?? '3001', 10),

  appUrl:
    process.env.APP_URL ??
    process.env.FRONTEND_URL ??
    'https://setlist.kirknet.io',

  frontendUrl:
    process.env.FRONTEND_URL ??
    process.env.APP_URL ??
    'https://setlist.kirknet.io',

  apiUrl:
    process.env.API_URL ??
    process.env.BETTER_AUTH_URL ??
    (isProduction ? 'https://api.setlist.kirknet.io' : `http://localhost:${process.env.APP_PORT ?? process.env.PORT ?? '3001'}`),

  betterAuthUrl:
    process.env.BETTER_AUTH_URL ??
    process.env.API_URL ??
    (isProduction ? 'https://api.setlist.kirknet.io' : `http://localhost:${process.env.APP_PORT ?? process.env.PORT ?? '3001'}`),

  staticDir: process.env.STATIC_DIR ?? '',
  serveStatic: process.env.SERVE_STATIC !== 'false',

  dbPort: parseInt(process.env.DB_PORT ?? '5432', 10),
};

const CAPACITOR_ORIGINS = [
  'capacitor://localhost',
  'https://localhost',
  'com.kirknetllc.setlistpro://',
] as const;

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5000',
  `http://localhost:${env.port}`,
  'http://localhost:3001',
  'http://127.0.0.1:5000',
  `http://127.0.0.1:${env.port}`,
];

/** Origins allowed for CORS and Better Auth trustedOrigins. */
export function getTrustedOrigins(): string[] {
  const origins = new Set<string>([
    env.appUrl,
    env.frontendUrl,
    env.apiUrl,
    env.betterAuthUrl,
    ...CAPACITOR_ORIGINS,
  ]);

  const configured = process.env.TRUSTED_ORIGINS ?? process.env.ADDITIONAL_TRUSTED_ORIGINS;
  if (configured) {
    for (const o of configured.split(',')) {
      const trimmed = o.trim();
      if (trimmed) origins.add(trimmed);
    }
  }

  if (!isProduction) {
    const devOrigins = process.env.DEV_TRUSTED_ORIGINS ?? DEFAULT_DEV_ORIGINS.join(',');
    for (const o of devOrigins.split(',')) {
      const trimmed = o.trim();
      if (trimmed) origins.add(trimmed);
    }
  }

  return [...origins];
}
