/** Resolved API base URL (no trailing slash). Empty env uses same-origin in the browser. */
export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL as string | undefined;
  if (configured?.trim()) {
    return configured.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return '';
}

/** WebSocket base URL derived from the API base. */
export function getWsBaseUrl(): string {
  const api = getApiBaseUrl();
  if (api) {
    return api.replace(/^http/, 'ws');
  }
  if (typeof window !== 'undefined') {
    return window.location.origin.replace(/^http/, 'ws');
  }
  return 'ws://localhost:3001';
}
