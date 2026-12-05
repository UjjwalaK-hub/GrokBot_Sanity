import { PolicyViolationError } from "./core/policy.js";
import { CheckFailure, percentile, runCheck, skipCheck, type SuiteContext } from "./core/run.js";
import type { Role } from "./core/types.js";
import { GRAPHQL_HEALTH_QUERY, GUARD_PROBE_PATH, LATENCY_ENDPOINTS, RBAC_PROBES } from "./catalog.js";
import { GraphqlHealthSchema, HealthSchema, ItemListSchema, ItemSchema, MeSchema, schemaIssues } from "./schemas.js";
import type * as z from "zod/v4";

async function validated<T extends z.ZodType>(
  ctx: SuiteContext,
  schema: T,
  request: () => Promise<import("./core/http-client.js").HttpResponse>,
  label: string,
): Promise<{ data: z.infer<T>; durationMs: number }> {
  const response = await request();
  const signals = { httpStatus: response.status, durationMs: response.durationMs };
  if (response.status === 401) throw new CheckFailure(`${label} http 401`, { kind: "auth", ...signals });
  if (response.status >= 500) throw new CheckFailure(`${label} http ${response.status}`, { kind: "http", ...signals });
  if (!response.ok) throw new CheckFailure(`${label} http ${response.status}`, { kind: "http", ...signals });
  const parsed = schema.safeParse(response.json);
  if (!parsed.success) {
    throw new CheckFailure(`${label} schema mismatch`, { kind: "schema", issues: schemaIssues(parsed.error), ...signals });
  }
  return { data: parsed.data, durationMs: response.durationMs };
}

/**
 * REST + GraphQL health with zod schema validation, RBAC permission
 * boundaries, and P95 latency budgets.
 */
