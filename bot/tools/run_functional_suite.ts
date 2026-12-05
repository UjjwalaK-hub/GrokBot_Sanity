import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { executeSuite } from "../../suites/index.js";
import { environmentInput, historyStore, rolesInput } from "../lib/tool-inputs.js";

export default defineTool({
  description: prompt`
    Run the end-to-end multi-role BTS Studio workflow.
    preprod (mode auto/full): creator creates a synthetic draft and submits
    it, reviewer approves, admin publishes and verifies, then the synthetic
    item is deleted. prod: read-only verification of published state and RBAC
    reads only. Requesting mode "full" on prod is refused with status
    "policy_violation" and nothing is sent to prod.
  `,
  inputSchema: z.object({
    environment: environmentInput,
    roles: rolesInput,
    mode: z
      .enum(["auto", "full", "read-only"])
      .default("auto")
      .describe("auto = full CRUD on preprod, read-only on prod. full on prod is refused."),
    driver: z
      .enum(["ui", "api"])
      .default("ui")
      .describe("ui drives BTS Studio pages with Playwright; api uses REST calls only."),
  }),
  effect: ({ environment, mode }) => (environment === "prod" || mode === "read-only" ? "read" : "write"),
  dryRunResult: ({ environment, mode }) => ({ suite: "functional", environment, mode, status: "dry_run", executed: false }),
  async execute({ environment, roles, mode, driver }, ctx) {
    return executeSuite("functional", { environment, roles, mode, driver }, { kv: historyStore(ctx.host.kv) });
  },
});
