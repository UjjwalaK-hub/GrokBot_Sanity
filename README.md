# GrokBot_Sanity

GrokBOT is an AI sanity-testing agent for **BTS Studio**. It is built on
[`@grok/agent-sdk@0.7.7`](https://cursor.com/docs/agent-sdk) and has a
TypeScript Playwright + HTTP runner engine. The agent picks suites, runs them
against `preprod` or `prod`, classifies failures, compares each run with
earlier runs, and reports stability in Slack.

- **Four suites:** `smoke`, `ui-sanity`, `functional`, and `api-sanity`.
  Each one is exposed as a typed Agent SDK server tool.
- **Prod is read-only, enforced in code.** One deterministic guard blocks
  mutating requests in the API client and in the Playwright browser.
- **Multi-role SSO.** Each role (`creator`, `reviewer`, `admin`) gets its
  own isolated browser context, with `storageState` reuse and automatic
  re-login.
- **Stability memory.** Run summaries and failure signatures are stored in
  `ctx.host.kv`, so the agent can tell a regression from a flake.
- **Mock BTS Studio.** A built-in mock (web UI + REST + GraphQL, with fault
  injection) backs the tests and the zero-config runs.

## Architecture

```
bot/                      Agent SDK surface (discovered by path)
  agent.ts                defineAgent: grok-4.7 (reasoning_effort=high, fast=true), hosting secrets
  instructions.md         QA stability prompt: suite selection, prod safety, triage, report format
  tools/                  one server tool per file (zod input, declared effect)
    run_smoke_suite.ts        effect: read
    run_ui_sanity_suite.ts    effect: read
    run_functional_suite.ts   effect: read on prod / read-only mode, write otherwise
    run_api_sanity_suite.ts   effect: read on prod, write on preprod (mutating RBAC probes)
    get_sanity_history.ts     effect: read (ctx.host.kv)
    post_stability_report.ts  effect: write (Slack, skipped in eval sessions)
  channels/slack.ts       slackChannel({ envPrefix: "GROKBOT" })
  schedules/              preprod-full-sweep.md (every 4h), prod-readonly-sweep.md (hourly)
  hooks/memory.ts         per-turn memory journal
  lib/tool-inputs.ts      shared zod inputs
suites/                   runner engine (plain TypeScript, no Agent SDK imports)
  core/policy.ts          EnvironmentPolicy: the prod read-only guard
  core/http-client.ts     GuardedHttpClient + per-role token provider
  core/browser.ts         BrowserSession: per-role contexts, storageState, prod route interceptor
  core/history.ts         kv run history, regression / flake comparison
  core/config.ts          env → TargetConfig (URLs, credentials, SSO flow, budgets)
  core/run.ts             check runner, failure signatures, suite result
  smoke.ts · ui-sanity.ts · functional.ts · api-sanity.ts
  catalog.ts · schemas.ts route catalog, RBAC probes, zod response schemas
  index.ts                executeSuite(): target resolution → policy → suite → history
mock/                     mock BTS Studio (bts-studio.ts) + standalone server (serve.ts)
tests/                    node:test unit + integration tests (real HTTP + headless Chromium)
evals/                    Agent SDK evals (smoke, safety, suite selection)
```

Code owns side-effect gates: the prod guard, the write refusal, synthetic
cleanup, and the history record. The model owns suite selection, failure
classification, and report wording, following `bot/instructions.md`.

### Suites

| Suite / tool | preprod | prod |
| --- | --- | --- |
| `smoke` / `run_smoke_suite` | UI shell, health + schema, SSO/auth session per role, response-time budget | same (read-only) |
| `ui-sanity` / `run_ui_sanity_suite` | Every role's critical routes: landmarks, heading, console errors, `pageerror`, 5xx responses, RBAC page denials, DOM evidence | same, plus a check that the browser write interceptor is armed |
| `functional` / `run_functional_suite` | creator creates a synthetic draft (`grokbot-sanity-*`) and submits it → reviewer approves → admin publishes and verifies → admin deletes it. Stale synthetic items are swept first. RBAC negatives check that creator cannot approve and reviewer cannot publish | read-only: published lists per role, published detail (API + UI), creator is denied admin reads, writes are refused. `mode: "full"` returns `policy_violation` and sends nothing |
| `api-sanity` / `run_api_sanity_suite` | REST + GraphQL health with zod schemas, the RBAC matrix including mutating deny probes, and P95 latency budgets | same, minus mutating probes (skipped), plus a check that the API-client guard is armed |

Each tool returns a JSON `SuiteRunResult`. It contains the status
(`passed`, `failed`, `policy_violation`, or `error`), the target (`live` or
`mock`), the policy mode with every blocked request, a summary, and the
checks. Each check has `signals` for triage and a stable
`failureSignature`. The result also has a `history` comparison
(`first_run`, `stable_pass`, `recovered`, `new_failure`,
`persistent_failure`, or `flaky`).

### Production safety guard

`suites/core/policy.ts` is one `EnvironmentPolicy`, and the code uses it in
two places:

1. **API client** (`GuardedHttpClient`). Every request is evaluated before
   `fetch`. On prod, `POST`, `PUT`, `PATCH`, and `DELETE` throw a
   `PolicyViolationError` and are recorded in `policy.blockedRequests`.
2. **Browser.** On prod, each Playwright context installs
   `context.route("**/*")`, which aborts every mutating request with
   `blockedbyclient`.

Only these mutating requests are allowed on prod:

- the read-safe probes on the target origin (`POST /auth/login` and
  `POST /auth/token` by default; set them with `BTS_PROD_READ_SAFE_PROBES`)
- GraphQL POSTs whose documents contain only queries

Suite-level policy (`suiteWriteDecision`) refuses `functional` write
workflows on prod. The integration tests prove that no product write
reaches the server on prod.

## Configure

Copy `.env.example` to `.env.local`, or set the values as hosted secrets.

| Variable | Meaning |
| --- | --- |
| `BTS_PREPROD_URL`, `BTS_PROD_URL` | Base URLs. When one is unset, that environment runs against the built-in mock, and every result carries `target.kind: "mock"` and a warning. Set `BTS_MOCK_FALLBACK=false` to refuse to run instead. |
| `BTS_<ENV>_<ROLE>_USERNAME` / `_PASSWORD` | SSO form login (browser) and token exchange (`BTS_TOKEN_PATH`, API). `<ENV>` is `PREPROD` or `PROD`. `<ROLE>` is `CREATOR`, `REVIEWER`, or `ADMIN`. |
| `BTS_<ENV>_<ROLE>_TOKEN` | A pre-issued bearer token. The browser sends it as `Authorization` and as the `BTS_SESSION_COOKIE` cookie, and skips the login form. |
| `BTS_LOGIN_*`, `BTS_SESSION_COOKIE` | SSO flow selectors and the success-URL glob. |
| `BTS_STORAGE_STATE_DIR`, `BTS_STORAGE_STATE_MAX_AGE_MIN` | `storageState` cache. A state file is reused while it is fresh and `/api/v1/me` returns 200. Otherwise the role logs in again, and a login redirect in the middle of a run triggers one refresh. |
| `BTS_UI_ROUTES_FILE` | A JSON route catalog that overrides the default critical routes (see `suites/catalog.ts`). |
| `BTS_PROD_READ_SAFE_PROBES` | Allowlist for the prod guard, as comma-separated `METHOD /path-glob` entries. |
| `BTS_SMOKE_LATENCY_BUDGET_MS`, `BTS_API_P95_BUDGET_MS`, `BTS_API_LATENCY_SAMPLES` | Latency budgets. |
| `GROKBOT_SLACK_BOT_TOKEN`, `GROKBOT_SLACK_APP_TOKEN`, `GROKBOT_SLACK_REPORT_CHANNEL` | Slack. |

A role without credentials is reported as `skip`, not as a failure.

The functional UI driver depends on the BTS Studio `data-testid` contract in
`WORKFLOW_SELECTORS` (`suites/functional.ts`). The default UI landmarks are
in `suites/catalog.ts`. Align both with the real BTS Studio markup before you
point the agent at a live environment. If the selectors drift, the
`ui-sanity` landmark checks fail first, and the agent classifies the failure
as selector drift.

## Run locally

Requirements: Node 22.13 or later (never Bun) and Chromium for Playwright.

```bash
npm install
npm run setup:browsers                 # npx playwright install chromium
npm run check                          # tsc --noEmit
npm test                               # unit + integration (mock server, headless Chromium)
npx --yes "@grok/agent-sdk@0.7.7" validate --dir .
npx --yes "@grok/agent-sdk@0.7.7" info --dir . --json
npx --yes "@grok/agent-sdk@0.7.7" eval --dir . --list
```

Run a suite without a model turn. With no URL set, it uses the built-in mock:

```bash
npx --yes "@grok/agent-sdk@0.7.7" tool call run_smoke_suite --dir . --input '{"environment":"prod"}' --json
```

Run the suites against the standalone mock as if it were a live target:

```bash
npm run mock    # http://127.0.0.1:4010, users creator|reviewer|admin / <role>-pass
                # MOCK_BTS_FAULTS='{"missingLandmarkPages":["/studio/review"]}' npm run mock

export BTS_PREPROD_URL=http://127.0.0.1:4010 BTS_PROD_URL=http://127.0.0.1:4010
export BTS_PREPROD_CREATOR_USERNAME=creator BTS_PREPROD_CREATOR_PASSWORD=creator-pass   # …per role/env
npx --yes "@grok/agent-sdk@0.7.7" tool call run_functional_suite --dir . --state-root /tmp/grokbot-state \
  --input '{"environment":"preprod"}' --json
npx --yes "@grok/agent-sdk@0.7.7" tool call run_functional_suite --dir . --state-root /tmp/grokbot-state \
  --input '{"environment":"prod","mode":"full"}' --json      # → status "policy_violation"
npx --yes "@grok/agent-sdk@0.7.7" tool call get_sanity_history --dir . --state-root /tmp/grokbot-state \
  --input '{"environment":"preprod"}' --json
```

Model turns, evals, and the playground need a Cursor credential
(`CURSOR_API_KEY`, or `npx --yes "@grok/agent-sdk@0.7.7" login`):

```bash
npx --yes "@grok/agent-sdk@0.7.7" run --dir . --message "Is prod healthy? Run the read-only sweep."
npx --yes "@grok/agent-sdk@0.7.7" dev .        # playground at http://127.0.0.1:3000/playground
npx --yes "@grok/agent-sdk@0.7.7" eval --dir .
```

Schedules never fire under `--dev`. To fire one by hand, run
`curl -X POST http://127.0.0.1:3000/v1/dev/schedules/prod-readonly-sweep`.

## Connect Slack

`bot/channels/slack.ts` is a Socket Mode `slackChannel` with
`envPrefix: "GROKBOT"`. It reads `GROKBOT_SLACK_BOT_TOKEN` and
`GROKBOT_SLACK_APP_TOKEN`. When the tokens are missing, the channel stays
idle and everything else keeps working. No Slack app has been created yet.

1. Mint a dedicated app with
   `npx --yes "@grok/agent-sdk@0.7.7" slack create --dir . --name "GrokBOT"`.
   If you already own a Slack app, run
   `npx --yes "@grok/agent-sdk@0.7.7" slack init --manual --dir .` instead.
2. Check the tokens with `npx --yes "@grok/agent-sdk@0.7.7" slack doctor --prefix GROKBOT`.
3. Set `GROKBOT_SLACK_REPORT_CHANNEL` to a channel id (`C…`). Invite the bot
   to that channel. Scheduled sweeps post there with `post_stability_report`.
4. Mention `@GrokBOT` in a channel, or send it a DM.

## Deploy

1. Run `npm run check`, `npm test`, and `validate`. All of them must pass.
2. Push the branch. Then deploy with
   `npx --yes "@grok/agent-sdk@0.7.7" deploy --dir . --dry-run`, followed by
   `deploy --dir .` from your own terminal. The first deploy prints a
   one-time alias token. In a Cursor Cloud Agent, ask the agent to deploy
   the pushed branch.
3. Set these secrets with `npx --yes "@grok/agent-sdk@0.7.7" secret set <slug> NAME`.
   Pipe each value on stdin.
   - `BTS_PREPROD_URL` and `BTS_PROD_URL`
   - the role credentials
   - `GROKBOT_SLACK_REPORT_CHANNEL`

   `bot/agent.ts` declares all of these names in `hosting.secretNames`.
4. Before you deploy, export `BTS_EGRESS_DOMAINS` (comma-separated BTS
   Studio hosts). `hosting.egressDomains` reads it at deploy time.
5. The serve host needs Chromium for `ui-sanity` and the functional UI
   driver. Without Chromium, `ui-sanity` reports a `browser` infra failure,
   and `functional` falls back to its API driver.
6. Production Slack: run `slack create --env prod` only after you approve
   it.

## Tests

The tests use `npm test` (`node:test` through `tsx`). Each test starts the
mock BTS Studio on a random port and drives it with real HTTP and headless
Chromium.

- `tests/policy.test.ts`: guard decisions per method, the probe allowlist,
  GraphQL query versus mutation, and suite write decisions.
- `tests/history.test.ts`: kv recording, the history cap, and the verdicts
  (first run, new, persistent, flaky, recovered). Also signature
  normalisation.
- `tests/prod-guard.integration.test.ts`: the API client and the Playwright
  interceptor block prod writes, and the server log proves that nothing
  arrived. The same flows write on preprod. `mode: "full"` on prod touches
  nothing, and every prod suite sends zero product writes.
- `tests/suites.integration.test.ts`: all 4 suites × 2 environments × 3
  roles. Also the functional workflow order and cleanup, the API driver,
  `storageState` reuse and refresh after SSO expiry, token login, skipped
  roles, and target resolution (live, mock fallback, not configured).
- `tests/fault-detection.integration.test.ts`: degraded health, schema
  drift, expired sessions, latency budgets, selector drift with DOM
  evidence, console errors, page errors, 5xx responses, RBAC leaks (preprod
  and prod), and a broken approve transition with cleanup. Also history
  verdicts across consecutive runs.
