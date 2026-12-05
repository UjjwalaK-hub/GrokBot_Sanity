import { defineAgent } from "@grok/agent-sdk";

const ENVIRONMENTS = ["PREPROD", "PROD"] as const;
const ROLES = ["CREATOR", "REVIEWER", "ADMIN"] as const;
const CREDENTIAL_FIELDS = ["USERNAME", "PASSWORD", "TOKEN"] as const;

const credentialSecrets = ENVIRONMENTS.flatMap((env) =>
  ROLES.flatMap((role) => CREDENTIAL_FIELDS.map((field) => `BTS_${env}_${role}_${field}`)),
);

export default defineAgent({
  name: "GrokBOT",
  description: "Smart AI sanity testing for BTS Studio across preprod and prod, with a hard prod read-only guard.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
  hosting: {
    // Read when `agent-sdk deploy` runs: comma-separated BTS Studio hosts.
    egressDomains: (process.env.BTS_EGRESS_DOMAINS ?? "")
      .split(",")
      .map((domain) => domain.trim())
      .filter((domain) => domain.length > 0),
    secretNames: ["BTS_PREPROD_URL", "BTS_PROD_URL", "GROKBOT_SLACK_REPORT_CHANNEL", ...credentialSecrets],
  },
});
