import { startMockStudio } from "../mock/bts-studio.js";
import { loadUiRoutes } from "./catalog.js";
import {
  configuredBaseUrl,
  envUrlKey,
  loadTargetConfig,
  mockFallbackEnabled,
  type EnvSource,
  type TargetConfig,
} from "./core/config.js";
import { recordRun, type KvStore } from "./core/history.js";
import { suiteWriteDecision } from "./core/policy.js";
import { createSuiteContext, finishSuite } from "./core/run.js";
import type { Environment, Role, SuiteId, SuiteRunResult } from "./core/types.js";
import { ROLES } from "./core/types.js";
import { runApiSanity } from "./api-sanity.js";
import { runFunctional, type FunctionalDriver } from "./functional.js";
import { runSmoke } from "./smoke.js";
import { runUiSanity } from "./ui-sanity.js";

export type SuiteRequest = {
  environment: Environment;
  roles?: Role[];
  /** Functional suite only: `auto` = full CRUD on preprod, read-only on prod. */
  mode?: "auto" | "full" | "read-only";
  driver?: FunctionalDriver;
};

export type SuiteDeps = {
  env?: EnvSource;
  kv?: KvStore;
  /** Use this base URL instead of the environment variable (tests). */
  baseUrlOverride?: string;
};

type Resolved = { config: TargetConfig; release: () => Promise<void> } | { error: string };

async function resolveTarget(environment: Environment, deps: SuiteDeps): Promise<Resolved> {
  const env = deps.env ?? process.env;
  const live = deps.baseUrlOverride ?? configuredBaseUrl(environment, env);
  if (live !== undefined) {
    return { config: loadTargetConfig(environment, live, "live", env), release: async () => undefined };
  }
  if (!mockFallbackEnabled(env)) {
    return { error: `${envUrlKey(environment)} is not set and BTS_MOCK_FALLBACK is disabled.` };
  }
  const mock = await startMockStudio();
  const warning = `${envUrlKey(environment)} is not set; ran against the built-in mock BTS Studio. These results do not describe the real ${environment} environment.`;
  return {
    config: loadTargetConfig(environment, mock.url, "mock", env, warning),
    release: () => mock.close(),
  };
}

function notConfigured(suite: SuiteId, environment: Environment, message: string): SuiteRunResult {
  const now = new Date().toISOString();
  return {
    suite,
    environment,
    runId: `${suite}-${environment}-unconfigured`,
    startedAt: now,
    finishedAt: now,
    durationMs: 0,
    status: "error",
    target: { baseUrl: "", kind: "live", warning: message },
    policy: { mode: environment === "prod" ? "read-only" : "full-crud", blockedRequests: [] },
    summary: { total: 0, passed: 0, failed: 0, skipped: 0, blocked: 0, passRate: 0 },
    checks: [],
    notes: [message],
  };
}

/** Runs one sanity suite end to end and records its summary in `ctx.host.kv`. */
export async function executeSuite(suite: SuiteId, request: SuiteRequest, deps: SuiteDeps = {}): Promise<SuiteRunResult> {
  const env = deps.env ?? process.env;
  const roles = request.roles && request.roles.length > 0 ? [...new Set(request.roles)] : [...ROLES];
  const decision = suiteWriteDecision(suite, request.environment, request.mode ?? "auto");

  const resolved = await resolveTarget(request.environment, deps);
  if ("error" in resolved) return notConfigured(suite, request.environment, resolved.error);

  const ctx = createSuiteContext(suite, resolved.config);
  let result: SuiteRunResult;
  try {
    if (decision.violation !== undefined) {
      ctx.notes.push(decision.violation);
      result = finishSuite(ctx, { status: "policy_violation", violation: decision.violation });
    } else {
      if (suite === "smoke") await runSmoke(ctx, roles);
      else if (suite === "ui-sanity") await runUiSanity(ctx, roles, loadUiRoutes(env));
      else if (suite === "functional") await runFunctional(ctx, { mode: decision.mode, roles, driver: request.driver ?? "ui" });
      else await runApiSanity(ctx, roles);
      result = finishSuite(ctx);
    }
  } finally {
    await resolved.release();
  }

  if (deps.kv !== undefined) {
    try {
      result.history = await recordRun(deps.kv, result);
    } catch (error) {
      result.notes.push(`History not recorded: ${(error as Error).message}`);
    }
  }
  return result;
}

export type { SuiteRunResult } from "./core/types.js";
