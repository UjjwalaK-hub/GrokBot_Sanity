import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BrowserSession } from "../suites/core/browser.js";
import { loadTargetConfig } from "../suites/core/config.js";
import { GuardedHttpClient } from "../suites/core/http-client.js";
import { EnvironmentPolicy, PolicyViolationError } from "../suites/core/policy.js";
import { executeSuite } from "../suites/index.js";
import { productWrites, startHarness, type Harness } from "./helpers.js";

function policyFor(harness: Harness, environment: "preprod" | "prod"): { policy: EnvironmentPolicy; config: ReturnType<typeof loadTargetConfig> } {
  const config = loadTargetConfig(environment, harness.studio.url, "mock", harness.env);
  const policy = new EnvironmentPolicy({
    environment,
    baseUrl: config.baseUrl,
    readSafeProbes: config.readSafeProbes,
    graphqlPath: config.paths.graphql,
  });
  return { policy, config };
}

describe("prod read-only guard (real HTTP + headless Playwright)", () => {
  let harness: Harness;
  before(async () => {
    harness = await startHarness();
  });
  after(async () => {
    await harness.close();
  });

  it("API client refuses POST/PUT/PATCH/DELETE on prod before they reach the server", async () => {
    const { policy } = policyFor(harness, "prod");
    const client = new GuardedHttpClient({ baseUrl: harness.studio.url, policy, timeoutMs: 5000 });
    const before = harness.studio.requests.length;
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      await assert.rejects(client.request(method, "/api/v1/items/item-welcome", { json: { title: "x" } }), PolicyViolationError);
    }
    assert.equal(harness.studio.requests.length, before, "no request reached the mock server");
    assert.equal(policy.blockedRequests.length, 4);
    assert.ok(policy.blockedRequests.every((entry) => entry.source === "api-client"));
    assert.ok(harness.studio.items.has("item-welcome"));

    const read = await client.get("/api/health");
    assert.equal(read.status, 200);
    const token = await client.post("/auth/token", { username: "creator", password: "creator-pass" });
    assert.equal(token.status, 200, "allowlisted token exchange still works on prod");
  });

  it("API client sends writes on preprod", async () => {
    const { policy } = policyFor(harness, "preprod");
    const client = new GuardedHttpClient({ baseUrl: harness.studio.url, policy, timeoutMs: 5000 });
    const response = await client.post("/api/v1/items", { title: "x" });
    assert.equal(response.status, 401, "request reached the server (unauthenticated)");
  });

  it("Playwright route interceptor aborts UI-driven writes on prod", async () => {
    const { policy, config } = policyFor(harness, "prod");
    const session = await BrowserSession.launch(config, policy);
    try {
      const { context, authMode } = await session.contextFor("creator");
      assert.equal(authMode, "fresh-login", "login form POST is an allowlisted probe");
      const page = await context.newPage();
      await page.goto("/studio/items");
      await page.waitForSelector('[data-testid="items-table"]');
      const writesBefore = productWrites(harness.studio).length;
      await page.fill("#item-title", "grokbot-sanity-prod-ui-write");
      await page.click("#create-item");
      await page.waitForSelector('#error-banner:not([hidden])', { timeout: 2000 }).catch(() => undefined);
      await page.waitForTimeout(300);
      assert.equal(productWrites(harness.studio).length, writesBefore, "POST /api/v1/items never reached the server");
      assert.ok(![...harness.studio.items.values()].some((item) => item.title === "grokbot-sanity-prod-ui-write"));
      const blocked = policy.blockedRequests.filter((entry) => entry.source === "browser");
      assert.equal(blocked.length, 1);
      assert.equal(blocked[0]!.method, "POST");
      assert.match(blocked[0]!.url, /\/api\/v1\/items$/);
    } finally {
      await session.close();
    }
  });

  it("the same UI flow writes on preprod", async () => {
    const { policy, config } = policyFor(harness, "preprod");
    const session = await BrowserSession.launch(config, policy);
    try {
      const { context } = await session.contextFor("creator");
      const page = await context.newPage();
      await page.goto("/studio/items");
      await page.fill("#item-title", "grokbot-sanity-preprod-ui-write");
      await page.click("#create-item");
      await page.waitForSelector('[data-testid="item-row"][data-title="grokbot-sanity-preprod-ui-write"]');
      assert.equal(policy.blockedRequests.length, 0);
    } finally {
      await session.close();
    }
  });

  it("functional mode full on prod is refused without touching the target", async () => {
    const before = harness.studio.requests.length;
    const result = await executeSuite("functional", { environment: "prod", mode: "full" }, { env: harness.env, baseUrlOverride: harness.studio.url });
    assert.equal(result.status, "policy_violation");
    assert.match(result.policy.violation ?? "", /prod/);
    assert.equal(harness.studio.requests.length, before);
  });

  it("every prod suite run sends zero product writes", async () => {
    const writesBefore = productWrites(harness.studio);
    for (const suite of ["smoke", "ui-sanity", "functional", "api-sanity"] as const) {
      const result = await executeSuite(suite, { environment: "prod" }, { env: harness.env, baseUrlOverride: harness.studio.url });
      assert.equal(result.status, "passed", `${suite}: ${JSON.stringify(result.checks.filter((c) => c.status !== "pass"))}`);
      assert.equal(result.policy.mode, "read-only");
    }
    assert.deepEqual(productWrites(harness.studio), writesBefore);
  });
});
