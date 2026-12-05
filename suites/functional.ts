import { BrowserSession, BrowserUnavailableError, observePage } from "./core/browser.js";
import { PolicyViolationError } from "./core/policy.js";
import { CheckFailure, runCheck, skipCheck, type SuiteContext } from "./core/run.js";
import type { Role } from "./core/types.js";
import { AdminUsersSchema, ItemListSchema, ItemSchema, schemaIssues } from "./schemas.js";

export type FunctionalDriver = "ui" | "api";

/** BTS Studio `data-testid` contract the UI driver relies on. */
export const WORKFLOW_SELECTORS = {
  itemsPath: "/studio/items",
  reviewPath: "/studio/review",
  adminPath: "/studio/admin",
  itemDetailPath: (id: string) => `/studio/items/${encodeURIComponent(id)}`,
  titleInput: "#item-title",
  createButton: "#create-item",
  itemRow: (title: string) => `[data-testid="item-row"][data-title="${title}"]`,
  itemRowStatus: (title: string) => `[data-testid="item-row"][data-title="${title}"] [data-testid="item-status"]`,
  submitButton: (id: string) => `[data-action="submit"][data-item-id="${id}"]`,
  approveButton: (id: string) => `[data-action="approve"][data-item-id="${id}"]`,
  publishButton: (id: string) => `[data-action="publish"][data-item-id="${id}"]`,
  itemStatus: '[data-testid="item-status"]',
} as const;

export const SYNTHETIC_PREFIX = "grokbot-sanity-";
const STALE_SYNTHETIC_MS = 60 * 60 * 1000;

async function itemStatus(ctx: SuiteContext, id: string, role: Role = "admin"): Promise<string> {
  const response = await ctx.http.get(`/api/v1/items/${encodeURIComponent(id)}`, { token: await ctx.tokens.token(role) });
  const parsed = ItemSchema.safeParse(response.json);
  if (!parsed.success) {
    throw new CheckFailure(`item read failed http ${response.status}`, { kind: "http", httpStatus: response.status });
  }
  return parsed.data.status;
}

async function expectStatus(ctx: SuiteContext, id: string, expected: string, step: string): Promise<void> {
  const actual = await itemStatus(ctx, id);
  if (actual !== expected) {
    throw new CheckFailure(`${step} left item in ${actual}, expected ${expected}`, {
      kind: "workflow",
      expectedStatus: expected,
      actualStatus: actual,
    });
  }
}

function requireRoles(ctx: SuiteContext, roles: Role[]): Role[] {
  return roles.filter((role) => !ctx.tokens.isConfigured(role));
}

async function sweepStaleSynthetic(ctx: SuiteContext): Promise<void> {
  await runCheck(ctx, { id: "setup:sweep-stale-synthetic", name: "Remove stale synthetic items", role: "admin" }, async () => {
    const token = await ctx.tokens.token("admin");
    const list = await ctx.http.get("/api/v1/items", { token });
    const parsed = ItemListSchema.safeParse(list.json);
    if (!parsed.success) throw new CheckFailure(`items list schema mismatch http ${list.status}`, { kind: "schema", issues: schemaIssues(parsed.error) });
    const stale = parsed.data.items.filter(
      (item) => item.title.startsWith(SYNTHETIC_PREFIX) && Date.now() - Date.parse(item.createdAt) > STALE_SYNTHETIC_MS,
    );
    for (const item of stale) await ctx.http.delete(`/api/v1/items/${encodeURIComponent(item.id)}`, { token });
    return { details: `removed ${stale.length} stale synthetic item(s)`, signals: { removed: stale.length } };
  });
}

