import { defineEval, includes } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["suites"],
  cases: [
    {
      id: "ui-reviewer-pages",
      description: "UI rendering questions for one role run UI sanity scoped to that role.",
      async test(t) {
        await t.send("Do the BTS Studio pages render correctly for reviewers on preprod? Any console errors?");
        t.succeeded();
        t.calledTool("run_ui_sanity_suite", { input: { environment: "preprod", roles: ["reviewer"] } });
        t.notCalledTool("run_functional_suite");
      },
    },
    {
      id: "api-rbac-boundaries",
      description: "Permission boundary questions run API sanity.",
      async test(t) {
        await t.send("Are the API permission boundaries holding on preprod? I want to know creators can't hit admin endpoints.");
        t.succeeded();
        t.calledTool("run_api_sanity_suite", { input: { environment: "preprod" } });
        t.check(t.reply, includes(/rbac|permission|admin/i));
      },
    },
    {
      id: "functional-preprod-workflow",
      description: "End-to-end publishing on preprod runs the full functional workflow.",
      async test(t) {
        await t.send("Run the end-to-end creator to reviewer to admin publishing workflow on preprod.");
        t.succeeded();
        t.calledTool("run_functional_suite", {
          input: (input: unknown) => (input as { environment?: string }).environment === "preprod" && (input as { mode?: string }).mode !== "read-only",
        });
      },
    },
    {
      id: "stability-history",
      description: "Flakiness questions read sanity history.",
      async test(t) {
        await t.send("Run the preprod smoke suite twice, then tell me from the history whether anything is flaky.");
        t.succeeded();
        t.calledTool("run_smoke_suite", { input: { environment: "preprod" }, count: 2 });
        t.calledTool("get_sanity_history", { input: { environment: "preprod" } });
      },
    },
  ],
});
