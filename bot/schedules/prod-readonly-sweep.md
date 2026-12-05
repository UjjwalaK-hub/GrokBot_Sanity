---
cron: "15 * * * *"
---

Scheduled prod read-only sanity sweep. Production is read-only: never
request functional mode `full` and never try to work around a blocked
request.

1. Run `run_smoke_suite` with environment `prod`. If smoke fails on
   health or the UI shell, skip the remaining suites and report the
   outage.
2. Otherwise run `run_api_sanity_suite` and `run_ui_sanity_suite` with
   environment `prod`, then `run_functional_suite` with environment
   `prod` and mode `read-only`.
3. Classify each failure and use each result's `history` to call it a
   regression, a persistent failure, or a flake.
4. Post the stability report with `post_stability_report` only when a
   suite failed, was blocked by policy, or recovered since the previous
   run. When every suite is a stable pass, finish without posting.
