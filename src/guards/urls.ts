import type { EnvConfig } from '../config/types';

/** `<PROD_BASE_URL>` and any other `<...>` token. */
export function containsPlaceholder(value: string): boolean {
  return /<[^>\s]+>/.test(value);
}

export function hostnameOf(raw: string): string | null {
  if (!raw || containsPlaceholder(raw)) return null;
  try {
    const withScheme = raw.includes('://') ? raw : `https://${raw}`;
    return new URL(withScheme).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return null;
  }
}

export function normalizeUrl(raw: string): string | null {
  if (!raw || containsPlaceholder(raw)) return null;
  try {
    const url = new URL(raw);
    url.hash = '';
    if (url.pathname !== '/' && url.pathname.endsWith('/')) url.pathname = url.pathname.replace(/\/+$/, '');
    return url.toString();
  } catch {
    return null;
  }
}

/** Compare two URLs, ignoring a single trailing slash and the hash. */
export function sameBaseUrl(actual: string, base: string): boolean {
  const left = normalizeUrl(actual);
  const right = normalizeUrl(base);
  if (!left || !right) return false;
  return left === right;
}

/** The first document may be the base URL or the login page (`/login` or `login_url`). */
export function isAllowedEntryUrl(actual: string, baseUrl: string, loginUrl: string): boolean {
  if (containsPlaceholder(actual)) return false;
  if (sameBaseUrl(actual, baseUrl)) return true;
  if (loginUrl && sameBaseUrl(actual, loginUrl)) return true;
  try {
    const actualUrl = new URL(actual);
    const base = new URL(baseUrl);
    if (actualUrl.hostname.toLowerCase() !== base.hostname.toLowerCase()) return false;
    const path = actualUrl.pathname.replace(/\/+$/, '') || '/';
    return path === '/login';
  } catch {
    return false;
  }
}

export function allowedHostSet(env: EnvConfig): Set<string> {
  const hosts = new Set<string>();
  for (const entry of env.allowed_hosts) {
    const host = hostnameOf(entry);
    if (host) hosts.add(host);
  }
  return hosts;
}

export function hostIsAllowed(host: string, env: EnvConfig): boolean {
  return allowedHostSet(env).has(host.toLowerCase());
}

/**
 * The other environment's application host is foreign.
 * Shared SSO hosts that appear in both allow-lists are not foreign.
 */
export function isForeignAppHost(host: string, other: EnvConfig | null): boolean {
  if (!other) return false;
  const foreign = hostnameOf(other.base_url);
  return foreign !== null && host.toLowerCase() === foreign;
}

export function isHttpUrl(raw: string): boolean {
  return /^https?:\/\//i.test(raw);
}

const SENSITIVE_QUERY = /token|code|secret|password|passwd|sig|signature|session|cookie/i;

/** Drop token-like query parameters. Never returns the raw secret. */
export function stripSensitiveUrl(raw: string): string {
  try {
    const url = new URL(raw);
    for (const key of [...url.searchParams.keys()]) {
      if (SENSITIVE_QUERY.test(key)) url.searchParams.set(key, '****');
    }
    url.hash = '';
    return url.toString();
  } catch {
    return raw.replace(/([?&][^=]+)=([^&]+)/g, '$1=****');
  }
}

export function urlPath(raw: string): string {
  try {
    return new URL(raw).pathname || '/';
  } catch {
    return raw;
  }
}
