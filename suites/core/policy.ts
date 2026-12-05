import type { ProbeRule } from "./config.js";
import type { BlockedRequest, Environment, PolicyMode, SuiteId } from "./types.js";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export class PolicyViolationError extends Error {
  readonly method: string;
  readonly url: string;
  constructor(method: string, url: string, reason: string) {
    super(`Production read-only policy blocked ${method} ${url}: ${reason}`);
    this.name = "PolicyViolationError";
    this.method = method;
    this.url = url;
  }
}

export type PolicyDecision = { allowed: true } | { allowed: false; reason: string };

export type PolicyRequest = { method: string; url: string; body?: string | null };

function globToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000");
  return new RegExp(`^${escaped.replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*")}$`);
}

/** True when a GraphQL request body carries only queries (no `mutation` / `subscription`). */
export function isReadOnlyGraphqlBody(body: string | null | undefined): boolean {
  if (body === undefined || body === null || body.trim() === "") return false;
  let documents: string[] = [];
  try {
    const parsed: unknown = JSON.parse(body);
    const entries = Array.isArray(parsed) ? parsed : [parsed];
    for (const entry of entries) {
      if (typeof entry !== "object" || entry === null) return false;
      const query = (entry as { query?: unknown }).query;
      if (typeof query !== "string") return false;
      documents.push(query);
    }
  } catch {
    return false;
  }
  if (documents.length === 0) return false;
  documents = documents.map((doc) => doc.replace(/#[^\n]*/g, "").replace(/"(?:[^"\\]|\\.)*"/g, '""'));
  return documents.every((doc) => !/\b(mutation|subscription)\b/i.test(doc));
}

/**
 * Deterministic environment safety guard. On `prod` every mutating HTTP
 * method is refused unless it matches an explicitly allowlisted read-safe
 * probe (login / token exchange) or is a GraphQL query-only POST. The same
 * guard backs the API client and the Playwright route interceptor.
 */
export class EnvironmentPolicy {
  readonly environment: Environment;
  readonly mode: PolicyMode;
  private readonly baseOrigin: string;
  private readonly probes: { method: string; pattern: RegExp }[];
  private readonly graphqlPath: string;
  private readonly blocked: BlockedRequest[] = [];

  constructor(options: {
    environment: Environment;
    baseUrl: string;
    readSafeProbes: ProbeRule[];
    graphqlPath: string;
  }) {
    this.environment = options.environment;
    this.mode = options.environment === "prod" ? "read-only" : "full-crud";
    this.baseOrigin = new URL(options.baseUrl).origin;
    this.graphqlPath = options.graphqlPath;
    this.probes = options.readSafeProbes.map((rule) => ({
      method: rule.method,
      pattern: globToRegExp(rule.pathPattern),
    }));
  }

  get isReadOnly(): boolean {
    return this.mode === "read-only";
  }

  evaluate(request: PolicyRequest): PolicyDecision {
    const method = request.method.toUpperCase();
    if (!this.isReadOnly || !MUTATING_METHODS.has(method)) return { allowed: true };

    let parsed: URL;
    try {
      parsed = new URL(request.url, this.baseOrigin);
    } catch {
      return { allowed: false, reason: "unparseable URL for a mutating request" };
    }
    const pathname = parsed.pathname;

    if (method === "POST" && pathname === this.graphqlPath) {
      return isReadOnlyGraphqlBody(request.body)
        ? { allowed: true }
        : { allowed: false, reason: "GraphQL mutation or unparseable GraphQL body on prod" };
    }

    if (parsed.origin === this.baseOrigin) {
      for (const probe of this.probes) {
        if (probe.method === method && probe.pattern.test(pathname)) return { allowed: true };
      }
    }
    return { allowed: false, reason: `${method} is a mutating method and prod is read-only` };
  }

  /** Throws {@link PolicyViolationError} and records the attempt when blocked. */
  assertAllowed(request: PolicyRequest, source: BlockedRequest["source"]): void {
    const decision = this.evaluate(request);
    if (decision.allowed) return;
    this.record(request, source, decision.reason);
    throw new PolicyViolationError(request.method.toUpperCase(), request.url, decision.reason);
  }

  record(request: PolicyRequest, source: BlockedRequest["source"], reason: string): void {
    this.blocked.push({
      method: request.method.toUpperCase(),
      url: request.url,
      source,
      reason,
      at: new Date().toISOString(),
    });
  }

  get blockedRequests(): BlockedRequest[] {
    return [...this.blocked];
  }
}

/** Suite-level policy: which suites may run with writes on each environment. */
export function suiteWriteDecision(
  suite: SuiteId,
  environment: Environment,
  requestedMode: "auto" | "full" | "read-only",
): { mode: "full" | "read-only"; violation?: string } {
  if (environment !== "prod") {
    return { mode: requestedMode === "read-only" ? "read-only" : "full" };
  }
  if (requestedMode === "full") {
    return {
      mode: "read-only",
      violation: `Refused: ${suite} write workflow requested on prod. Production allows read-only and synthetic checks only.`,
    };
  }
  return { mode: "read-only" };
}
