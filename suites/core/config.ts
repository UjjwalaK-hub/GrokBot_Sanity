import os from "node:os";
import path from "node:path";
import type { Environment, Role, TargetKind } from "./types.js";
import { ROLES } from "./types.js";

export type EnvSource = Record<string, string | undefined>;

export type RoleCredentials = {
  username?: string;
  password?: string;
  token?: string;
};

export type LoginFlowConfig = {
  loginPath: string;
  usernameSelector: string;
  passwordSelector: string;
  submitSelector: string;
  successUrlPattern: string;
  sessionCookieName: string;
};

export type ProbeRule = { method: string; pathPattern: string };

export type Budgets = {
  smokeLatencyMs: number;
  apiP95Ms: number;
  apiLatencySamples: number;
  navigationTimeoutMs: number;
  requestTimeoutMs: number;
};

export type TargetConfig = {
  environment: Environment;
  baseUrl: string;
  kind: TargetKind;
  warning?: string;
  credentials: Record<Role, RoleCredentials>;
  login: LoginFlowConfig;
  paths: { shell: string; health: string; token: string; me: string; graphql: string };
  shellMarker: string;
  budgets: Budgets;
  storageStateDir: string;
  storageStateMaxAgeMs: number;
  readSafeProbes: ProbeRule[];
};

export const MOCK_CREDENTIALS: Record<Role, RoleCredentials> = {
  creator: { username: "creator", password: "creator-pass" },
  reviewer: { username: "reviewer", password: "reviewer-pass" },
  admin: { username: "admin", password: "admin-pass" },
};

/**
 * Login and token exchange are POSTs but do not change product data, so prod
 * allows them by default. GraphQL POSTs are handled separately by the policy
 * (queries allowed, mutations blocked).
 */
export const DEFAULT_READ_SAFE_PROBES = "POST /auth/login,POST /auth/token";

export function envUrlKey(environment: Environment): string {
  return environment === "prod" ? "BTS_PROD_URL" : "BTS_PREPROD_URL";
}

export function roleEnvPrefix(environment: Environment, role: Role): string {
  return `BTS_${environment.toUpperCase()}_${role.toUpperCase()}`;
}

function num(env: EnvSource, key: string, fallback: number): number {
  const raw = env[key];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function str(env: EnvSource, key: string, fallback: string): string {
  const raw = env[key];
  return raw === undefined || raw.trim() === "" ? fallback : raw.trim();
}

export function parseProbeRules(raw: string): ProbeRule[] {
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .map((entry) => {
      const [method = "", ...rest] = entry.split(/\s+/);
      return { method: method.toUpperCase(), pathPattern: rest.join(" ") || "/" };
    })
    .filter((rule) => rule.method.length > 0);
}

export function mockFallbackEnabled(env: EnvSource): boolean {
  const raw = (env.BTS_MOCK_FALLBACK ?? "true").trim().toLowerCase();
  return !["0", "false", "no", "off"].includes(raw);
}

export function configuredBaseUrl(environment: Environment, env: EnvSource): string | undefined {
  const raw = env[envUrlKey(environment)];
  if (raw === undefined || raw.trim() === "") return undefined;
  return raw.trim().replace(/\/+$/, "");
}

export function loadTargetConfig(
  environment: Environment,
  baseUrl: string,
  kind: TargetKind,
  env: EnvSource = process.env,
  warning?: string,
): TargetConfig {
  const credentials = {} as Record<Role, RoleCredentials>;
  for (const role of ROLES) {
    const prefix = roleEnvPrefix(environment, role);
    const fromEnv: RoleCredentials = {
      username: env[`${prefix}_USERNAME`]?.trim() || undefined,
      password: env[`${prefix}_PASSWORD`] || undefined,
      token: env[`${prefix}_TOKEN`]?.trim() || undefined,
    };
    const hasAny = fromEnv.username !== undefined || fromEnv.token !== undefined;
    credentials[role] = !hasAny && kind === "mock" ? { ...MOCK_CREDENTIALS[role] } : fromEnv;
  }

  return {
    environment,
    baseUrl,
    kind,
    warning,
    credentials,
    login: {
      loginPath: str(env, "BTS_LOGIN_PATH", "/login"),
      usernameSelector: str(env, "BTS_LOGIN_USERNAME_SELECTOR", "#username"),
      passwordSelector: str(env, "BTS_LOGIN_PASSWORD_SELECTOR", "#password"),
      submitSelector: str(env, "BTS_LOGIN_SUBMIT_SELECTOR", "button[type=submit]"),
      successUrlPattern: str(env, "BTS_LOGIN_SUCCESS_URL", "**/studio**"),
      sessionCookieName: str(env, "BTS_SESSION_COOKIE", "bts_session"),
    },
    paths: {
      shell: str(env, "BTS_SHELL_PATH", "/"),
      health: str(env, "BTS_HEALTH_PATH", "/api/health"),
      token: str(env, "BTS_TOKEN_PATH", "/auth/token"),
      me: str(env, "BTS_ME_PATH", "/api/v1/me"),
      graphql: str(env, "BTS_GRAPHQL_PATH", "/graphql"),
    },
    shellMarker: str(env, "BTS_SHELL_MARKER", "BTS Studio"),
    budgets: {
      smokeLatencyMs: num(env, "BTS_SMOKE_LATENCY_BUDGET_MS", 1500),
      apiP95Ms: num(env, "BTS_API_P95_BUDGET_MS", 800),
      apiLatencySamples: Math.min(50, Math.round(num(env, "BTS_API_LATENCY_SAMPLES", 5))),
      navigationTimeoutMs: num(env, "BTS_NAV_TIMEOUT_MS", 15_000),
      requestTimeoutMs: num(env, "BTS_REQUEST_TIMEOUT_MS", 10_000),
    },
    storageStateDir: str(
      env,
      "BTS_STORAGE_STATE_DIR",
      path.join(os.tmpdir(), "grokbot-sanity", "auth"),
    ),
    storageStateMaxAgeMs: num(env, "BTS_STORAGE_STATE_MAX_AGE_MIN", 30) * 60_000,
    readSafeProbes: parseProbeRules(str(env, "BTS_PROD_READ_SAFE_PROBES", DEFAULT_READ_SAFE_PROBES)),
  };
}

export function hasCredentials(creds: RoleCredentials): boolean {
  return creds.token !== undefined || (creds.username !== undefined && creds.password !== undefined);
}
