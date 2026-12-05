import { readFileSync } from "node:fs";
import * as z from "zod/v4";
import type { EnvSource } from "./core/config.js";
import type { Role } from "./core/types.js";
import { ROLES } from "./core/types.js";

const RoleEnum = z.enum(ROLES);

const UiRouteSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  path: z.string().startsWith("/"),
  roles: z.array(RoleEnum).min(1),
  landmarks: z.array(z.string().min(1)).min(1),
  heading: z.string().optional(),
  /** Roles that must be refused (HTTP 403 or an access-denied marker). */
  deniedFor: z.array(RoleEnum).default([]),
});

export type UiRoute = z.infer<typeof UiRouteSchema>;

/** Critical BTS Studio routes. Override with `BTS_UI_ROUTES_FILE` (JSON array). */
export const DEFAULT_UI_ROUTES: UiRoute[] = [
  {
    id: "dashboard",
    path: "/studio",
    roles: ["creator", "reviewer", "admin"],
    landmarks: ['header[role="banner"]', 'nav[aria-label="Studio navigation"]', "main h1", '[data-testid="user-badge"]'],
    heading: "Studio Dashboard",
    deniedFor: [],
  },
  {
    id: "items",
    path: "/studio/items",
    roles: ["creator", "admin"],
    landmarks: ["main h1", '[data-testid="items-table"]', '[data-testid="new-item-form"]'],
    heading: "Content Items",
    deniedFor: ["reviewer"],
  },
  {
    id: "review",
    path: "/studio/review",
    roles: ["reviewer", "admin"],
    landmarks: ["main h1", '[data-testid="review-queue"]'],
    heading: "Review Queue",
    deniedFor: ["creator"],
  },
  {
    id: "admin",
    path: "/studio/admin",
    roles: ["admin"],
    landmarks: ["main h1", '[data-testid="publish-queue"]'],
    heading: "Admin Console",
    deniedFor: ["creator", "reviewer"],
  },
];

export const ACCESS_DENIED_SELECTOR = '[data-testid="access-denied"]';

export function loadUiRoutes(env: EnvSource): UiRoute[] {
  const file = env.BTS_UI_ROUTES_FILE;
  if (file === undefined || file.trim() === "") return DEFAULT_UI_ROUTES;
  const parsed = z.array(UiRouteSchema).min(1).parse(JSON.parse(readFileSync(file, "utf8")));
  return parsed;
}

export type RbacProbe = {
  id: string;
  method: "GET" | "POST" | "DELETE";
  path: string;
  role: Role;
  expect: "allow" | "deny";
  /** Mutating probes run on preprod only; the prod guard would block them. */
  mutating: boolean;
};

export const RBAC_PROBES: RbacProbe[] = [
  { id: "admin-users-admin", method: "GET", path: "/api/v1/admin/users", role: "admin", expect: "allow", mutating: false },
  { id: "admin-users-creator", method: "GET", path: "/api/v1/admin/users", role: "creator", expect: "deny", mutating: false },
  { id: "admin-users-reviewer", method: "GET", path: "/api/v1/admin/users", role: "reviewer", expect: "deny", mutating: false },
  { id: "admin-settings-creator", method: "POST", path: "/api/v1/admin/settings", role: "creator", expect: "deny", mutating: true },
  { id: "admin-settings-reviewer", method: "POST", path: "/api/v1/admin/settings", role: "reviewer", expect: "deny", mutating: true },
  { id: "publish-creator", method: "POST", path: "/api/v1/items/grokbot-rbac-probe/publish", role: "creator", expect: "deny", mutating: true },
  { id: "publish-reviewer", method: "POST", path: "/api/v1/items/grokbot-rbac-probe/publish", role: "reviewer", expect: "deny", mutating: true },
  { id: "create-item-reviewer", method: "POST", path: "/api/v1/items", role: "reviewer", expect: "deny", mutating: true },
];

export const LATENCY_ENDPOINTS: { id: string; path: string; role: Role | null }[] = [
  { id: "health", path: "/api/health", role: null },
  { id: "me", path: "/api/v1/me", role: "creator" },
  { id: "items-published", path: "/api/v1/items?status=published", role: "creator" },
];

export const GRAPHQL_HEALTH_QUERY = "query GrokbotSanity { health { status version } publishedItems { id title status } }";

/** Harmless path used to prove the prod guard blocks writes before they leave the process. */
export const GUARD_PROBE_PATH = "/__grokbot_guard_probe__";
