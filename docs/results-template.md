# Results template

Copy this table into the run notes, the ticket, or the Slack thread. The verdict line is also printed at the end of `npm run test:smoke`, `npm run test:sanity`, and `npm run test:all`, and written to `reports/health-verdict.txt`.

| Run | Environment | Suite | Date (Asia/Kolkata) | Verdict | Passed | Failed | Flaky | Skipped | Report |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| example | PRE-PROD | all | YYYY-MM-DD HH:mm | STUDIO PRE-PROD: HEALTHY |  |  |  |  |  |

## Failures

| Scenario | Requirement | Critical | Evidence |
| --- | --- | --- | --- |
|  | REQ- | yes/no | screenshot, trace, or video path |

## How to mark a row

- **HEALTHY** — every executed scenario passed. A retried pass is still healthy and is counted under Flaky. The banner says `HEALTHY (N flaky)` when that happens.
- **UNSTABLE** — a smoke scenario failed, a sanity scenario failed, labelled cleanup failed, or a required client/simulation setting was missing. Smoke failure stops the rest of `npm run test:all`.
- **NOT CONFIGURED** — `BASE_URL` or a role credential is still a placeholder. The runner exits 2 and does not open a browser.

Exit codes: `0` healthy, `1` unstable, `2` not configured.
