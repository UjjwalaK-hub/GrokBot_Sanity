import type { Page } from "playwright";
import { BrowserSession, BrowserUnavailableError, observePage, type PageObservations } from "./core/browser.js";
import { CheckFailure, runCheck, skipCheck, type SuiteContext } from "./core/run.js";
import type { JsonRecord, Role } from "./core/types.js";
import { ACCESS_DENIED_SELECTOR, GUARD_PROBE_PATH, type UiRoute } from "./catalog.js";

const SETTLE_MS = 5_000;

type PageEvidence = {
  finalUrl: string;
  httpStatus: number | null;
  title: string;
  heading: string | null;
  missingLandmarks: string[];
  bodyExcerpt: string;
  loadMs: number;
};

async function visit(page: Page, path: string, landmarks: string[]): Promise<PageEvidence> {
  const started = performance.now();
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: SETTLE_MS }).catch(() => undefined);
  const loadMs = Math.round(performance.now() - started);
  const missingLandmarks: string[] = [];
  for (const selector of landmarks) {
    const visible = await page.locator(selector).first().isVisible().catch(() => false);
    if (!visible) missingLandmarks.push(selector);
  }
  const heading = await page.locator("main h1").first().textContent({ timeout: 500 }).catch(() => null);
  const bodyText = await page.locator("body").innerText({ timeout: 1_000 }).catch(() => "");
  return {
    finalUrl: page.url(),
    httpStatus: response?.status() ?? null,
    title: await page.title().catch(() => ""),
    heading: heading?.trim() ?? null,
    missingLandmarks,
    bodyExcerpt: bodyText.replace(/\s+/g, " ").trim().slice(0, 400),
    loadMs,
  };
}

function evidenceSignals(evidence: PageEvidence, observations: PageObservations): JsonRecord {
  return {
    kind: "ui",
    finalUrl: evidence.finalUrl,
    httpStatus: evidence.httpStatus,
    title: evidence.title,
    heading: evidence.heading,
    missingLandmarks: evidence.missingLandmarks,
    bodyExcerpt: evidence.bodyExcerpt,
    loadMs: evidence.loadMs,
    consoleErrors: observations.consoleErrors,
    pageErrors: observations.pageErrors,
    serverErrors: observations.serverErrors,
    failedRequests: observations.failedRequests.filter((entry) => !entry.error.includes("BLOCKED_BY_CLIENT")),
  };
}

function isLoginRedirect(ctx: SuiteContext, finalUrl: string, requestedPath: string): boolean {
  const pathname = new URL(finalUrl).pathname;
  return pathname === ctx.config.login.loginPath && requestedPath !== ctx.config.login.loginPath;
}

/**
 * Headless UI sanity across critical BTS Studio routes for each role:
 * landmarks, console errors, uncaught page errors, 5xx responses, and
 * RBAC page denials, with DOM evidence for AI triage.
 */
