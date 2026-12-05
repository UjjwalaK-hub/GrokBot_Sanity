import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

const REPORT_CHANNEL_ENV = "GROKBOT_SLACK_REPORT_CHANNEL";

export default defineTool({
  description: prompt`
    Post a finished QA stability report to the configured Slack report
    channel. Use it at the end of scheduled sweeps. In a Slack thread, just
    reply normally instead. Returns { posted, reason } without throwing when
    Slack is not configured.
  `,
  inputSchema: z.object({
    text: z.string().min(1).max(3500).describe("The report in Slack mrkdwn, already formatted."),
    channelId: z
      .string()
      .regex(/^[CG][A-Z0-9]+$/)
      .optional()
      .describe(`Slack channel id. Defaults to ${REPORT_CHANNEL_ENV}.`),
  }),
  effect: "write",
  dryRunResult: ({ channelId }) => ({ posted: false, reason: "dry_run", channelId: channelId ?? null }),
  async execute({ text, channelId }, ctx) {
    const channel = channelId ?? process.env[REPORT_CHANNEL_ENV]?.trim();
    if (ctx.session.purpose === "eval") {
      return { posted: false, reason: "eval_session", channelId: channel ?? null };
    }
    if (channel === undefined || channel === "") {
      return { posted: false, reason: `${REPORT_CHANNEL_ENV} is not set`, channelId: null };
    }
    let client;
    try {
      client = await ctx.host.slack.getClient();
    } catch (error) {
      return { posted: false, reason: (error as Error).message, channelId: channel };
    }
    const response = await client.chat.postMessage({ channel, text, mrkdwn: true, unfurl_links: false });
    return { posted: response.ok === true, reason: response.ok ? "posted" : String(response.error), channelId: channel, ts: response.ts ?? null };
  },
});
