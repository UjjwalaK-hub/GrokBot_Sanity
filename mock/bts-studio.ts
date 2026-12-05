import { randomUUID } from "node:crypto";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export type MockRole = "creator" | "reviewer" | "admin";

export type MockItem = {
  id: string;
  title: string;
  status: "draft" | "in_review" | "approved" | "published";
  createdBy: string;
  synthetic: boolean;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MockFaults = {
  /** Health endpoint reports `degraded` with HTTP 503. */
  healthDegraded?: boolean;
  /** Health endpoint returns a body that breaks the response schema. */
  healthSchemaDrift?: boolean;
  /** Added latency (ms) for every API response. */
  apiDelayMs?: number;
  /** API paths (exact) that respond with HTTP 500. */
  serverErrorPaths?: string[];
  /** Page paths whose HTML logs a console error. */
  consoleErrorPages?: string[];
  /** Page paths whose HTML throws an uncaught error. */
  pageErrorPages?: string[];
  /** Page paths rendered without their `<h1>` / nav landmarks (selector drift). */
  missingLandmarkPages?: string[];
  /** Page paths whose data fetch hits a 5xx endpoint. */
  brokenFetchPages?: string[];
  /** Creator may call admin-only endpoints (RBAC leak). */
  rbacLeak?: boolean;
  /** Every issued token / cookie is rejected (SSO session expiry). */
  expireSessions?: boolean;
  /** Approve leaves the item in `in_review` (workflow regression). */
  approveBroken?: boolean;
};

export type RequestLogEntry = { method: string; path: string; status: number; role: MockRole | null };

export type MockStudio = {
  url: string;
  port: number;
  items: Map<string, MockItem>;
  requests: RequestLogEntry[];
  faults: MockFaults;
  setFaults(faults: MockFaults): void;
  mutatingRequests(): RequestLogEntry[];
  /** Forget every issued session token, as if the IdP expired them. */
  revokeSessions(): void;
  close(): Promise<void>;
};

const USERS: Record<string, { password: string; role: MockRole; id: string }> = {
  creator: { password: "creator-pass", role: "creator", id: "u-creator" },
  reviewer: { password: "reviewer-pass", role: "reviewer", id: "u-reviewer" },
  admin: { password: "admin-pass", role: "admin", id: "u-admin" },
};

const PERMISSIONS: Record<MockRole, string[]> = {
  creator: ["items:read", "items:create", "items:submit"],
  reviewer: ["items:read", "items:review"],
  admin: ["items:read", "items:create", "items:review", "items:publish", "items:delete", "admin:*"],
};

const NAV: Record<MockRole, { href: string; label: string }[]> = {
  creator: [
    { href: "/studio", label: "Dashboard" },
    { href: "/studio/items", label: "Items" },
  ],
  reviewer: [
    { href: "/studio", label: "Dashboard" },
    { href: "/studio/review", label: "Review" },
  ],
  admin: [
    { href: "/studio", label: "Dashboard" },
    { href: "/studio/items", label: "Items" },
    { href: "/studio/review", label: "Review" },
    { href: "/studio/admin", label: "Admin" },
  ],
};

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key) out[key] = decodeURIComponent(rest.join("="));
  }
  return out;
}