export async function runUiSanity(ctx: SuiteContext, roles: Role[], routes: UiRoute[]): Promise<void> {
  let session: BrowserSession;
  try {
    session = await BrowserSession.launch(ctx.config, ctx.policy);
  } catch (error) {
    await runCheck(ctx, { id: "browser", name: "Headless browser available" }, async () => {
      const message = error instanceof BrowserUnavailableError ? error.message : (error as Error).message;
      throw new CheckFailure("headless chromium unavailable", { kind: "infra", component: "playwright" }, message);
    });
    return;
  }

  try {
    for (const role of roles) {
      const loginMeta = { id: `login:${role}`, name: `Browser SSO session for ${role}`, role };
      if (!ctx.tokens.isConfigured(role)) {
        skipCheck(ctx, loginMeta, `No credentials configured for ${role}.`);
        continue;
      }
      let authMode = "";
      const login = await runCheck(ctx, loginMeta, async () => {
        const roleContext = await session.contextFor(role);
        authMode = roleContext.authMode;
        return { details: `session via ${authMode}`, signals: { authMode } };
      });
      if (login.status !== "pass") {
        if (login.signals !== undefined) login.signals.kind = "auth";
        continue;
      }

      for (const route of routes.filter((candidate) => candidate.roles.includes(role))) {
        await runCheck(ctx, { id: `route:${route.id}:${role}`, name: `${route.path} as ${role}`, role }, async () => {
          let { context } = await session.contextFor(role);
          let page = await context.newPage();
          let observations = observePage(page);
          try {
            let evidence = await visit(page, route.path, route.landmarks);
            if (isLoginRedirect(ctx, evidence.finalUrl, route.path) && authMode === "storage-state-reused") {
              await page.close();
              ({ context } = await session.contextFor(role, { forceLogin: true }));
              ctx.notes.push(`Refreshed expired storageState for ${role}.`);
              page = await context.newPage();
              observations = observePage(page);
              evidence = await visit(page, route.path, route.landmarks);
            }
            const signals = evidenceSignals(evidence, observations);
            const reasons: string[] = [];
            if (isLoginRedirect(ctx, evidence.finalUrl, route.path)) {
              signals.kind = "auth";
              throw new CheckFailure("redirected to login (session expired)", signals);
            }
            if (evidence.httpStatus !== null && evidence.httpStatus >= 400) reasons.push(`http ${evidence.httpStatus}`);
            if (observations.serverErrors.length > 0) {
              reasons.push(`5xx responses ${[...new Set(observations.serverErrors.map((entry) => new URL(entry.url).pathname))].join(",")}`);
            }
            if (observations.pageErrors.length > 0) reasons.push("uncaught page errors");
            if (evidence.missingLandmarks.length > 0) reasons.push(`missing landmarks ${evidence.missingLandmarks.join(" | ")}`);
            if (route.heading !== undefined && evidence.heading !== null && !evidence.heading.includes(route.heading)) {
              reasons.push(`heading mismatch`);
              signals.expectedHeading = route.heading;
            }
            if (observations.consoleErrors.length > 0) reasons.push("console errors");
            if (reasons.length > 0) throw new CheckFailure(reasons.join("; "), signals);
            return { details: `OK in ${evidence.loadMs}ms`, signals: { loadMs: evidence.loadMs, heading: evidence.heading } };
          } finally {
            await page.close().catch(() => undefined);
          }
        });
      }

      for (const route of routes.filter((candidate) => candidate.deniedFor.includes(role))) {
        await runCheck(ctx, { id: `rbac-ui:${route.id}:${role}`, name: `${route.path} denied for ${role}`, role }, async () => {
          const { context } = await session.contextFor(role);
          const page = await context.newPage();
          const observations = observePage(page);
          try {
            const evidence = await visit(page, route.path, route.landmarks);
            const deniedMarker = await page.locator(ACCESS_DENIED_SELECTOR).first().isVisible().catch(() => false);
            const redirectedAway = new URL(evidence.finalUrl).pathname !== route.path;
            if (evidence.httpStatus === 403 || evidence.httpStatus === 404 || deniedMarker || redirectedAway) {
              return { details: `denied (http ${evidence.httpStatus ?? "n/a"})` };
            }
            const leaked = route.landmarks.filter((selector) => !evidence.missingLandmarks.includes(selector));
            const signals = evidenceSignals(evidence, observations);
            signals.kind = "rbac";
            signals.leakedLandmarks = leaked;
            throw new CheckFailure(`rbac leak ${role} can open ${route.id}`, signals);
          } finally {
            await page.close().catch(() => undefined);
          }
        });
      }
    }

    if (ctx.policy.isReadOnly) {
      const role = roles.find((candidate) => ctx.tokens.isConfigured(candidate));
      if (role !== undefined) {
        await runCheck(ctx, { id: "guard:browser-interceptor", name: "Prod browser write interceptor armed", role }, async () => {
          const { context } = await session.contextFor(role);
          const page = await context.newPage();
          try {
            await page.goto(ctx.config.paths.shell, { waitUntil: "domcontentloaded" });
            const before = ctx.policy.blockedRequests.length;
            const outcome = await page.evaluate(async (probe) => {
              try {
                const res = await fetch(probe, { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
                return `sent:${res.status}`;
              } catch {
                return "blocked";
              }
            }, GUARD_PROBE_PATH);
            const recorded = ctx.policy.blockedRequests.length > before;
            if (outcome !== "blocked" || !recorded) {
              throw new CheckFailure("browser write interceptor not armed", { kind: "policy", outcome, recorded });
            }
            return { details: "Synthetic POST aborted in the browser before reaching prod." };
          } finally {
            await page.close().catch(() => undefined);
          }
        });
      }
    }
  } finally {
    await session.close();
  }
}
