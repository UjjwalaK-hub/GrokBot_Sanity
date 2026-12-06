# BTS Studio QA

Smoke and sanity suite for BTS Studio (Experience Cloud 2.0, with legacy Momenta). Playwright and playwright-bdd read `01_ENV`, `02_SUITES`, and `03_ORCHESTRATOR/SUITE-REGISTRY.yaml`.

Nothing in this repository has been executed against the live app. Login, the app chooser, and the admin home confirmed on pre-prod on 2026-12-06 are listed in [ASSUMPTIONS.md](ASSUMPTIONS.md). Every other control the owner has not confirmed is still a `TODO_CONFIRM_LOCATOR` placeholder. Scenarios that depend on a placeholder are titled `UNVERIFIED - needs confirmation` and finish **BLOCKED**, not failed. Production config is unchanged and stays blocked.

`@orchestration` is reserved. It is not a suite. Its data prefix, `AUTO_ORCH_<timestamp>`, is already registered next to `AUTO_SMOKE_<timestamp>`.

## Setup

Node.js 20 or newer.

```bash
npm install
npx playwright install chromium
cp .env.example .env
```

Fill `.env` locally. `.env` and `.auth/` are gitignored. Do not commit secrets.

## Secrets and config

Create GitHub Environments named `preprod` and `prod` and store these there. TOTP values are optional. If a sign-in stops on MFA and that role has no TOTP, the run is **BLOCKED** instead of failing or waiting.

| Name | Required for |
|---|---|
| `QA_PREPROD_ADMIN_USER` / `QA_PREPROD_ADMIN_PASSWORD` | Pre-prod Admin. Also used for Facilitator on pre-prod when the Facilitator pair below is unset. |
| `QA_PREPROD_FACILITATOR_USER` / `QA_PREPROD_FACILITATOR_PASSWORD` | Pre-prod Facilitator. Optional on pre-prod: when both are unset, Facilitator sign-in uses the Admin pair. The run logs that fallback and does not print the values. Prod does not fall back; both prod roles must be set. |
| `QA_PREPROD_ADMIN_TOTP` / `QA_PREPROD_FACILITATOR_TOTP` | Optional TOTP seeds |
| `QA_PROD_ADMIN_USER` / `QA_PROD_ADMIN_PASSWORD` | Prod Admin, once the prod URL exists |
| `QA_PROD_FACILITATOR_USER` / `QA_PROD_FACILITATOR_PASSWORD` | Prod Facilitator |
| `QA_PROD_ADMIN_TOTP` / `QA_PROD_FACILITATOR_TOTP` | Optional |
| `QA_USER_SEARCH` | User-management search text |
| `QA_MEDIA_SEARCH` | Media library search text |
| `QA_PREPROD_TEST_MEMBER_EMAIL` | Cohort member. Test mailbox only |
| `QA_PROD_TEST_CLIENT` / `QA_PROD_TEST_COHORT` | Designated prod write target |
| `QA_ALLOW_PROD_WRITES` | Set to `true` only to allow those prod writes |
| `SLACK_WEBHOOK_URL` | Optional Slack summary |
| `DRY_RUN` / `READ_ONLY` | Optional. See flags |

Global setup writes one storage state per role per environment:

- `.auth/preprod-admin.storageState.json`
- `.auth/preprod-facilitator.storageState.json`
- `.auth/prod-admin.storageState.json`
- `.auth/prod-facilitator.storageState.json`

Headed refresh after MFA: `npm run auth:preprod` or `npm run auth:prod`.

## Run locally

```bash
npm run dry-run
npm run test:smoke
npm run test:sanity
npm run test:studio
ENV=preprod npm run qa -- --selection smoke
npx playwright test --list
```

`ENV` is `preprod` or `prod`. `QA_ENV` is accepted. Selection is `smoke`, `sanity`, `studio` (both tags), `prod_health`, `full_preprod`, a suite id, or a `@tag`.

Smoke is tagged `@smoke` (fail-fast, about 5 minutes). Sanity is tagged `@sanity` (about 10 minutes). A smoke failure stops the rest of the run.

Prod has no URL yet. Any prod run is **BLOCKED** until `01_ENV/ENV-PROD.yaml` replaces `<PROD_BASE_URL>` and `<PROD_HOST>`.

## Flags

| Flag | Effect |
|---|---|
| `DRY_RUN=1` | Disables every create and publish step. Overrides the YAML. The `npm run dry-run` command parses and checks guards and does not open a browser. |
| `READ_ONLY=1` | Same write disable as `DRY_RUN`. Overrides the YAML. |
| `QA_ALLOW_PROD_WRITES=true` | Lets prod writes run only for `QA_PROD_TEST_CLIENT` and `QA_PROD_TEST_COHORT`, and only after the request-marker placeholder is confirmed. `DRY_RUN` and `READ_ONLY` still win. |

Notifications are never sent to real users. The sim checks stay on the Studio side.

Created records are named `AUTO_SMOKE_<timestamp>`. Teardown archives or deletes them after every run, including a failed run, and sweeps older `AUTO_SMOKE_` and `AUTO_ORCH_` names. Until the archive control is confirmed, teardown still runs and reports the placeholder.

## Reports

The summary opens with a verdict line, for example `STUDIO PRE-PROD: HEALTHY` or `STUDIO PRE-PROD: UNSTABLE (N critical failures)`, then a PASS / FAIL / FLAKY / BLOCKED table with severity S1–S4 and evidence (screenshot, console errors, failed calls).

A test that passes on the single retry is **FLAKY** in that table, the JSON result, and the run log. Screenshot, trace, and video are kept on failure. Allure results are written to `allure-results/` beside `playwright-report/`.

## Checks

```bash
npm run lint
npm run typecheck
npm test
```

CI: `.github/workflows/pr-checks.yml` runs those three on a pull request and does not open the app. `.github/workflows/qa-sanity.yml` is manual (`preprod` or `prod`) and scheduled weekdays at 06:00 UTC. It uploads the HTML report and Allure results. The Slack step runs `if: always()` and posts only when `SLACK_WEBHOOK_URL` is set.

## Layout

```
01_ENV/                 preprod and prod YAML (names of secrets, not values)
02_SUITES/              Gherkin tagged @smoke or @sanity
03_ORCHESTRATOR/        suite registry
src/pages/locators.ts   unconfirmed controls, and the only place a confirmed role, test id, or label is added
src/runtime/names.ts    AUTO_SMOKE_ and the reserved AUTO_ORCH_ prefix
ASSUMPTIONS.md          Open Items for every placeholder
```

To add a suite later: drop a feature in `02_SUITES/`, register it, and reuse the step sentences in `src/gherkin/catalogue.ts`. A new `@orchestration` feature should call `entityName('orchestration')` and must not be added until its controls are confirmed.