export async function startMockStudio(options: { port?: number; faults?: MockFaults } = {}): Promise<MockStudio> {
  const tokens = new Map<string, string>();
  const items = new Map<string, MockItem>();
  const requests: RequestLogEntry[] = [];
  let faults: MockFaults = { ...options.faults };
  const startedAt = Date.now();

  const seed = (id: string, title: string): void => {
    const now = new Date(startedAt).toISOString();
    items.set(id, { id, title, status: "published", createdBy: "admin", synthetic: false, reviewNote: "seed", createdAt: now, updatedAt: now });
  };
  seed("item-welcome", "Welcome Guide");
  seed("item-brand-kit", "Brand Kit");

  const issueToken = (username: string): string => {
    const token = `mock-${randomUUID()}`;
    tokens.set(token, username);
    return token;
  };

  const userFor = (req: IncomingMessage): { username: string; role: MockRole; id: string } | null => {
    const auth = req.headers.authorization;
    const bearer = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : undefined;
    const cookie = parseCookies(req.headers.cookie).bts_session;
    const token = bearer ?? cookie;
    if (token === undefined || faults.expireSessions) return null;
    const username = tokens.get(token) ?? (token.startsWith("static-") ? token.slice(7) : undefined);
    if (username === undefined || USERS[username] === undefined) return null;
    return { username, role: USERS[username].role, id: USERS[username].id };
  };

  const page = (path: string, title: string, body: string, user: { username: string; role: MockRole } | null, script = ""): string => {
    const missing = faults.missingLandmarkPages?.includes(path) ?? false;
    const nav = user === null || missing
      ? ""
      : `<nav aria-label="Studio navigation"><ul>${NAV[user.role].map((l) => `<li><a href="${l.href}">${l.label}</a></li>`).join("")}</ul></nav>`;
    const header = user === null
      ? `<header role="banner"><span class="brand">BTS Studio</span></header>`
      : `<header role="banner"><span class="brand">BTS Studio</span><span data-testid="user-badge">${escapeHtml(user.username)} (${user.role})</span></header>`;
    const faultScripts: string[] = [];
    if (faults.consoleErrorPages?.includes(path)) faultScripts.push(`console.error("BTS widget failed to render: TypeError in StatusCard");`);
    if (faults.pageErrorPages?.includes(path)) faultScripts.push(`setTimeout(function(){ throw new Error("Uncaught render failure in StudioShell"); }, 0);`);
    if (faults.brokenFetchPages?.includes(path)) faultScripts.push(`fetch("/api/v1/broken-widget").catch(function(){});`);
    const h1 = missing ? `<div class="title">${escapeHtml(title)}</div>` : `<h1>${escapeHtml(title)}</h1>`;
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="application-name" content="BTS Studio"><title>${escapeHtml(title)} · BTS Studio</title></head>
<body><div id="bts-studio-root" data-app="bts-studio">${header}${nav}<main>${h1}${body}<div role="alert" id="error-banner" hidden></div></main></div>
<script>
async function api(method, url, body) {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
  if (res.status >= 500) { console.error("API " + method + " " + url + " failed with " + res.status); }
  if (!res.ok) { const banner = document.getElementById("error-banner"); banner.hidden = false; banner.textContent = method + " " + url + " -> " + res.status; throw new Error("HTTP " + res.status); }
  return res.status === 204 ? null : res.json();
}
${faultScripts.join("\n")}
${script}
</script></body></html>`;
  };

  const send = (res: ServerResponse, status: number, body: string, contentType: string, headers: Record<string, string> = {}): void => {
    res.writeHead(status, { "content-type": contentType, ...headers });
    res.end(body);
  };
  const json = (res: ServerResponse, status: number, value: unknown): void => {
    if (status === 204) {
      res.writeHead(204);
      res.end();
      return;
    }
    send(res, status, JSON.stringify(value), "application/json; charset=utf-8");
  };
  const html = (res: ServerResponse, status: number, body: string): void => send(res, status, body, "text/html; charset=utf-8");

  const itemsScript = `
const table = document.querySelector('[data-testid="items-table"] tbody');
function render(items) {
  table.innerHTML = items.map(function(i) {
    const submit = i.status === "draft" ? '<button data-action="submit" data-item-id="' + i.id + '">Submit for review</button>' : '';
    return '<tr data-testid="item-row" data-item-id="' + i.id + '" data-title="' + i.title + '"><td>' + i.title + '</td><td data-testid="item-status">' + i.status + '</td><td>' + submit + '</td></tr>';
  }).join("");
}
async function load() { const data = await api("GET", "/api/v1/items"); render(data.items); }
document.getElementById("new-item-form").addEventListener("submit", async function(e) {
  e.preventDefault();
  const title = document.getElementById("item-title").value;
  try { await api("POST", "/api/v1/items", { title: title, synthetic: title.indexOf("grokbot-sanity-") === 0 }); await load(); } catch (err) {}
});
table.addEventListener("click", async function(e) {
  const btn = e.target.closest('[data-action="submit"]');
  if (!btn) return;
  try { await api("POST", "/api/v1/items/" + btn.dataset.itemId + "/submit"); await load(); } catch (err) {}
});
load().then(function(){ document.body.dataset.ready = "true"; }).catch(function(){ document.body.dataset.ready = "error"; });`;

  const queueScript = (action: "approve" | "publish", status: string, list: string): string => `
const list = document.querySelector('[data-testid="${list}"]');
async function load() {
  const data = await api("GET", "/api/v1/items?status=${status}");
  list.innerHTML = data.items.map(function(i) {
    return '<li data-testid="queue-item" data-item-id="' + i.id + '" data-title="' + i.title + '">' + i.title + ' <button data-action="${action}" data-item-id="' + i.id + '">${action === "approve" ? "Approve" : "Publish"}</button></li>';
  }).join("") || '<li data-testid="queue-empty">Nothing waiting</li>';
}
list.addEventListener("click", async function(e) {
  const btn = e.target.closest('[data-action="${action}"]');
  if (!btn) return;
  try { await api("POST", "/api/v1/items/" + btn.dataset.itemId + "/${action}", { note: "Approved by GrokBOT sanity" }); await load(); } catch (err) {}
});
load().then(function(){ document.body.dataset.ready = "true"; }).catch(function(){ document.body.dataset.ready = "error"; });`;

  const handlePage = (req: IncomingMessage, res: ServerResponse, path: string): void => {
    const user = userFor(req);
    if (path === "/") {
      html(res, 200, page(path, "Welcome to BTS Studio", `<p>Sign in to manage studio content.</p><a href="/login">Sign in</a>`, null));
      return;
    }
    if (path === "/login") {
      html(res, 200, page(path, "Sign in", `<form method="post" action="/auth/login" data-testid="sso-login">
<label>Username <input id="username" name="username" autocomplete="username"></label>
<label>Password <input id="password" name="password" type="password" autocomplete="current-password"></label>
<button type="submit">Sign in</button></form>`, null));
      return;
    }
    if (user === null) {
      send(res, 302, "", "text/plain", { location: "/login" });
      return;
    }
    const denied = (): void => html(res, 403, page(path, "Access denied", `<p data-testid="access-denied">Your role does not allow this page.</p>`, user));
    if (path === "/studio") {
      html(res, 200, page(path, "Studio Dashboard", `<section data-testid="dashboard-summary"><p id="whoami">Loading…</p><p data-testid="published-count"></p></section>`, user, `
api("GET", "/api/v1/me").then(function(me){ document.getElementById("whoami").textContent = "Signed in as " + me.username + " (" + me.role + ")"; });
api("GET", "/api/v1/items?status=published").then(function(d){ document.querySelector('[data-testid="published-count"]').textContent = d.total + " published"; document.body.dataset.ready = "true"; });`));
      return;
    }
    if (path === "/studio/items") {
      if (user.role === "reviewer") return denied();
      html(res, 200, page(path, "Content Items", `<form id="new-item-form" data-testid="new-item-form"><input id="item-title" placeholder="Title"><button id="create-item" type="submit">Create draft</button></form>
<table data-testid="items-table"><thead><tr><th>Title</th><th>Status</th><th></th></tr></thead><tbody></tbody></table>`, user, itemsScript));
      return;
    }
    if (path === "/studio/review") {
      if (user.role === "creator") return denied();
      html(res, 200, page(path, "Review Queue", `<ul data-testid="review-queue"></ul>`, user, queueScript("approve", "in_review", "review-queue")));
      return;
    }
    if (path === "/studio/admin") {
      if (user.role !== "admin") return denied();
      html(res, 200, page(path, "Admin Console", `<h2>Ready to publish</h2><ul data-testid="publish-queue"></ul><h2>Users</h2><p data-testid="user-count"></p>`, user, `
api("GET", "/api/v1/admin/users").then(function(d){ document.querySelector('[data-testid="user-count"]').textContent = d.users.length + " users"; });
${queueScript("publish", "approved", "publish-queue")}`));
      return;
    }
    const detail = /^\/studio\/items\/([^/]+)$/.exec(path);
    if (detail) {
      const item = items.get(detail[1]!);
      if (item === undefined) {
        html(res, 404, page(path, "Not found", `<p>Item not found.</p>`, user));
        return;
      }
      html(res, 200, page(path, item.title, `<dl><dt>Status</dt><dd data-testid="item-status">${item.status}</dd><dt>Owner</dt><dd>${escapeHtml(item.createdBy)}</dd></dl>`, user));
      return;
    }
    html(res, 404, page(path, "Not found", `<p>Page not found.</p>`, user));
  };

  const handleApi = async (req: IncomingMessage, res: ServerResponse, url: URL, method: string): Promise<void> => {
    const path = url.pathname;
    if (faults.apiDelayMs) await new Promise((resolve) => setTimeout(resolve, faults.apiDelayMs));
    if (faults.serverErrorPaths?.includes(path) || path === "/api/v1/broken-widget") {
      json(res, 500, { error: "internal_error", message: "Simulated upstream failure" });
      return;
    }
    if (path === "/api/health" && method === "GET") {
      if (faults.healthSchemaDrift) return json(res, 200, { ok: true });
      const degraded = faults.healthDegraded === true;
      json(res, degraded ? 503 : 200, {
        status: degraded ? "degraded" : "ok",
        version: "2026.12.0-mock",
        uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        checks: { database: degraded ? "down" : "ok", search: "ok", storage: "ok" },
      });
      return;
    }
    const body = MUTATING.has(method) ? await readBody(req) : "";
    if (path === "/auth/token" && method === "POST") {
      let parsed: { username?: string; password?: string } = {};
      try {
        parsed = JSON.parse(body || "{}");
      } catch {
        return json(res, 400, { error: "invalid_json" });
      }
      const account = parsed.username === undefined ? undefined : USERS[parsed.username];
      if (account === undefined || account.password !== parsed.password) return json(res, 401, { error: "invalid_credentials" });
      return json(res, 200, { token: issueToken(parsed.username!), role: account.role, expiresInSeconds: 3600 });
    }
    if (path === "/graphql" && method === "POST") {
      const user = userFor(req);
      let query = "";
      try {
        query = String((JSON.parse(body || "{}") as { query?: unknown }).query ?? "");
      } catch {
        return json(res, 400, { errors: [{ message: "invalid JSON" }] });
      }
      if (/\bmutation\b/.test(query)) return json(res, 400, { errors: [{ message: "Mutations are not supported" }] });
      const data: Record<string, unknown> = {};
      if (query.includes("health")) data.health = { status: faults.healthDegraded ? "degraded" : "ok", version: "2026.12.0-mock" };
      if (query.includes("publishedItems")) {
        if (user === null) return json(res, 401, { errors: [{ message: "unauthenticated" }] });
        data.publishedItems = [...items.values()].filter((i) => i.status === "published").map((i) => ({ id: i.id, title: i.title, status: i.status }));
      }
      if (query.includes("me")) data.me = user === null ? null : { username: user.username, role: user.role };
      return json(res, 200, { data });
    }

    const user = userFor(req);
    if (user === null) return json(res, 401, { error: "unauthenticated" });
    const role = user.role;
    const isAdmin = role === "admin" || (faults.rbacLeak === true && role === "creator");

    if (path === "/api/v1/me" && method === "GET") {
      return json(res, 200, { id: user.id, username: user.username, role, permissions: PERMISSIONS[role] });
    }
    if (path === "/api/v1/admin/users" && method === "GET") {
      if (!isAdmin) return json(res, 403, { error: "forbidden" });
      return json(res, 200, { users: Object.entries(USERS).map(([username, u]) => ({ id: u.id, username, role: u.role })) });
    }
    if (path === "/api/v1/admin/settings" && method === "POST") {
      if (!isAdmin) return json(res, 403, { error: "forbidden" });
      return json(res, 200, { updated: true });
    }
    if (path === "/api/v1/items" && method === "GET") {
      const status = url.searchParams.get("status");
      const list = [...items.values()].filter((i) => status === null || i.status === status);
      return json(res, 200, { items: list, total: list.length });
    }
    if (path === "/api/v1/items" && method === "POST") {
      if (role === "reviewer") return json(res, 403, { error: "forbidden" });
      let parsed: { title?: unknown; synthetic?: unknown } = {};
      try {
        parsed = JSON.parse(body || "{}");
      } catch {
        return json(res, 400, { error: "invalid_json" });
      }
      if (typeof parsed.title !== "string" || parsed.title.trim() === "") return json(res, 422, { error: "title_required" });
      const now = new Date().toISOString();
      const item: MockItem = { id: `item-${randomUUID()}`, title: parsed.title.trim(), status: "draft", createdBy: user.username, synthetic: parsed.synthetic === true, reviewNote: null, createdAt: now, updatedAt: now };
      items.set(item.id, item);
      return json(res, 201, item);
    }
    const itemMatch = /^\/api\/v1\/items\/([^/]+)(?:\/(submit|approve|publish))?$/.exec(path);
    if (itemMatch) {
      const [, id, action] = itemMatch;
      const allowed: Record<string, boolean> = {
        submit: role === "creator" || role === "admin",
        approve: role === "reviewer" || role === "admin",
        publish: isAdmin,
      };
      if (action !== undefined && method === "POST" && !allowed[action]) return json(res, 403, { error: "forbidden" });
      const item = items.get(id!);
      if (method === "DELETE") {
        if (item === undefined) return json(res, 404, { error: "not_found" });
        if (!(role === "admin" || (item.createdBy === user.username && item.status === "draft"))) return json(res, 403, { error: "forbidden" });
        items.delete(item.id);
        return json(res, 204, null);
      }
      if (item === undefined) return json(res, 404, { error: "not_found" });
      if (action === undefined && method === "GET") return json(res, 200, item);
      if (method !== "POST" || action === undefined) return json(res, 405, { error: "method_not_allowed" });
      const transitions: Record<string, [MockItem["status"], MockItem["status"]]> = {
        submit: ["draft", "in_review"],
        approve: ["in_review", "approved"],
        publish: ["approved", "published"],
      };
      const [from, to] = transitions[action]!;
      if (item.status !== from) return json(res, 409, { error: "invalid_transition", status: item.status });
      if (!(action === "approve" && faults.approveBroken)) item.status = to;
      if (action === "approve") {
        try {
          item.reviewNote = String((JSON.parse(body || "{}") as { note?: unknown }).note ?? "");
        } catch {
          item.reviewNote = "";
        }
      }
      item.updatedAt = new Date().toISOString();
      return json(res, 200, item);
    }
    json(res, 404, { error: "not_found" });
  };

  const server = http.createServer(async (req, res) => {
    const method = (req.method ?? "GET").toUpperCase();
    const url = new URL(req.url ?? "/", "http://localhost");
    res.on("finish", () => {
      requests.push({ method, path: url.pathname, status: res.statusCode, role: userFor(req)?.role ?? null });
    });
    try {
      if (url.pathname === "/auth/login" && method === "POST") {
        const form = new URLSearchParams(await readBody(req));
        const username = form.get("username") ?? "";
        const account = USERS[username];
        if (account === undefined || account.password !== form.get("password")) {
          html(res, 401, page("/login", "Sign in failed", `<p role="alert">Invalid credentials.</p><a href="/login">Try again</a>`, null));
          return;
        }
        const token = issueToken(username);
        send(res, 303, "", "text/plain", { location: "/studio", "set-cookie": `bts_session=${token}; Path=/; HttpOnly; SameSite=Lax` });
        return;
      }
      if (url.pathname.startsWith("/api/") || url.pathname === "/graphql" || url.pathname === "/auth/token") {
        await handleApi(req, res, url, method);
        return;
      }
      if (method !== "GET") {
        json(res, 404, { error: "not_found" });
        return;
      }
      handlePage(req, res, url.pathname);
    } catch (error) {
      json(res, 500, { error: "mock_crash", message: (error as Error).message });
    }
  });

  await new Promise<void>((resolve) => server.listen(options.port ?? 0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    port,
    items,
    requests,
    get faults() {
      return faults;
    },
    setFaults(next: MockFaults) {
      faults = { ...next };
    },
    mutatingRequests() {
      return requests.filter((entry) => MUTATING.has(entry.method));
    },
    revokeSessions() {
      tokens.clear();
    },
    close() {
      return new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      });
    },
  };
}
