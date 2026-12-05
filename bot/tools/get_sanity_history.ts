import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { configuredBaseUrl } from "../../suites/core/config.js";
import { readHistory } from "../../suites/core/history.js";
import { SUITES } from "../../suites/core/types.js";
import { environmentInput, historyStore } from "../lib/tool-inputs.js";

export default defineTool({
  description: prompt`
    Read recorded sanity runs for an environment: per-suite run summaries,
    pass rates, last green run, consecutive failures, and failure
    signatures split into flaky (intermittent) and persistent. Use it to
    answer stability questions and to tell regressions from flakes.
  `,
  inputSchema: z.object({
    environment: environmentInput,
    suite: z.enum(SUITES).optional().describe("One suite, or omit for all four."),
    target: z
      .enum(["live", "mock"])
      .optional()
      .describe("History bucket. Defaults to live when the environment URL is configured, otherwise mock."),
    limit: z.number().int().min(1).max(30).default(10).describe("Most recent runs per suite."),
  }),
  effect: "read",
  async execute({ environment, suite, target, limit }, ctx) {
    const targetKind = target ?? (configuredBaseUrl(environment, process.env) === undefined ? "mock" : "live");
    const suites = await readHistory(historyStore(ctx.host.kv), { environment, suite, targetKind, limit });
    return { environment, targetKind, suites };
  },
});
