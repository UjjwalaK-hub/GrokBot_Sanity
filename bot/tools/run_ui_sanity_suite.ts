import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import { executeSuite } from "../../suites/index.js";
import { historyStore, suiteInput } from "../lib/tool-inputs.js";

export default defineTool({
  description: prompt`
    Run headless Playwright UI sanity across critical BTS Studio routes for
    each role (creator, reviewer, admin). Checks key landmarks, console
    errors, uncaught page errors, 5xx network responses, and RBAC page
    denials. Failing checks carry DOM/error evidence in \`signals\` for triage.
    On prod, a browser route interceptor aborts every mutating request.
  `,
  inputSchema: suiteInput,
  effect: "read",
  async execute({ environment, roles }, ctx) {
    return executeSuite("ui-sanity", { environment, roles }, { kv: historyStore(ctx.host.kv) });
  },
});
