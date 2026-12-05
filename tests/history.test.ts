import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareRuns, HISTORY_CAP, historyKey, readHistory, recordRun, type RunSummary } from "../suites/core/history.js";
import { signature } from "../suites/core/run.js";
import type { SuiteRunResult } from "../suites/core/types.js";
import { memoryKv } from "./helpers.js";

function run(status: RunSummary["status"], sigs: string[] = [], index = 0): RunSummary {
  return {
    runId: `r${index}`,
    at: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
    status,
    passRate: status === "passed" ? 1 : 0.5,
    total: 4,
    failed: sigs.length,
    durationMs: 10,
    failureSignatures: sigs,
  };
}

function result(status: SuiteRunResult["status"], failing: string[] = []): SuiteRunResult {
  return {
    suite: "smoke",
    environment: "preprod",
    runId: `run-${Math.random()}`,
    startedAt: new Date().toISOString(),
    finishedAt: new Date().toISOString(),
    durationMs: 5,
    status,
    target: { baseUrl: "http://x", kind: "live" },
    policy: { mode: "full-crud", blockedRequests: [] },
    summary: { total: 2, passed: 2 - failing.length, failed: failing.length, skipped: 0, blocked: 0, passRate: failing.length ? 0.5 : 1 },
    checks: failing.map((id) => ({ id, name: id, status: "fail" as const, durationMs: 1, failureSignature: `${id}: boom` })),
    notes: [],
  };
}

describe("compareRuns", () => {
  it("detects first run, stable pass, and recovery", () => {
    assert.equal(compareRuns([], run("passed")).verdict, "first_run");
    assert.equal(compareRuns([run("passed")], run("passed")).verdict, "stable_pass");
    assert.equal(compareRuns([run("failed", ["a"])], run("passed")).verdict, "recovered");
  });

  it("detects new and persistent failures", () => {
    const fresh = compareRuns([run("passed"), run("passed")], run("failed", ["a"]));
    assert.equal(fresh.verdict, "new_failure");
    assert.deepEqual(fresh.newFailures, ["a"]);
    const persistent = compareRuns([run("passed"), run("failed", ["a"])], run("failed", ["a"]));
    assert.equal(persistent.verdict, "persistent_failure");
    assert.equal(persistent.consecutiveFailures, 2);
    assert.deepEqual(persistent.recurringFailures, ["a"]);
  });

  it("detects flakes from intermittent signatures", () => {
    const history = [run("failed", ["a"], 1), run("passed", [], 2), run("failed", ["a"], 3), run("passed", [], 4)];
    const comparison = compareRuns(history, run("failed", ["a"], 5));
    assert.equal(comparison.verdict, "flaky");
    assert.deepEqual(comparison.intermittentFailures, ["a"]);
  });
});

describe("recordRun / readHistory", () => {
  it("stores summaries in kv, caps them, and compares consecutive runs", async () => {
    const kv = memoryKv();
    assert.equal((await recordRun(kv, result("passed")))?.verdict, "first_run");
    assert.equal((await recordRun(kv, result("failed", ["health"])))?.verdict, "new_failure");
    assert.equal((await recordRun(kv, result("failed", ["health"])))?.verdict, "persistent_failure");
    assert.equal((await recordRun(kv, result("passed")))?.verdict, "recovered");
    for (let index = 0; index < HISTORY_CAP + 5; index += 1) await recordRun(kv, result("passed"));
    const stored = kv.data.get(historyKey("preprod", "live", "smoke")) as { runs: unknown[] };
    assert.equal(stored.runs.length, HISTORY_CAP);
  });

  it("does not record policy refusals", async () => {
    const kv = memoryKv();
    assert.equal(await recordRun(kv, result("policy_violation")), undefined);
    assert.equal(kv.data.size, 0);
  });

  it("reports pass rate, last green, flaky and persistent signatures", async () => {
    const kv = memoryKv();
    await recordRun(kv, result("failed", ["ui"]));
    await recordRun(kv, result("passed"));
    await recordRun(kv, result("failed", ["ui", "health"]));
    await recordRun(kv, result("failed", ["health"]));
    const [smoke] = await readHistory(kv, { environment: "preprod", suite: "smoke", targetKind: "live", limit: 10 });
    assert.ok(smoke);
    assert.equal(smoke.stats.totalRuns, 4);
    assert.equal(smoke.stats.lastStatus, "failed");
    assert.equal(smoke.stats.consecutiveFailures, 2);
    assert.ok(smoke.stats.lastGreenAt);
    assert.deepEqual(smoke.stats.persistentSignatures, ["health: boom"]);
    assert.deepEqual(smoke.stats.flakySignatures, ["ui: boom"]);
    const all = await readHistory(kv, { environment: "preprod", targetKind: "live", limit: 5 });
    assert.equal(all.length, 4);
  });
});

describe("signature", () => {
  it("strips ids, synthetic names, and timings", () => {
    const a = signature("x", "item grokbot-sanity-functional-preprod-abc123 failed after 1234ms id 3f2b8c1e-1111-2222-3333-444455556666");
    const b = signature("x", "item grokbot-sanity-functional-preprod-zzz999 failed after 98ms id 00000000-aaaa-bbbb-cccc-dddddddddddd");
    assert.equal(a, b);
    assert.equal(signature("x", "http 503"), "x: http 503");
  });
});
