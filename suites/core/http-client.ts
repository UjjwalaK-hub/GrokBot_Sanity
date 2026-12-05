import type { RoleCredentials, TargetConfig } from "./config.js";
import { hasCredentials } from "./config.js";
import type { EnvironmentPolicy } from "./policy.js";
import type { Role } from "./types.js";

export type HttpResponse = {
  method: string;
  url: string;
  status: number;
  ok: boolean;
  durationMs: number;
  contentType: string;
  text: string;
  json: unknown;
};

export class HttpNetworkError extends Error {
  readonly code: string;
  readonly method: string;
  readonly url: string;
  readonly durationMs: number;
  constructor(method: string, url: string, code: string, message: string, durationMs: number) {
    super(`${method} ${url} failed: ${code} ${message}`);
    this.name = "HttpNetworkError";
    this.code = code;
    this.method = method;
    this.url = url;
    this.durationMs = durationMs;
  }
}

export type RequestOptions = {
  token?: string;
  json?: unknown;
  headers?: Record<string, string>;
};

/**
 * Fetch wrapper whose every request passes through {@link EnvironmentPolicy}
 * before it reaches the network, so a prod run cannot send a write.
 */
export class GuardedHttpClient {
  readonly baseUrl: string;
  readonly policy: EnvironmentPolicy;
  private readonly timeoutMs: number;

  constructor(options: { baseUrl: string; policy: EnvironmentPolicy; timeoutMs: number }) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.policy = options.policy;
    this.timeoutMs = options.timeoutMs;
  }

  resolve(pathOrUrl: string): string {
    return /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : `${this.baseUrl}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
  }

  async request(method: string, pathOrUrl: string, options: RequestOptions = {}): Promise<HttpResponse> {
    const upper = method.toUpperCase();
    const url = this.resolve(pathOrUrl);
    const body = options.json === undefined ? undefined : JSON.stringify(options.json);
    this.policy.assertAllowed({ method: upper, url, body }, "api-client");

    const headers: Record<string, string> = { accept: "application/json, text/html;q=0.9, */*;q=0.5", ...options.headers };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (options.token !== undefined) headers.authorization = `Bearer ${options.token}`;

    const started = performance.now();
    let response: Response;
    try {
      response = await fetch(url, {
        method: upper,
        headers,
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const durationMs = Math.round(performance.now() - started);
      const cause = (error as { cause?: { code?: string } }).cause;
      const name = (error as Error).name;
      const code = cause?.code ?? (name === "TimeoutError" || name === "AbortError" ? "ETIMEDOUT" : "ENETWORK");
      throw new HttpNetworkError(upper, url, code, (error as Error).message, durationMs);
    }
    const text = await response.text();
    const durationMs = Math.round(performance.now() - started);
    const contentType = response.headers.get("content-type") ?? "";
    let json: unknown = undefined;
    if (contentType.includes("json") && text.length > 0) {
      try {
        json = JSON.parse(text);
      } catch {
        json = undefined;
      }
    }
    return { method: upper, url, status: response.status, ok: response.ok, durationMs, contentType, text, json };
  }

  get(path: string, options?: RequestOptions): Promise<HttpResponse> {
    return this.request("GET", path, options);
  }

  post(path: string, json?: unknown, options: RequestOptions = {}): Promise<HttpResponse> {
    return this.request("POST", path, { ...options, json });
  }

  delete(path: string, options?: RequestOptions): Promise<HttpResponse> {
    return this.request("DELETE", path, options);
  }
}

export class AuthError extends Error {
  readonly role: Role;
  readonly status: number | null;
  constructor(role: Role, status: number | null, message: string) {
    super(message);
    this.name = "AuthError";
    this.role = role;
    this.status = status;
  }
}

/** Resolves and caches one API bearer token per role for the length of a run. */
export class RoleTokenProvider {
  private readonly cache = new Map<Role, string>();
  constructor(
    private readonly client: GuardedHttpClient,
    private readonly config: TargetConfig,
  ) {}

  credentialsFor(role: Role): RoleCredentials {
    return this.config.credentials[role];
  }

  isConfigured(role: Role): boolean {
    return hasCredentials(this.credentialsFor(role));
  }

  async token(role: Role): Promise<string> {
    const cached = this.cache.get(role);
    if (cached !== undefined) return cached;
    const creds = this.credentialsFor(role);
    if (creds.token !== undefined) {
      this.cache.set(role, creds.token);
      return creds.token;
    }
    if (creds.username === undefined || creds.password === undefined) {
      throw new AuthError(role, null, `No credentials configured for role ${role}.`);
    }
    const response = await this.client.post(this.config.paths.token, {
      username: creds.username,
      password: creds.password,
    });
    const token = (response.json as { token?: unknown } | undefined)?.token;
    if (!response.ok || typeof token !== "string") {
      throw new AuthError(role, response.status, `Token exchange for ${role} failed with HTTP ${response.status}.`);
    }
    this.cache.set(role, token);
    return token;
  }
}
