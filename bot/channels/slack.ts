import { slackChannel } from "@grok/agent-sdk/channels/slack";

// Reads GROKBOT_SLACK_BOT_TOKEN and GROKBOT_SLACK_APP_TOKEN. Without them the
// channel stays idle and every other surface keeps working.
export default slackChannel({
  envPrefix: "GROKBOT",
  reply: {
    mode: "post",
    status: {
      tools: true,
      idle: ["Running BTS Studio sanity checks...", "Comparing with previous runs..."],
    },
  },
  suggestedPromptsTitle: "GrokBOT sanity",
  suggestedPrompts: [
    { title: "Prod health", message: "Run the prod smoke, UI and API sanity suites and summarize stability." },
    { title: "Preprod full sweep", message: "Run the full preprod sanity sweep including the functional workflow." },
    { title: "Is it flaky?", message: "Compare the last runs on preprod and tell me which failures are flaky versus regressions." },
  ],
});
