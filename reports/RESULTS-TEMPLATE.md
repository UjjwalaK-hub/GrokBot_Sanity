# Results template

Copy this next to a run, or read the generated `04_RESULTS/evidence/<run_id>/summary.txt`. The first line is the health verdict.

```
STUDIO PRE-PROD: HEALTHY
or
STUDIO PRE-PROD: UNSTABLE (N critical failures)
or
STUDIO PROD: HEALTHY
or
STUDIO PROD: UNSTABLE (N critical failures)
```

| Suite | Scenario | Result (PASS / FAIL / BLOCKED / SKIPPED / FLAKY) | Severity | Evidence |
|---|---|---|---|---|
| SMK-001 | Login page loads |  |  |  |
| SMK-002 | admin signs in |  |  |  |
| SMK-002 | facilitator signs in |  |  |  |
| SMK-003 | Dashboard cards render |  |  |  |
| SMK-004 | Sidebar items |  |  |  |
| SMK-005 | Sign out |  |  |  |
| SMK-005 | Cleared session |  |  |  |
| SAN-010 | Valid login |  |  |  |
| SAN-010 | Invalid password |  |  |  |
| SAN-010 | Facilitator role |  |  |  |
| SAN-020 | User list |  |  |  |
| SAN-030 | Archived cohorts |  |  |  |
| SAN-040 | Journey draft |  |  |  |
| SAN-050 | Blueprint rule |  |  |  |
| SAN-060 | Cohort assignment |  |  |  |
| SAN-070 | Publish |  |  |  |
| SAN-080 | Notification plan |  |  |  |
| SAN-090 | Media search |  |  |  |
| SAN-100 | Studio sim |  |  |  |

Critical failures are smoke failures plus any S1 or S2 fail/block. A pass on the single retry is FLAKY and is not a critical failure. `READ_ONLY=1` or `DRY_RUN=1` skips `@writes-data` scenarios.
