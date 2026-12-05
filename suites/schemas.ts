import * as z from "zod/v4";

export const HealthSchema = z.object({
  status: z.enum(["ok", "degraded", "down"]),
  version: z.string().min(1),
  uptimeSeconds: z.number().nonnegative(),
  checks: z.record(z.string(), z.enum(["ok", "degraded", "down"])),
});

export const RoleSchema = z.enum(["creator", "reviewer", "admin"]);

export const MeSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1),
  role: RoleSchema,
  permissions: z.array(z.string()),
});

export const ItemSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  status: z.enum(["draft", "in_review", "approved", "published"]),
  createdBy: z.string(),
  synthetic: z.boolean().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const ItemListSchema = z.object({
  items: z.array(ItemSchema),
  total: z.number().int().nonnegative(),
});

export const AdminUsersSchema = z.object({
  users: z.array(z.object({ id: z.string(), username: z.string(), role: RoleSchema })),
});

export const GraphqlHealthSchema = z.object({
  data: z.object({
    health: z.object({ status: z.string(), version: z.string() }),
    publishedItems: z.array(z.object({ id: z.string(), title: z.string(), status: z.literal("published") })),
  }),
});

export const TokenSchema = z.object({ token: z.string().min(1) });

/** Compact, JSON-safe list of the first schema issues for evidence. */
export function schemaIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 5).map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.message}`);
}
