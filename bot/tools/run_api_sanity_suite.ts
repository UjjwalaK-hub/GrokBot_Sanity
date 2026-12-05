import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { executeSuite } from "../../suites/index.js";
import { historyStore, suiteInput } from "../lib/tool-inputs.js";

export default defineTool({
  description: prompt`
    Run BTS Studio API sanity: REST and GraphQL endpoint health with zod
    response-schema validation, RBAC permission boundaries (for example,
    creator must not reach admin-only endpoints), and P95 latency budgets.
    On preprod it also sends mutating RBAC probes that must be denied; on
    prod those probes are skipped and the API client refuses every write.
  `,
  inputSchema: suiteInput,
  effect: ({ environment }) => (environment === "prod" ? "read" : "write"),
  dryRunResult: ({ environment }) => ({ suite: "api-sanity", environment, status: "dry_run", executed: false }),
  async execute({ environment, roles }, ctx) {
    return executeSuite("api-sanity", { environment, roles }, { kv: historyStore(ctx.host.kv) });
  },
});
