import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { executeSuite } from "../../suites/index.js";
import { historyStore, suiteInput } from "../lib/tool-inputs.js";

export default defineTool({
  description: prompt`
    Run the BTS Studio smoke suite: UI shell reachability, core health
    endpoint, SSO/auth session per role, and response-time budget.
    Fast critical-path gate that is safe on preprod and prod. Records the
    run in sanity history and returns a comparison with previous runs.
  `,
  inputSchema: suiteInput,
  effect: "read",
  async execute({ environment, roles }, ctx) {
    return executeSuite("smoke", { environment, roles }, { kv: historyStore(ctx.host.kv) });
  },
});
