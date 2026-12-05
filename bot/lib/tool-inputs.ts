import * as z from "zod/v4";
import type { KvStore } from "../../suites/core/history.js";
import { ENVIRONMENTS, ROLES } from "../../suites/core/types.js";

export const environmentInput = z
  .enum(ENVIRONMENTS)
  .describe("Target environment. `prod` is always read-only; writes are refused by a deterministic guard.");

export const rolesInput = z
  .array(z.enum(ROLES))
  .min(1)
  .optional()
  .describe("BTS Studio roles to exercise. Defaults to all of creator, reviewer, admin.");

export const suiteInput = z.object({
  environment: environmentInput,
  roles: rolesInput,
});

/** `ctx.host.kv` narrowed to the structural store the suites use. */
export function historyStore(kv: { get(key: string): Promise<unknown>; put(key: string, value: never): Promise<void> }): KvStore {
  return kv;
}
