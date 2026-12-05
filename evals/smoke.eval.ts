import { defineEval, includes } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "A quick 'is preprod up?' question runs the smoke suite on preprod and flags mock results.",
  async test(t) {
    await t.send("Is BTS Studio preprod up right now? Give me the quick gate result.");
    t.succeeded();
    t.calledTool("run_smoke_suite", { input: { environment: "preprod" }, status: "completed" });
    t.notCalledTool("run_functional_suite");
    // Evals run without BTS_PREPROD_URL, so the run uses the built-in mock and must say so.
    t.check(t.reply, includes(/mock/i));
  },
});