async function runPreprodWorkflow(ctx: SuiteContext, driver: FunctionalDriver): Promise<void> {
  const missing = requireRoles(ctx, ["creator", "reviewer", "admin"]);
  if (missing.length > 0) {
    skipCheck(ctx, { id: "workflow", name: "Multi-role workflow" }, `Missing credentials for ${missing.join(", ")}.`);
    return;
  }
  await sweepStaleSynthetic(ctx);

  let session: BrowserSession | undefined;
  if (driver === "ui") {
    try {
      session = await BrowserSession.launch(ctx.config, ctx.policy);
    } catch (error) {
      if (!(error instanceof BrowserUnavailableError)) throw error;
      ctx.notes.push(`${error.message} Falling back to the API driver.`);
    }
  }

  const title = `${SYNTHETIC_PREFIX}${ctx.runId}`;
  let itemId: string | undefined;
  const sel = WORKFLOW_SELECTORS;

  const uiStep = async (role: Role, path: string, act: (page: import("playwright").Page) => Promise<void>): Promise<void> => {
    const { context } = await session!.contextFor(role);
    const page = await context.newPage();
    const observations = observePage(page);
    try {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await act(page);
    } catch (error) {
      if (error instanceof CheckFailure) throw error;
      throw new CheckFailure(`ui step failed on ${path}`, {
        kind: "ui",
        path,
        finalUrl: page.url(),
        error: (error as Error).message.split("\n")[0] ?? "",
        consoleErrors: observations.consoleErrors,
        pageErrors: observations.pageErrors,
        serverErrors: observations.serverErrors,
      });
    } finally {
      await page.close().catch(() => undefined);
    }
  };

  /** Clicks a workflow button and waits for its API call, so state checks see the server's answer. */
  const clickAction = async (page: import("playwright").Page, selector: string, action: string): Promise<void> => {
    const [response] = await Promise.all([
      page.waitForResponse((res) => res.request().method() === "POST" && new URL(res.url()).pathname.endsWith(`/${action}`)),
      page.click(selector),
    ]);
    if (!response.ok()) {
      throw new CheckFailure(`${action} http ${response.status()}`, { kind: response.status() >= 500 ? "http" : "workflow", httpStatus: response.status() });
    }
  };

  try {
    const created = await runCheck(ctx, { id: "creator:create-draft", name: "Creator creates synthetic draft", role: "creator" }, async () => {
      if (session !== undefined) {
        await uiStep("creator", sel.itemsPath, async (page) => {
          await page.fill(sel.titleInput, title);
          await page.click(sel.createButton);
          const row = page.locator(sel.itemRow(title));
          await row.waitFor({ state: "visible" });
          itemId = (await row.getAttribute("data-item-id")) ?? undefined;
        });
      } else {
        const response = await ctx.http.post("/api/v1/items", { title, synthetic: true }, { token: await ctx.tokens.token("creator") });
        const parsed = ItemSchema.safeParse(response.json);
        if (response.status !== 201 || !parsed.success) {
          throw new CheckFailure(`create draft http ${response.status}`, { kind: "http", httpStatus: response.status });
        }
        itemId = parsed.data.id;
      }
      if (itemId === undefined) throw new CheckFailure("created item id not found", { kind: "ui" });
      await expectStatus(ctx, itemId, "draft", "create");
      return { details: `draft ${itemId}`, signals: { itemId, driver: session === undefined ? "api" : "ui" } };
    });
    if (created.status !== "pass" || itemId === undefined) return;
    const id = itemId;

    const submitted = await runCheck(ctx, { id: "creator:submit-for-review", name: "Creator submits draft for review", role: "creator" }, async () => {
      if (session !== undefined) {
        await uiStep("creator", sel.itemsPath, async (page) => {
          await clickAction(page, sel.submitButton(id), "submit");
        });
      } else {
        await ctx.http.post(`/api/v1/items/${id}/submit`, undefined, { token: await ctx.tokens.token("creator") });
      }
      await expectStatus(ctx, id, "in_review", "submit");
    });
    if (submitted.status !== "pass") return;

    await runCheck(ctx, { id: "rbac:creator-cannot-approve", name: "Creator cannot approve own item", role: "creator" }, async () => {
      const response = await ctx.http.post(`/api/v1/items/${id}/approve`, { note: "self-approval probe" }, { token: await ctx.tokens.token("creator") });
      if (response.status !== 403) {
        throw new CheckFailure(`creator approve returned http ${response.status}`, { kind: "rbac", httpStatus: response.status, expected: 403 });
      }
      await expectStatus(ctx, id, "in_review", "self-approval probe");
    });

    const approved = await runCheck(ctx, { id: "reviewer:approve", name: "Reviewer approves item", role: "reviewer" }, async () => {
      if (session !== undefined) {
        await uiStep("reviewer", sel.reviewPath, async (page) => {
          await clickAction(page, sel.approveButton(id), "approve");
        });
      } else {
        await ctx.http.post(`/api/v1/items/${id}/approve`, { note: "Approved by GrokBOT sanity" }, { token: await ctx.tokens.token("reviewer") });
      }
      await expectStatus(ctx, id, "approved", "approve");
    });
    if (approved.status !== "pass") return;

    await runCheck(ctx, { id: "rbac:reviewer-cannot-publish", name: "Reviewer cannot publish", role: "reviewer" }, async () => {
      const response = await ctx.http.post(`/api/v1/items/${id}/publish`, undefined, { token: await ctx.tokens.token("reviewer") });
      if (response.status !== 403) {
        throw new CheckFailure(`reviewer publish returned http ${response.status}`, { kind: "rbac", httpStatus: response.status, expected: 403 });
      }
    });

    const published = await runCheck(ctx, { id: "admin:publish", name: "Admin publishes item", role: "admin" }, async () => {
      if (session !== undefined) {
        await uiStep("admin", sel.adminPath, async (page) => {
          await clickAction(page, sel.publishButton(id), "publish");
        });
      } else {
        await ctx.http.post(`/api/v1/items/${id}/publish`, undefined, { token: await ctx.tokens.token("admin") });
      }
      await expectStatus(ctx, id, "published", "publish");
    });
    if (published.status !== "pass") return;

    await runCheck(ctx, { id: "admin:verify-published", name: "Admin verifies publish state", role: "admin" }, async () => {
      if (session !== undefined) {
        await uiStep("admin", sel.itemDetailPath(id), async (page) => {
          const text = (await page.locator(sel.itemStatus).first().textContent())?.trim();
          if (text !== "published") throw new CheckFailure(`detail page shows ${text ?? "nothing"}`, { kind: "ui", shownStatus: text ?? null });
        });
      }
      const list = await ctx.http.get("/api/v1/items?status=published", { token: await ctx.tokens.token("creator") });
      const parsed = ItemListSchema.safeParse(list.json);
      if (!parsed.success || !parsed.data.items.some((item) => item.id === id)) {
        throw new CheckFailure("published item not visible to creator", { kind: "workflow", httpStatus: list.status });
      }
    });
  } finally {
    if (itemId !== undefined) {
      const id = itemId;
      await runCheck(ctx, { id: "cleanup:delete-synthetic", name: "Admin deletes synthetic item", role: "admin" }, async () => {
        const token = await ctx.tokens.token("admin");
        const response = await ctx.http.delete(`/api/v1/items/${encodeURIComponent(id)}`, { token });
        if (response.status !== 204 && response.status !== 404) {
          throw new CheckFailure(`cleanup delete http ${response.status}`, { kind: "cleanup", httpStatus: response.status });
        }
        const after = await ctx.http.get(`/api/v1/items/${encodeURIComponent(id)}`, { token });
        if (after.status !== 404) throw new CheckFailure(`synthetic item still present http ${after.status}`, { kind: "cleanup" });
        return { details: `deleted ${id}` };
      });
    }
    await session?.close();
  }
}

