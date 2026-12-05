---
cron: "0 */4 * * *"
---

Scheduled preprod full sanity sweep.

1. Run `run_smoke_suite` with environment `preprod`. If smoke fails on
   health or the UI shell, skip the remaining suites and report the
   outage.
2. Otherwise run `run_api_sanity_suite`, `run_ui_sanity_suite`, and
   `run_functional_suite` (mode `auto`) with environment `preprod`.
3. Classify each failure and use each result's `history` (and
   `get_sanity_history` when you need more runs) to call it a regression,
   a persistent failure, or a flake.
4. Write the stability report in the format from your instructions and
   post it with `post_stability_report`.
