import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import type { TargetConfig } from "./config.js";
import { hasCredentials } from "./config.js";
import type { EnvironmentPolicy } from "./policy.js";
import type { Role } from "./types.js";

export class BrowserUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BrowserUnavailableError";
  }
}

export type AuthMode = "storage-state-reused" | "fresh-login" | "token";

export type RoleContext = {
  role: Role;
  context: BrowserContext;
  authMode: AuthMode;
};

export type PageObservations = {
  consoleErrors: string[];
  pageErrors: string[];
  serverErrors: { url: string; status: number; method: string }[];
  failedRequests: { url: string; method: string; error: string }[];
};

const MAX_OBSERVATIONS = 20;

function push<T>(list: T[], value: T): void {
  if (list.length < MAX_OBSERVATIONS) list.push(value);
}

/** Collects console errors, uncaught page errors, 5xx responses and failed requests. */
export function observePage(page: Page): PageObservations {
  const observations: PageObservations = { consoleErrors: [], pageErrors: [], serverErrors: [], failedRequests: [] };
  page.on("console", (message) => {
    if (message.type() === "error") push(observations.consoleErrors, message.text().slice(0, 500));
  });
  page.on("pageerror", (error) => push(observations.pageErrors, `${error.name}: ${error.message}`.slice(0, 500)));
  page.on("response", (response) => {
    if (response.status() >= 500) {
      push(observations.serverErrors, {
        url: response.url(),
        status: response.status(),
        method: response.request().method(),
      });
    }
  });
  page.on("requestfailed", (request) => {
    push(observations.failedRequests, {
      url: request.url(),
      method: request.method(),
      error: request.failure()?.errorText ?? "unknown",
    });
  });
  return observations;
}

export function storageStatePath(config: TargetConfig, role: Role): string {
  const host = new URL(config.baseUrl).host.replace(/[^a-zA-Z0-9.-]/g, "_");
  return path.join(config.storageStateDir, `${config.environment}-${host}-${role}.json`);
}

async function isFresh(file: string, maxAgeMs: number): Promise<boolean> {
  try {
    const info = await stat(file);
    return Date.now() - info.mtimeMs < maxAgeMs;
  } catch {
    return false;
  }
}

/**
 * One headless Chromium per suite run, with one isolated context per BTS
 * Studio role. On prod every context gets a route interceptor that aborts
 * mutating requests through the shared {@link EnvironmentPolicy}.
 */
export class BrowserSession {
  private readonly contexts = new Map<Role, RoleContext>();

  private constructor(
    private readonly browser: Browser,
    readonly config: TargetConfig,
    readonly policy: EnvironmentPolicy,
  ) {}

  static async launch(config: TargetConfig, policy: EnvironmentPolicy): Promise<BrowserSession> {
    try {
      const browser = await chromium.launch({ headless: true });
      return new BrowserSession(browser, config, policy);
    } catch (error) {
      throw new BrowserUnavailableError(
        `Headless Chromium could not start (${(error as Error).message.split("\n")[0]}). Run \`npx playwright install chromium\` on the serve host.`,
      );
    }
  }

  private async newGuardedContext(storageState?: string, token?: string): Promise<BrowserContext> {
    const context = await this.browser.newContext({
      baseURL: this.config.baseUrl,
      storageState,
      extraHTTPHeaders: token === undefined ? undefined : { authorization: `Bearer ${token}` },
      ignoreHTTPSErrors: false,
    });
    context.setDefaultNavigationTimeout(this.config.budgets.navigationTimeoutMs);
    context.setDefaultTimeout(this.config.budgets.navigationTimeoutMs);
    if (this.policy.isReadOnly) {
      await context.route("**/*", async (route) => {
        const request = route.request();
        const decision = this.policy.evaluate({
          method: request.method(),
          url: request.url(),
          body: request.postData(),
        });
        if (decision.allowed) {
          await route.continue();
          return;
        }
        this.policy.record({ method: request.method(), url: request.url() }, "browser", decision.reason);
        await route.abort("blockedbyclient");
      });
    }
    if (token !== undefined) {
      const url = new URL(this.config.baseUrl);
      await context.addCookies([
        {
          name: this.config.login.sessionCookieName,
          value: token,
          domain: url.hostname,
          path: "/",
          secure: url.protocol === "https:",
          httpOnly: true,
          sameSite: "Lax",
        },
      ]);
    }
    return context;
  }

  private async sessionIsValid(context: BrowserContext): Promise<boolean> {
    try {
      const response = await context.request.get(this.config.paths.me, { failOnStatusCode: false, maxRedirects: 0 });
      return response.status() === 200;
    } catch {
      return false;
    }
  }

  private async login(role: Role): Promise<BrowserContext> {
    const creds = this.config.credentials[role];
    const context = await this.newGuardedContext();
    const page = await context.newPage();
    try {
      await page.goto(this.config.login.loginPath);
      await page.fill(this.config.login.usernameSelector, creds.username ?? "");
      await page.fill(this.config.login.passwordSelector, creds.password ?? "");
      await Promise.all([
        page.waitForURL(this.config.login.successUrlPattern),
        page.click(this.config.login.submitSelector),
      ]);
    } catch (error) {
      await context.close();
      throw new Error(`SSO login for ${role} did not reach ${this.config.login.successUrlPattern}: ${(error as Error).message.split("\n")[0]}`);
    } finally {
      if (!page.isClosed()) await page.close().catch(() => undefined);
    }
    return context;
  }

  /** Returns the role's context, reusing a fresh `storageState` or logging in again. */
  async contextFor(role: Role, options: { forceLogin?: boolean } = {}): Promise<RoleContext> {
    const existing = this.contexts.get(role);
    if (existing !== undefined && options.forceLogin !== true) return existing;

    const creds = this.config.credentials[role];
    if (!hasCredentials(creds)) {
      throw new Error(`No credentials configured for role ${role}.`);
    }

    let roleContext: RoleContext;
    if (creds.token !== undefined) {
      roleContext = { role, context: await this.newGuardedContext(undefined, creds.token), authMode: "token" };
    } else {
      const file = storageStatePath(this.config, role);
      let reused: BrowserContext | undefined;
      if (options.forceLogin !== true && (await isFresh(file, this.config.storageStateMaxAgeMs))) {
        const candidate = await this.newGuardedContext(file);
        if (await this.sessionIsValid(candidate)) reused = candidate;
        else await candidate.close();
      }
      if (reused !== undefined) {
        roleContext = { role, context: reused, authMode: "storage-state-reused" };
      } else {
        const context = await this.login(role);
        await mkdir(this.config.storageStateDir, { recursive: true, mode: 0o700 });
        await context.storageState({ path: file });
        roleContext = { role, context, authMode: "fresh-login" };
      }
    }
    if (existing !== undefined) await existing.context.close().catch(() => undefined);
    this.contexts.set(role, roleContext);
    return roleContext;
  }

  async close(): Promise<void> {
    for (const { context } of this.contexts.values()) await context.close().catch(() => undefined);
    this.contexts.clear();
    await this.browser.close().catch(() => undefined);
  }
}
