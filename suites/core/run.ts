import { randomUUID } from "node:crypto";
import type { TargetConfig } from "./config.js";
import { AuthError, GuardedHttpClient, HttpNetworkError, RoleTokenProvider } from "./http-client.js";
import { EnvironmentPolicy, PolicyViolationError } from "./policy.js";
import type { CheckResult, JsonRecord, Role, SuiteId, SuiteRunResult, SuiteStatus } from "./types.js";

export type SuiteContext = {
  suite: SuiteId;
  runId: string;
  startedAt: Date;
  config: TargetConfig;
  policy: EnvironmentPolicy;
  http: GuardedHttpClient;
  tokens: RoleTokenProvider;
  checks: CheckResult[];
  notes: string[];
};

export function createSuiteContext(suite: SuiteId, config: TargetConfig): SuiteContext {
  const policy = new EnvironmentPolicy({
    environment: config.environment,
    baseUrl: config.baseUrl,
    readSafeProbes: config.readSafeProbes,
    graphqlPath: config.paths.graphql,
  });
  const http = new GuardedHttpClient({ baseUrl: config.baseUrl, policy, timeoutMs: config.budgets.requestTimeoutMs });
  return {
    suite,
    runId: `${suite}-${config.environment}-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`,
    startedAt: new Date(),
    config,
    policy,
    http,
    tokens: new RoleTokenProvider(http, config),
    checks: [],
    notes: [],
  };
}

/** Strips ids, numbers, and timestamps so the same failure compares equal across runs. */
export function signature(checkId: string, reason: string): string {
  const normalized = reason
    .toLowerCase()
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "<id>")
    .replace(/grokbot-sanity-[a-z0-9-]+/g, "<synthetic>")
    .replace(/\d{4}-\d{2}-\d{2}t[\d:.]+z?/g, "<ts>")
    .replace(/\b\d+(\.\d+)?ms\b/g, "<ms>")
    .replace(/\b\d{3,}\b/g, (match) => (match.length === 3 ? match : "<n>"))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  return `${checkId}: ${normalized}`;
}

export class CheckFailure extends Error {
  readonly signals: JsonRecord;
  readonly reason: string;
  constructor(reason: string, signals: JsonRecord = {}, details?: string) {
    super(details ?? reason);
    this.name = "CheckFailure";
    this.reason = reason;
    this.signals = signals;
  }
}

export type CheckOutcome = { details?: string; signals?: JsonRecord; status?: "pass" | "skip" };

/** Runs one check, timing it and turning errors into a structured result. */
export async function runCheck(
  ctx: SuiteContext,
  meta: { id: string; name: string; role?: Role },
  body: () => Promise<CheckOutcome | void>,
): Promise<CheckResult> {
  const started = performance.now();
  let result: CheckResult;
  try {
    const outcome = (await body()) ?? {};
    result = {
      id: meta.id,
      name: meta.name,
      role: meta.role,
      status: outcome.status ?? "pass",
      durationMs: Math.round(performance.now() - started),
      details: outcome.details,
      signals: outcome.signals,
    };
  } catch (error) {
    const durationMs = Math.round(performance.now() - started);
    if (error instanceof PolicyViolationError) {
      result = {
        id: meta.id,
        name: meta.name,
        role: meta.role,
        status: "blocked",
        durationMs,
        details: error.message,
        signals: { policy: "prod-read-only", method: error.method, url: error.url },
      };
    } else {
      let reason: string;
      let signals: JsonRecord;
      if (error instanceof CheckFailure) {
        reason = error.reason;
        signals = error.signals;
      } else if (error instanceof HttpNetworkError) {
        reason = `network ${error.code}`;
        signals = { kind: "network", networkCode: error.code, method: error.method, url: error.url };
      } else if (error instanceof AuthError) {
        reason = `auth failed for ${error.role} (http ${error.status ?? "none"})`;
        signals = { kind: "auth", role: error.role, httpStatus: error.status };
      } else {
        reason = (error as Error).message.split("\n")[0] ?? "unknown error";
        signals = { kind: "exception", errorName: (error as Error).name };
      }
      result = {
        id: meta.id,
        name: meta.name,
        role: meta.role,
        status: "fail",
        durationMs,
        details: (error as Error).message.split("\n")[0]?.slice(0, 500),
        signals,
        failureSignature: signature(meta.id, reason),
      };
    }
  }
  ctx.checks.push(result);
  return result;
}

export function skipCheck(ctx: SuiteContext, meta: { id: string; name: string; role?: Role }, details: string): void {
  ctx.checks.push({ id: meta.id, name: meta.name, role: meta.role, status: "skip", durationMs: 0, details });
}

export function finishSuite(ctx: SuiteContext, override?: { status?: SuiteStatus; violation?: string }): SuiteRunResult {
  const finished = new Date();
  const counts = { passed: 0, failed: 0, skipped: 0, blocked: 0 };
  for (const check of ctx.checks) {
    if (check.status === "pass") counts.passed += 1;
    else if (check.status === "fail") counts.failed += 1;
    else if (check.status === "skip") counts.skipped += 1;
    else counts.blocked += 1;
  }
  const executed = counts.passed + counts.failed;
  const passRate = executed === 0 ? 0 : Math.round((counts.passed / executed) * 1000) / 1000;
  let status: SuiteStatus = override?.status ?? (counts.failed > 0 ? "failed" : "passed");
  if (override?.status === undefined && executed === 0 && counts.blocked === 0) status = "error";
  if (override?.status === undefined && counts.blocked > 0 && counts.failed === 0) status = "policy_violation";
  return {
    suite: ctx.suite,
    environment: ctx.config.environment,
    runId: ctx.runId,
    startedAt: ctx.startedAt.toISOString(),
    finishedAt: finished.toISOString(),
    durationMs: finished.getTime() - ctx.startedAt.getTime(),
    status,
    target: { baseUrl: ctx.config.baseUrl, kind: ctx.config.kind, warning: ctx.config.warning },
    policy: { mode: ctx.policy.mode, blockedRequests: ctx.policy.blockedRequests, violation: override?.violation },
    summary: { total: ctx.checks.length, ...counts, passRate },
    checks: ctx.checks,
    notes: ctx.notes,
  };
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)]!;
}
