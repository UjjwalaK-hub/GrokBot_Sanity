import type {
  Environment,
  HistoryComparison,
  HistoryVerdict,
  SuiteId,
  SuiteRunResult,
  SuiteStatus,
  TargetKind,
} from "./types.js";
import { SUITES } from "./types.js";

/** Structural subset of `ctx.host.kv`, so tests can pass an in-memory store. */
export type KvStore = {
  get(key: string): Promise<unknown>;
  put(key: string, value: never): Promise<void>;
};

export type RunSummary = {
  runId: string;
  at: string;
  status: SuiteStatus;
  passRate: number;
  total: number;
  failed: number;
  durationMs: number;
  failureSignatures: string[];
};

type HistoryRecord = { runs: RunSummary[] };

export const HISTORY_CAP = 30;
const WINDOW = 10;

export function historyKey(environment: Environment, kind: TargetKind, suite: SuiteId): string {
  return `sanity/v1/history/${environment}/${kind}/${suite}`;
}

async function readRecord(kv: KvStore, key: string): Promise<HistoryRecord> {
  const value = await kv.get(key);
  if (typeof value === "object" && value !== null && Array.isArray((value as HistoryRecord).runs)) {
    return value as HistoryRecord;
  }
  return { runs: [] };
}

function isFailing(status: SuiteStatus): boolean {
  return status === "failed" || status === "error";
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function compareRuns(previous: RunSummary[], current: RunSummary): HistoryComparison {
  const window = previous.slice(-WINDOW);
  const last = window.at(-1);
  const current_ = new Set(current.failureSignatures);
  const lastSigs = new Set(last?.failureSignatures ?? []);

  const recurringFailures = [...current_].filter((sig) => lastSigs.has(sig));
  const resolvedFailures = [...lastSigs].filter((sig) => !current_.has(sig));
  const intermittentFailures = [...current_].filter(
    (sig) => !lastSigs.has(sig) && window.some((run) => run.failureSignatures.includes(sig)),
  );
  const newFailures = [...current_].filter((sig) => !window.some((run) => run.failureSignatures.includes(sig)));

  const statuses = [...window.map((run) => run.status), current.status];
  let consecutiveFailures = 0;
  for (let index = statuses.length - 1; index >= 0 && isFailing(statuses[index]!); index -= 1) {
    consecutiveFailures += 1;
  }
  let flips = 0;
  const recent = statuses.slice(-6);
  for (let index = 1; index < recent.length; index += 1) {
    if (isFailing(recent[index]!) !== isFailing(recent[index - 1]!)) flips += 1;
  }

  const rates = [...window.map((run) => run.passRate), current.passRate];
  const recentPassRate = rates.length === 0 ? null : round(rates.reduce((sum, rate) => sum + rate, 0) / rates.length);

  let verdict: HistoryVerdict;
  if (last === undefined) {
    verdict = "first_run";
  } else if (!isFailing(current.status)) {
    verdict = isFailing(last.status) ? "recovered" : "stable_pass";
  } else if (current_.size > 0 && intermittentFailures.length === current_.size) {
    verdict = "flaky";
  } else if (flips >= 3 && newFailures.length === 0) {
    verdict = "flaky";
  } else if (recurringFailures.length > 0 || (isFailing(last.status) && newFailures.length === 0)) {
    verdict = "persistent_failure";
  } else {
    verdict = "new_failure";
  }

  return {
    verdict,
    previousStatus: last?.status ?? null,
    consecutiveFailures,
    newFailures,
    recurringFailures,
    resolvedFailures,
    intermittentFailures,
    recentPassRate,
    runsConsidered: window.length,
  };
}

export function summarize(result: SuiteRunResult): RunSummary {
  const signatures = new Set<string>();
  for (const check of result.checks) {
    if (check.status === "fail" && check.failureSignature !== undefined) signatures.add(check.failureSignature);
  }
  return {
    runId: result.runId,
    at: result.finishedAt,
    status: result.status,
    passRate: result.summary.passRate,
    total: result.summary.total,
    failed: result.summary.failed,
    durationMs: result.durationMs,
    failureSignatures: [...signatures].sort(),
  };
}

/**
 * Appends the run to `ctx.host.kv` and returns the comparison with the
 * previous runs. Policy refusals never touch the target, so they are not
 * recorded as stability data.
 */
export async function recordRun(kv: KvStore, result: SuiteRunResult): Promise<HistoryComparison | undefined> {
  if (result.status === "policy_violation") return undefined;
  const key = historyKey(result.environment, result.target.kind, result.suite);
  const record = await readRecord(kv, key);
  const summary = summarize(result);
  const comparison = compareRuns(record.runs, summary);
  const runs = [...record.runs, summary].slice(-HISTORY_CAP);
  await kv.put(key, { runs } as never);
  return comparison;
}

export type SuiteHistory = {
  suite: SuiteId;
  environment: Environment;
  targetKind: TargetKind;
  runs: RunSummary[];
  stats: {
    totalRuns: number;
    passRate: number | null;
    lastStatus: SuiteStatus | null;
    lastGreenAt: string | null;
    consecutiveFailures: number;
    flakySignatures: string[];
    persistentSignatures: string[];
  };
};

function signatureStats(runs: RunSummary[]): { flaky: string[]; persistent: string[] } {
  const all = new Set(runs.flatMap((run) => run.failureSignatures));
  const flaky: string[] = [];
  const persistent: string[] = [];
  for (const sig of all) {
    const pattern = runs.map((run) => run.failureSignatures.includes(sig));
    let tail = 0;
    for (let index = pattern.length - 1; index >= 0 && pattern[index]; index -= 1) tail += 1;
    const firstFail = pattern.indexOf(true);
    const gaps = pattern.slice(firstFail).some((failed) => !failed);
    if (tail >= 2 && !gaps) persistent.push(sig);
    else if (gaps && pattern.filter(Boolean).length >= 2) flaky.push(sig);
    else if (tail >= 2) persistent.push(sig);
  }
  return { flaky: flaky.sort(), persistent: persistent.sort() };
}

export async function readHistory(
  kv: KvStore,
  query: { environment: Environment; suite?: SuiteId; targetKind: TargetKind; limit: number },
): Promise<SuiteHistory[]> {
  const suites = query.suite === undefined ? [...SUITES] : [query.suite];
  const out: SuiteHistory[] = [];
  for (const suite of suites) {
    const record = await readRecord(kv, historyKey(query.environment, query.targetKind, suite));
    const runs = record.runs.slice(-query.limit);
    const lastGreen = [...record.runs].reverse().find((run) => run.status === "passed");
    let consecutiveFailures = 0;
    for (let index = record.runs.length - 1; index >= 0 && isFailing(record.runs[index]!.status); index -= 1) {
      consecutiveFailures += 1;
    }
    const { flaky, persistent } = signatureStats(runs);
    out.push({
      suite,
      environment: query.environment,
      targetKind: query.targetKind,
      runs,
      stats: {
        totalRuns: record.runs.length,
        passRate: runs.length === 0 ? null : round(runs.reduce((sum, run) => sum + run.passRate, 0) / runs.length),
        lastStatus: record.runs.at(-1)?.status ?? null,
        lastGreenAt: lastGreen?.at ?? null,
        consecutiveFailures,
        flakySignatures: flaky,
        persistentSignatures: persistent,
      },
    });
  }
  return out;
}
