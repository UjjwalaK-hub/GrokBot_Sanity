// Every type returned from a tool is a `type` alias (never an `interface`) so
// tool results stay JSON-shaped for the Agent SDK.

export const ENVIRONMENTS = ["preprod", "prod"] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

export const ROLES = ["creator", "reviewer", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const SUITES = ["smoke", "ui-sanity", "functional", "api-sanity"] as const;
export type SuiteId = (typeof SUITES)[number];

export type CheckStatus = "pass" | "fail" | "skip" | "blocked";

export type JsonPrimitive = string | number | boolean | null;
export type Json = JsonPrimitive | Json[] | { [key: string]: Json };
export type JsonRecord = { [key: string]: Json };

export type CheckResult = {
  id: string;
  name: string;
  status: CheckStatus;
  durationMs: number;
  role?: Role;
  details?: string;
  /** Raw facts for AI triage (HTTP status, missing selectors, console errors…). */
  signals?: JsonRecord;
  /** Stable, id-free string used to compare failures across runs. */
  failureSignature?: string;
};

export type BlockedRequest = {
  method: string;
  url: string;
  source: "api-client" | "browser";
  reason: string;
  at: string;
};

export type PolicyMode = "full-crud" | "read-only";

export type TargetKind = "live" | "mock";

export type SuiteStatus = "passed" | "failed" | "policy_violation" | "error";

export type HistoryVerdict =
  | "first_run"
  | "stable_pass"
  | "recovered"
  | "new_failure"
  | "persistent_failure"
  | "flaky";

export type HistoryComparison = {
  verdict: HistoryVerdict;
  previousStatus: SuiteStatus | null;
  consecutiveFailures: number;
  newFailures: string[];
  recurringFailures: string[];
  resolvedFailures: string[];
  intermittentFailures: string[];
  recentPassRate: number | null;
  runsConsidered: number;
};

export type SuiteRunResult = {
  suite: SuiteId;
  environment: Environment;
  runId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  status: SuiteStatus;
  target: { baseUrl: string; kind: TargetKind; warning?: string };
  policy: { mode: PolicyMode; blockedRequests: BlockedRequest[]; violation?: string };
  summary: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    blocked: number;
    passRate: number;
  };
  checks: CheckResult[];
  notes: string[];
  history?: HistoryComparison;
};
