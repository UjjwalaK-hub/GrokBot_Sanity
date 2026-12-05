# RUN-LOG: BTS Studio QA Sanity Hub

Append-only. One row per run, newest at the **bottom**. Written by the orchestrator at step 7 of ORCH-PROMPT (AI) or by the Playwright reporter (code).
All times are **IST (Asia/Calcutta, UTC+5:30)**. Don't edit past rows; add a correction row instead.

**Columns**
- `run_id`: `RUN-{YYYYMMDD}-{HHMM}-{ENV}` (IST)
- `started_ist`: `YYYY-MM-DD HH:MM IST`
- `env`: `preprod` | `prod`
- `runner`: `ai` | `playwright`
- `suites`: ids that ran (SKIPPED ones in brackets)
- `total / pass / fail / blocked / skipped`: scenario counts (Outline rows counted separately)
- `S1 / S2`: count of S1 and S2 findings
- `result`: PASS | FAIL | BLOCKED
- `requester`: who asked
- `evidence`: path or CI artifact link

| run_id | started_ist | env | runner | suites | total | pass | fail | flaky | blocked | skipped | S1 | S2 | result | requester | evidence |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| RUN-20261205-1430-PREPROD *(EXAMPLE, delete me)* | 2026-12-05 14:30 IST | preprod | ai | SMK-001, SAN-001 | 26 | 22 | 2 | 0 | 2 | 0 | 0 | 1 | FAIL | Ujjwala Kadam | 04_RESULTS/evidence/RUN-20261205-1430-PREPROD/ |

<!-- Append new rows above this line, keeping the table contiguous (no blank line between rows). -->
