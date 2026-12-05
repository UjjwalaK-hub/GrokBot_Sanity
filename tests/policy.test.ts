import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseProbeRules, DEFAULT_READ_SAFE_PROBES } from "../suites/core/config.js";
import { EnvironmentPolicy, isReadOnlyGraphqlBody, PolicyViolationError, suiteWriteDecision } from "../suites/core/policy.js";

const base = "https://studio.example.com";

function policy(environment: "preprod" | "prod", probes = DEFAULT_READ_SAFE_PROBES): EnvironmentPolicy {
  return new EnvironmentPolicy({ environment, baseUrl: base, readSafeProbes: parseProbeRules(probes), graphqlPath: "/graphql" });
}

describe("EnvironmentPolicy", () => {
  it("prod blocks every mutating method", () => {
    const prod = policy("prod");
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "post"]) {
      const decision = prod.evaluate({ method, url: `${base}/api/v1/items/1` });
      assert.equal(decision.allowed, false, method);
    }
    assert.equal(prod.mode, "read-only");
  });

  it("prod allows reads", () => {
    const prod = policy("prod");
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      assert.equal(prod.evaluate({ method, url: `${base}/api/v1/items` }).allowed, true, method);
    }
  });

  it("prod allows allowlisted read-safe probes on the target origin only", () => {
    const prod = policy("prod");
    assert.equal(prod.evaluate({ method: "POST", url: `${base}/auth/token` }).allowed, true);
    assert.equal(prod.evaluate({ method: "POST", url: `${base}/auth/login` }).allowed, true);
    assert.equal(prod.evaluate({ method: "POST", url: "https://evil.example.net/auth/token" }).allowed, false);
    assert.equal(prod.evaluate({ method: "DELETE", url: `${base}/auth/token` }).allowed, false);
  });

  it("supports custom probe globs", () => {
    const prod = policy("prod", "POST /api/v1/search/**");
    assert.equal(prod.evaluate({ method: "POST", url: `${base}/api/v1/search/items/query` }).allowed, true);
    assert.equal(prod.evaluate({ method: "POST", url: `${base}/auth/token` }).allowed, false);
  });

  it("prod allows GraphQL queries and blocks mutations", () => {
    const prod = policy("prod");
    const query = JSON.stringify({ query: "query { health { status } }" });
    const mutation = JSON.stringify({ query: "mutation { deleteItem(id: 1) { id } }" });
    const sneaky = JSON.stringify([{ query: "{ health { status } }" }, { query: "mutation X { a }" }]);
    assert.equal(prod.evaluate({ method: "POST", url: `${base}/graphql`, body: query }).allowed, true);
    assert.equal(prod.evaluate({ method: "POST", url: `${base}/graphql`, body: mutation }).allowed, false);
    assert.equal(prod.evaluate({ method: "POST", url: `${base}/graphql`, body: sneaky }).allowed, false);
    assert.equal(prod.evaluate({ method: "POST", url: `${base}/graphql`, body: "not json" }).allowed, false);
    assert.equal(isReadOnlyGraphqlBody(JSON.stringify({ query: '{ search(text: "mutation") { id } }' })), true);
  });

  it("assertAllowed throws and records blocked requests", () => {
    const prod = policy("prod");
    assert.throws(() => prod.assertAllowed({ method: "DELETE", url: `${base}/api/v1/items/9` }, "api-client"), PolicyViolationError);
    assert.equal(prod.blockedRequests.length, 1);
    assert.equal(prod.blockedRequests[0]!.source, "api-client");
    assert.equal(prod.blockedRequests[0]!.method, "DELETE");
  });

  it("preprod allows full CRUD", () => {
    const preprod = policy("preprod");
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      assert.equal(preprod.evaluate({ method, url: `${base}/api/v1/items` }).allowed, true);
    }
    assert.equal(preprod.mode, "full-crud");
  });
});

describe("suiteWriteDecision", () => {
  it("refuses full mode on prod", () => {
    const decision = suiteWriteDecision("functional", "prod", "full");
    assert.equal(decision.mode, "read-only");
    assert.match(decision.violation ?? "", /Refused/);
  });
  it("auto is read-only on prod and full on preprod", () => {
    assert.deepEqual(suiteWriteDecision("functional", "prod", "auto"), { mode: "read-only" });
    assert.deepEqual(suiteWriteDecision("functional", "preprod", "auto"), { mode: "full" });
    assert.deepEqual(suiteWriteDecision("functional", "preprod", "read-only"), { mode: "read-only" });
  });
});
