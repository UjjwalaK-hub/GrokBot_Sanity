import type { HttpResponse } from "./core/http-client.js";
import { CheckFailure, runCheck, skipCheck, type SuiteContext } from "./core/run.js";
import type { Role } from "./core/types.js";
import { HealthSchema, MeSchema, schemaIssues } from "./schemas.js";

/**
 * Fast critical-path gate, safe on preprod and prod: UI shell reachability,
 * core health, per-role SSO/auth session, and response-time budget.
 */
export async function runSmoke(ctx: SuiteContext, roles: Role[]): Promise<void> {
  const { http, config } = ctx;
  const latencies: { id: string; ms: number }[] = [];

  await runCheck(ctx, { id: "ui-shell", name: "UI shell reachable" }, async () => {
    const response = await http.get(config.paths.shell, { headers: { accept: "text/html" } });
    latencies.push({ id: "ui-shell", ms: response.durationMs });
    const signals = { httpStatus: response.status, contentType: response.contentType, durationMs: response.durationMs };
    if (response.status >= 500) throw new CheckFailure(`shell http ${response.status}`, { kind: "http", ...signals });
    if (response.status !== 200) throw new CheckFailure(`shell http ${response.status}`, { kind: "http", ...signals });
    if (!response.contentType.includes("html")) throw new CheckFailure("shell not html", { kind: "content", ...signals });
    if (!response.text.includes(config.shellMarker)) {
      throw new CheckFailure("shell marker missing", { kind: "content", marker: config.shellMarker, ...signals });
    }
    return { details: `HTTP 200 in ${response.durationMs}ms`, signals };
  });

  let health: HttpResponse | undefined;
  await runCheck(ctx, { id: "health", name: "Core health endpoint" }, async () => {
    health = await http.get(config.paths.health);
    latencies.push({ id: "health", ms: health.durationMs });
    const signals = { httpStatus: health.status, durationMs: health.durationMs };
    const parsed = HealthSchema.safeParse(health.json);
    if (!parsed.success) {
      throw new CheckFailure(`health schema mismatch (http ${health.status})`, {
        kind: "schema",
        issues: schemaIssues(parsed.error),
        ...signals,
      });
    }
    if (health.status !== 200 || parsed.data.status !== "ok") {
      const down = Object.entries(parsed.data.checks).filter(([, state]) => state !== "ok").map(([name]) => name);
      throw new CheckFailure(`health ${parsed.data.status} (http ${health.status})`, {
        kind: "health",
        reportedStatus: parsed.data.status,
        failingDependencies: down,
        ...signals,
      });
    }
    return { details: `${parsed.data.status} · ${parsed.data.version}`, signals: { ...signals, version: parsed.data.version } };
  });

  for (const role of roles) {
    const meta = { id: `auth-session:${role}`, name: `SSO/auth session for ${role}`, role };
    if (!ctx.tokens.isConfigured(role)) {
      skipCheck(ctx, meta, `No credentials configured for ${role}.`);
      continue;
    }
    await runCheck(ctx, meta, async () => {
      const token = await ctx.tokens.token(role);
      const me = await http.get(config.paths.me, { token });
      latencies.push({ id: `me:${role}`, ms: me.durationMs });
      if (me.status === 401 || me.status === 403) {
        throw new CheckFailure(`session rejected http ${me.status}`, { kind: "auth", httpStatus: me.status, role });
      }
      const parsed = MeSchema.safeParse(me.json);
      if (!parsed.success) {
        throw new CheckFailure(`me schema mismatch (http ${me.status})`, { kind: "schema", httpStatus: me.status, issues: schemaIssues(parsed.error) });
      }
      if (parsed.data.role !== role) {
        throw new CheckFailure(`role mismatch`, { kind: "rbac", expectedRole: role, actualRole: parsed.data.role });
      }
      return { details: `${parsed.data.username} authenticated as ${role}`, signals: { durationMs: me.durationMs } };
    });
  }

  await runCheck(ctx, { id: "response-time", name: `Response time under ${config.budgets.smokeLatencyMs}ms` }, async () => {
    if (latencies.length === 0) return { status: "skip", details: "No successful responses to time." };
    const slow = latencies.filter((entry) => entry.ms > config.budgets.smokeLatencyMs);
    const signals = { budgetMs: config.budgets.smokeLatencyMs, latencies: latencies.map((entry) => ({ id: entry.id, ms: entry.ms })) };
    if (slow.length > 0) {
      throw new CheckFailure(`latency budget exceeded on ${slow.map((entry) => entry.id).join(",")}`, { kind: "latency", ...signals });
    }
    return { details: `max ${Math.max(...latencies.map((entry) => entry.ms))}ms`, signals };
  });
}
