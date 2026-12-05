import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ROLES, type SuiteId } from "../suites/core/types.js";
import { SYNTHETIC_PREFIX } from "../suites/functional.js";
import { executeSuite } from "../suites/index.js";
import { check, memoryKv, productWrites, startHarness, type Harness } from "./helpers.js";

const SUITES: SuiteId[] = ["smoke", "ui-sanity", "functional", "api-sanity"];

describe("all suites against a healthy mock BTS Studio", () => {
  let harness: Harness;
  before(async () => {
    harness = await startHarness();
  });
  after(async () => {
    await harness.close();
  });

  for (const environment of ["preprod", "prod"] as const) {
    for (const suite of SUITES) {
      it(`${suite} passes on ${environment} for all three roles`, async () => {
        const kv = memoryKv();
        const result = await executeSuite(suite, { environment }, { env: harness.env, kv, baseUrlOverride: harness.studio.url });
        const notPassing = result.checks.filter((c) => c.status === "fail" || c.status === "blocked");
        assert.equal(result.status, "passed", JSON.stringify(notPassing, null, 1));
        assert.equal(result.environment, environment);
        assert.equal(result.policy.mode, environment === "prod" ? "read-only" : "full-crud");
        const roles = new Set(result.checks.map((c) => c.role).filter(Boolean));
        for (const role of ROLES) assert.ok(roles.has(role), `${suite}/${environment} exercised ${role}`);
        assert.equal(result.history?.verdict, "first_run");
        assert.ok(JSON.parse(JSON.stringify(result)), "result is JSON-serializable");
      });
    }
  }

  it("ui-sanity covers every role's routes and RBAC denials", async () => {
    const result = await executeSuite("ui-sanity", { environment: "preprod" }, { env: harness.env, baseUrlOverride: harness.studio.url });
    for (const id of [
      "route:dashboard:creator",
      "route:items:creator",
      "route:review:reviewer",
      "route:admin:admin",
      "rbac-ui:admin:creator",
      "rbac-ui:admin:reviewer",
      "rbac-ui:items:reviewer",
      "rbac-ui:review:creator",
    ]) {
      assert.equal(check(result, id).status, "pass", id);
    }
  });

  it("functional preprod drives creator -> reviewer -> admin and cleans up", async () => {
    const writesBefore = productWrites(harness.studio).length;
    const result = await executeSuite("functional", { environment: "preprod" }, { env: harness.env, baseUrlOverride: harness.studio.url });
    assert.equal(result.status, "passed", JSON.stringify(result.checks, null, 1));
    const order = result.checks.map((c) => c.id);
    assert.deepEqual(
      order.filter((id) => !id.startsWith("rbac:") && !id.startsWith("setup:")),
      ["creator:create-draft", "creator:submit-for-review", "reviewer:approve", "admin:publish", "admin:verify-published", "cleanup:delete-synthetic"],
    );
    const writes = productWrites(harness.studio).slice(writesBefore);
    assert.ok(writes.includes("POST /api/v1/items"));
    assert.ok(writes.some((w) => w.endsWith("/approve")));
    assert.ok(writes.some((w) => w.endsWith("/publish")));
    assert.ok(writes.some((w) => w.startsWith("DELETE ")));
    assert.ok(![...harness.studio.items.values()].some((item) => item.title.startsWith(SYNTHETIC_PREFIX) && item.title.includes("functional-preprod")));
  });

  it("functional preprod api driver works without a browser", async () => {
    const result = await executeSuite("functional", { environment: "preprod", driver: "api" }, { env: harness.env, baseUrlOverride: harness.studio.url });
    assert.equal(result.status, "passed");
    assert.equal(check(result, "creator:create-draft").signals?.driver, "api");
  });

  it("storageState is reused across runs and refreshed after SSO expiry", async () => {
    const first = await executeSuite("ui-sanity", { environment: "preprod", roles: ["creator"] }, { env: harness.env, baseUrlOverride: harness.studio.url });
    const second = await executeSuite("ui-sanity", { environment: "preprod", roles: ["creator"] }, { env: harness.env, baseUrlOverride: harness.studio.url });
    assert.equal(second.status, "passed");
    assert.ok(["fresh-login", "storage-state-reused"].includes(String(check(first, "login:creator").signals?.authMode)));
    assert.equal(check(second, "login:creator").signals?.authMode, "storage-state-reused");

    harness.studio.revokeSessions();
    const third = await executeSuite("ui-sanity", { environment: "preprod", roles: ["creator"] }, { env: harness.env, baseUrlOverride: harness.studio.url });
    assert.equal(third.status, "passed");
    assert.equal(check(third, "login:creator").signals?.authMode, "fresh-login");
  });

  it("token credentials skip the login form", async () => {
    const env = { ...harness.env, BTS_PREPROD_CREATOR_TOKEN: "static-creator" };
    const result = await executeSuite("ui-sanity", { environment: "preprod", roles: ["creator"] }, { env, baseUrlOverride: harness.studio.url });
    assert.equal(result.status, "passed", JSON.stringify(result.checks, null, 1));
    assert.equal(check(result, "login:creator").signals?.authMode, "token");
  });

  it("roles without credentials are skipped, not failed", async () => {
    const env = { ...harness.env, BTS_PREPROD_ADMIN_USERNAME: "", BTS_PREPROD_REVIEWER_USERNAME: "" };
    const result = await executeSuite("smoke", { environment: "preprod" }, { env, baseUrlOverride: harness.studio.url });
    assert.equal(result.status, "passed");
    assert.equal(result.target.kind, "live");
    assert.equal(check(result, "auth-session:creator").status, "pass");
    assert.equal(check(result, "auth-session:admin").status, "skip");
    assert.equal(check(result, "auth-session:reviewer").status, "skip");
  });
});

describe("target resolution", () => {
  it("falls back to the built-in mock when the URL is unset", async () => {
    const result = await executeSuite("smoke", { environment: "prod" }, { env: {} });
    assert.equal(result.status, "passed");
    assert.equal(result.target.kind, "mock");
    assert.match(result.target.warning ?? "", /BTS_PROD_URL is not set/);
  });

  it("returns a not-configured error when mock fallback is disabled", async () => {
    const result = await executeSuite("smoke", { environment: "preprod" }, { env: { BTS_MOCK_FALLBACK: "false" } });
    assert.equal(result.status, "error");
    assert.match(result.notes[0] ?? "", /BTS_PREPROD_URL is not set/);
  });

  it("uses BTS_PREPROD_URL when configured", async () => {
    const harness = await startHarness();
    try {
      const result = await executeSuite("smoke", { environment: "preprod" }, {
        env: {
          BTS_STORAGE_STATE_DIR: harness.stateDir,
          BTS_PREPROD_URL: `${harness.studio.url}/`,
          BTS_PREPROD_CREATOR_USERNAME: "creator",
          BTS_PREPROD_CREATOR_PASSWORD: "creator-pass",
        },
      });
      assert.equal(result.target.kind, "live");
      assert.equal(result.target.baseUrl, harness.studio.url);
      assert.equal(check(result, "auth-session:creator").status, "pass");
      assert.equal(check(result, "auth-session:admin").status, "skip");
    } finally {
      await harness.close();
    }
  });
});