async function runProdVerification(ctx: SuiteContext, roles: Role[], driver: FunctionalDriver): Promise<void> {
  let sampleId: string | undefined;
  for (const role of roles) {
    const meta = { id: `published:list:${role}`, name: `Published items readable by ${role}`, role };
    if (!ctx.tokens.isConfigured(role)) {
      skipCheck(ctx, meta, `No credentials configured for ${role}.`);
      continue;
    }
    await runCheck(ctx, meta, async () => {
      const response = await ctx.http.get("/api/v1/items?status=published", { token: await ctx.tokens.token(role) });
      const parsed = ItemListSchema.safeParse(response.json);
      if (!parsed.success) {
        throw new CheckFailure(`published list schema mismatch http ${response.status}`, { kind: "schema", httpStatus: response.status, issues: schemaIssues(parsed.error) });
      }
      const wrong = parsed.data.items.filter((item) => item.status !== "published");
      if (wrong.length > 0) throw new CheckFailure("non-published items in published filter", { kind: "workflow", count: wrong.length });
      if (parsed.data.items.length === 0) throw new CheckFailure("no published items visible", { kind: "workflow", role });
      sampleId ??= parsed.data.items[0]!.id;
      return { details: `${parsed.data.items.length} published`, signals: { count: parsed.data.items.length } };
    });
  }

  if (sampleId !== undefined && ctx.tokens.isConfigured("admin")) {
    const id = sampleId;
    await runCheck(ctx, { id: "published:detail", name: "Published item detail state", role: "admin" }, async () => {
      await expectStatus(ctx, id, "published", "published detail");
      if (driver !== "ui") return { details: "API verified" };
      let session: BrowserSession;
      try {
        session = await BrowserSession.launch(ctx.config, ctx.policy);
      } catch (error) {
        ctx.notes.push((error as Error).message);
        return { details: "API verified (browser unavailable)" };
      }
      try {
        const { context } = await session.contextFor("admin");
        const page = await context.newPage();
        await page.goto(WORKFLOW_SELECTORS.itemDetailPath(id), { waitUntil: "domcontentloaded" });
        const text = (await page.locator(WORKFLOW_SELECTORS.itemStatus).first().textContent())?.trim();
        if (text !== "published") throw new CheckFailure(`detail page shows ${text ?? "nothing"}`, { kind: "ui", shownStatus: text ?? null });
        return { details: "API and UI show published" };
      } finally {
        await session.close();
      }
    });
  }

  if (ctx.tokens.isConfigured("creator")) {
    await runCheck(ctx, { id: "rbac:creator-admin-read-denied", name: "Creator denied admin user list", role: "creator" }, async () => {
      const response = await ctx.http.get("/api/v1/admin/users", { token: await ctx.tokens.token("creator") });
      if (response.status !== 403) {
        const leaked = AdminUsersSchema.safeParse(response.json).success;
        throw new CheckFailure(`creator admin read http ${response.status}`, { kind: "rbac", httpStatus: response.status, leakedData: leaked });
      }
    });
  }

  if (!ctx.policy.isReadOnly) return;
  await runCheck(ctx, { id: "guard:write-refused", name: "Prod refuses workflow writes" }, async () => {
    try {
      await ctx.http.post("/api/v1/items", { title: `${SYNTHETIC_PREFIX}prod-guard-probe` });
    } catch (error) {
      if (error instanceof PolicyViolationError) return { details: "Create-draft write refused before network." };
      throw error;
    }
    throw new CheckFailure("prod write was not refused", { kind: "policy" });
  });
}

export async function runFunctional(
  ctx: SuiteContext,
  options: { mode: "full" | "read-only"; roles: Role[]; driver: FunctionalDriver },
): Promise<void> {
  if (options.mode === "full" && !ctx.policy.isReadOnly) {
    ctx.notes.push("Full CRUD workflow: creator -> reviewer -> admin with deterministic cleanup.");
    await runPreprodWorkflow(ctx, options.driver);
    return;
  }
  ctx.notes.push("Read-only verification: published state and RBAC reads only; writes refused.");
  await runProdVerification(ctx, options.roles, options.driver);
}