export async function runApiSanity(ctx: SuiteContext, roles: Role[]): Promise<void> {
  const { http, config, tokens } = ctx;
  const configured = roles.filter((role) => tokens.isConfigured(role));
  for (const role of roles.filter((candidate) => !configured.includes(candidate))) {
    skipCheck(ctx, { id: `endpoint:me:${role}`, name: `GET me as ${role}`, role }, `No credentials configured for ${role}.`);
  }

  await runCheck(ctx, { id: "endpoint:health", name: "GET health (schema)" }, async () => {
    const { data, durationMs } = await validated(ctx, HealthSchema, () => http.get(config.paths.health), "health");
    if (data.status !== "ok") throw new CheckFailure(`health ${data.status}`, { kind: "health", reportedStatus: data.status });
    return { details: `${data.status} in ${durationMs}ms` };
  });

  for (const role of configured) {
    await runCheck(ctx, { id: `endpoint:me:${role}`, name: `GET me as ${role} (schema)`, role }, async () => {
      const token = await tokens.token(role);
      const { data } = await validated(ctx, MeSchema, () => http.get(config.paths.me, { token }), "me");
      if (data.role !== role) throw new CheckFailure("role mismatch", { kind: "rbac", expectedRole: role, actualRole: data.role });
    });
  }

  const reader = configured[0];
  if (reader !== undefined) {
    await runCheck(ctx, { id: "endpoint:items-published", name: "GET published items (schema)", role: reader }, async () => {
      const token = await tokens.token(reader);
      const { data } = await validated(ctx, ItemListSchema, () => http.get("/api/v1/items?status=published", { token }), "items");
      return { details: `${data.total} published` };
    });
    await runCheck(ctx, { id: "endpoint:graphql", name: "GraphQL health query (schema)", role: reader }, async () => {
      const token = await tokens.token(reader);
      const { data } = await validated(ctx, GraphqlHealthSchema, () => http.post(config.paths.graphql, { query: GRAPHQL_HEALTH_QUERY }, { token }), "graphql");
      if (data.data.health.status !== "ok") throw new CheckFailure(`graphql health ${data.data.health.status}`, { kind: "health" });
      return { details: `${data.data.publishedItems.length} published via GraphQL` };
    });
  }

  for (const probe of RBAC_PROBES) {
    if (!roles.includes(probe.role)) continue;
    const meta = { id: `rbac:${probe.id}`, name: `${probe.method} ${probe.path} as ${probe.role} → ${probe.expect}`, role: probe.role };
    if (!tokens.isConfigured(probe.role)) {
      skipCheck(ctx, meta, `No credentials configured for ${probe.role}.`);
      continue;
    }
    if (probe.mutating && ctx.policy.isReadOnly) {
      skipCheck(ctx, meta, "Mutating RBAC probe skipped on prod (read-only policy).");
      continue;
    }
    await runCheck(ctx, meta, async () => {
      const token = await tokens.token(probe.role);
      const body = probe.method === "POST" ? { title: "grokbot-sanity-rbac-probe", note: "rbac probe" } : undefined;
      const response = await http.request(probe.method, probe.path, { token, json: body });
      const denied = response.status === 401 || response.status === 403;
      if (!denied && response.ok && probe.method === "POST" && probe.path === "/api/v1/items") {
        const leaked = ItemSchema.safeParse(response.json);
        if (leaked.success && tokens.isConfigured("admin")) {
          await http.delete(`/api/v1/items/${encodeURIComponent(leaked.data.id)}`, { token: await tokens.token("admin") });
          ctx.notes.push(`Cleaned up item created by leaked RBAC probe ${probe.id}.`);
        }
      }
      if (probe.expect === "deny" && !denied) {
        throw new CheckFailure(`rbac boundary leak ${probe.role} got http ${response.status}`, {
          kind: "rbac",
          httpStatus: response.status,
          expected: "403",
          method: probe.method,
          path: probe.path,
        });
      }
      if (probe.expect === "allow" && !response.ok) {
        throw new CheckFailure(`rbac allow failed ${probe.role} got http ${response.status}`, {
          kind: response.status === 401 ? "auth" : "rbac",
          httpStatus: response.status,
          expected: "2xx",
          method: probe.method,
          path: probe.path,
        });
      }
      return { details: `HTTP ${response.status}` };
    });
  }

  for (const endpoint of LATENCY_ENDPOINTS) {
    const meta = { id: `latency:${endpoint.id}`, name: `P95 ${endpoint.path} ≤ ${config.budgets.apiP95Ms}ms`, role: endpoint.role ?? undefined };
    if (endpoint.role !== null && !tokens.isConfigured(endpoint.role)) {
      skipCheck(ctx, meta, `No credentials configured for ${endpoint.role}.`);
      continue;
    }
    await runCheck(ctx, meta, async () => {
      const token = endpoint.role === null ? undefined : await tokens.token(endpoint.role);
      const samples: number[] = [];
      let errors = 0;
      for (let index = 0; index < config.budgets.apiLatencySamples; index += 1) {
        const response = await http.get(endpoint.path, { token });
        samples.push(response.durationMs);
        if (!response.ok) errors += 1;
      }
      const p95 = percentile(samples, 95);
      const signals = { kind: "latency", p95Ms: p95, budgetMs: config.budgets.apiP95Ms, samplesMs: samples, errorResponses: errors };
      if (errors > 0) throw new CheckFailure(`latency sampling saw ${errors} error response(s)`, { ...signals, kind: "http" });
      if (p95 > config.budgets.apiP95Ms) throw new CheckFailure("p95 latency over budget", signals);
      return { details: `p95 ${p95}ms`, signals };
    });
  }

  if (ctx.policy.isReadOnly) {
    await runCheck(ctx, { id: "guard:api-client", name: "Prod API client write guard armed" }, async () => {
      try {
        await http.post(GUARD_PROBE_PATH, {});
      } catch (error) {
        if (error instanceof PolicyViolationError) return { details: "Synthetic POST refused before network." };
        throw error;
      }
      throw new CheckFailure("api client write guard not armed", { kind: "policy" });
    });
  }
}
