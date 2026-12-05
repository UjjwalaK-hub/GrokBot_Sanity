import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { SYNTHETIC_PREFIX } from "../suites/functional.js";
import { executeSuite, type SuiteRequest } from "../suites/index.js";
import type { SuiteId } from "../suites/core/types.js";
import type { MockFaults } from "../mock/bts-studio.js";
import { check, failing, memoryKv, startHarness, type Harness, type MemoryKv } from "./helpers.js";

let harness: Harness | undefined;

async function runWith(
  faults: MockFaults,
  suite: SuiteId,
  request: SuiteRequest,
  options: { env?: Record<string, string>; kv?: MemoryKv } = {},
) {
  harness = await startHarness({ faults, env: options.env });
  return executeSuite(suite, request, { env: harness.env, kv: options.kv, baseUrlOverride: harness.studio.url });
}

afterEach(async () => {
  await harness?.close();
  harness = undefined;
});

describe("fault detection and triage evidence", () => {
  it("smoke flags a degraded health endpoint with failing dependencies", async () => {
    const result = await runWith({ healthDegraded: true }, "smoke", { environment: "prod" });
    assert.equal(result.status, "failed");
    const health = check(result, "health");
    assert.equal(health.status, "fail");
    assert.equal(health.signals?.kind, "health");
    assert.equal(health.signals?.httpStatus, 503);
    assert.deepEqual(health.signals?.failingDependencies, ["database"]);
  });

  it("smoke flags health schema drift", async () => {
    const result = await runWith({ healthSchemaDrift: true }, "smoke", { environment: "preprod" });
    assert.equal(check(result, "health").signals?.kind, "schema");
  });

  it("smoke flags expired SSO sessions as auth failures", async () => {
    const result = await runWith({ expireSessions: true }, "smoke", { environment: "preprod" });
    for (const role of ["creator", "reviewer", "admin"]) {
      const session = check(result, `auth-session:${role}`);
      assert.equal(session.status, "fail");
      assert.equal(session.signals?.kind, "auth");
      assert.equal(session.signals?.httpStatus, 401);
    }
  });

  it("smoke flags response-time budget breaches", async () => {
    const result = await runWith({ apiDelayMs: 120 }, "smoke", { environment: "preprod" }, { env: { BTS_SMOKE_LATENCY_BUDGET_MS: "50" } });
    const latency = check(result, "response-time");
    assert.equal(latency.status, "fail");
    assert.equal(latency.signals?.kind, "latency");
  });

  it("ui-sanity reports selector drift with DOM evidence", async () => {
    const result = await runWith({ missingLandmarkPages: ["/studio/review"] }, "ui-sanity", { environment: "preprod", roles: ["reviewer"] });
    const review = check(result, "route:review:reviewer");
    assert.equal(review.status, "fail");
    assert.equal(review.signals?.httpStatus, 200);
    assert.ok((review.signals?.missingLandmarks as string[]).includes("main h1"));
    assert.match(String(review.signals?.bodyExcerpt), /Review Queue/);
    assert.match(review.failureSignature ?? "", /missing landmarks/);
    assert.equal(check(result, "route:dashboard:reviewer").status, "pass");
  });

  it("ui-sanity captures console errors, uncaught page errors, and 5xx responses", async () => {
    const result = await runWith(
      { consoleErrorPages: ["/studio"], pageErrorPages: ["/studio/items"], brokenFetchPages: ["/studio/admin"] },
      "ui-sanity",
      { environment: "prod", roles: ["admin"] },
    );
    const dashboard = check(result, "route:dashboard:admin");
    assert.equal(dashboard.status, "fail");
    assert.match(String((dashboard.signals?.consoleErrors as string[])[0]), /StatusCard/);
    const items = check(result, "route:items:admin");
    assert.match(String((items.signals?.pageErrors as string[])[0]), /Uncaught render failure/);
    const admin = check(result, "route:admin:admin");
    const serverErrors = admin.signals?.serverErrors as { url: string; status: number }[];
    assert.equal(serverErrors[0]?.status, 500);
    assert.match(admin.failureSignature ?? "", /5xx responses \/api\/v1\/broken-widget/);
    assert.equal(check(result, "guard:browser-interceptor").status, "pass");
  });

  it("api-sanity catches an RBAC leak (creator reaching admin endpoints)", async () => {
    const result = await runWith({ rbacLeak: true }, "api-sanity", { environment: "preprod" });
    assert.equal(result.status, "failed");
    const failed = failing(result);
    assert.ok(failed.includes("rbac:admin-users-creator"));
    assert.ok(failed.includes("rbac:admin-settings-creator"));
    assert.ok(failed.includes("rbac:publish-creator"));
    assert.ok(!failed.includes("rbac:admin-users-reviewer"));
    assert.equal(check(result, "rbac:admin-users-creator").signals?.kind, "rbac");
  });

  it("api-sanity catches the RBAC leak on prod using reads only", async () => {
    const result = await runWith({ rbacLeak: true }, "api-sanity", { environment: "prod" });
    assert.ok(failing(result).includes("rbac:admin-users-creator"));
    assert.equal(check(result, "rbac:admin-settings-creator").status, "skip");
  });

  it("api-sanity flags 500s, schema drift, and p95 latency over budget", async () => {
    const result = await runWith(
      { serverErrorPaths: ["/api/v1/items"], healthSchemaDrift: true, apiDelayMs: 60 },
      "api-sanity",
      { environment: "preprod", roles: ["creator"] },
      { env: { BTS_API_P95_BUDGET_MS: "40" } },
    );
    assert.equal(check(result, "endpoint:health").signals?.kind, "schema");
    assert.equal(check(result, "endpoint:items-published").signals?.httpStatus, 500);
    assert.equal(check(result, "latency:me").signals?.kind, "latency");
    assert.ok((check(result, "latency:me").signals?.p95Ms as number) >= 40);
  });

  it("functional catches a broken approve transition and still cleans up", async () => {
    const result = await runWith({ approveBroken: true }, "functional", { environment: "preprod" });
    assert.equal(result.status, "failed");
    const approve = check(result, "reviewer:approve");
    assert.equal(approve.status, "fail");
    assert.equal(approve.signals?.expectedStatus, "approved");
    assert.equal(approve.signals?.actualStatus, "in_review");
    assert.equal(check(result, "cleanup:delete-synthetic").status, "pass");
    assert.ok(![...harness!.studio.items.values()].some((item) => item.title.startsWith(SYNTHETIC_PREFIX)));
  });

  it("history turns consecutive runs into new / persistent / recovered verdicts", async () => {
    harness = await startHarness();
    const kv = memoryKv();
    const run = () => executeSuite("smoke", { environment: "preprod" }, { env: harness!.env, kv, baseUrlOverride: harness!.studio.url });
    assert.equal((await run()).history?.verdict, "first_run");
    harness.studio.setFaults({ healthDegraded: true });
    const broken = await run();
    assert.equal(broken.history?.verdict, "new_failure");
    assert.deepEqual(broken.history?.newFailures, ["health: health degraded (http 503)"]);
    assert.equal((await run()).history?.verdict, "persistent_failure");
    harness.studio.setFaults({});
    const fixed = await run();
    assert.equal(fixed.history?.verdict, "recovered");
    assert.deepEqual(fixed.history?.resolvedFailures, ["health: health degraded (http 503)"]);
  });
});
