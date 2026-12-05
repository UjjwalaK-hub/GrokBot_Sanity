# BTS-STUDIO-QA-HUB

On-demand QA **sanity hub** for **BTS Studio Admin**, built to be run two ways from the same files:

1. **AI-run**: an AI agent reads the Gherkin and drives a real browser by following `03_ORCHESTRATOR/ORCH-PROMPT.md`.
2. **Code-run**: a Playwright + Cucumber project (`playwright-bdd` or `@cucumber/cucumber`) consumes `01_ENV/*.yaml`, `02_SUITES/*.feature` and `03_ORCHESTRATOR/SUITE-REGISTRY.yaml` **unchanged**.

Environments: **preprod** and **prod**. Created records use `AUTO_SMOKE_<timestamp>`. Prod may create that labelled data only inside `designated_client`. `READ_ONLY=1` disables create and publish. Admin can use Microsoft SSO; facilitator can use email/password. MFA stops the run.

```
BTS-STUDIO-QA-HUB
├── README.md                     ← this file
├── 00_CORE
│   ├── QA-CORE.md                rules, Gherkin interpretation, severity, statuses, output format
│   ├── QA-GUARDS.md              environment safety checks G1–G9 (+ placeholder for "section 5")
│   └── QA-LOGIN.md               Microsoft SSO login routine, MFA stop rule, session reuse
├── 01_ENV
│   ├── ENV-PREPROD.yaml          base URL, allowed hosts, auth env-var names, test-data prefix
│   └── ENV-PROD.yaml             same keys; prod URL is still a placeholder
├── features                    ← Gherkin (mapped from 02_SUITES)
│   ├── smoke/                  SMK-001 … SMK-005
│   └── sanity/                 SAN-010 … SAN-100
├── 02_SUITES/README.md         ← pointer; do not add features here
├── 03_ORCHESTRATOR
│   ├── SUITE-REGISTRY.yaml       what may run where, priority, mode
│   └── ORCH-PROMPT.md            master prompt for the AI orchestrator
└── 04_RESULTS
    └── RUN-LOG.md                append-only run history (IST)
```

## Running

**AI:** "Follow ORCH-PROMPT. env=preprod, selection=smoke." (or `env=prod, selection=PRD-001`). The agent asks for the env if you don't give it, and never assumes prod.

**Playwright:** `ENV=preprod npm run test:all`. See [Code runner](#code-runner). `QA_ENV` is accepted as an alias of `ENV`.

## Adding a feature file (the only 2 steps)

### 1. Drop the file into `features/smoke/` or `features/sanity/`

- Name: `<ID>_<Short-Name>.feature`, where ID is `SAN-nnn` for preprod sanity (may write data) or `PRD-nnn` for prod-safe read-only checks. E.g. `SAN-003_Session-Scheduling.feature`.
- The first tag line on `Feature:` must include `@<ID>`, plus the mode tag and priority, matching the registry:
  ```gherkin
  @SAN-003 @preprod @writes-data @P2
  Feature: SAN-003 Session Scheduling
    Background:
      Given the target environment is loaded from the ENV file
      And all QA guards pass for the current environment
      And I am signed in
  ```
- Data you create must be named `AUTO_SMOKE_{timestamp}_<slug>` (guard G7). End with a cleanup scenario. `{timestamp}` is filled per run.
- Mark anything you're unsure about with `# TODO` above the step. The AI reports a mismatch there as BLOCKED, not FAIL.
- `PRD-` files: navigation and reading only. No create/edit/delete/submit/publish/invite/send (guards G2/G6).
- Reuse existing step wording where possible (see the three suites) so Playwright step definitions stay shared.

### 2. Register it in `03_ORCHESTRATOR/SUITE-REGISTRY.yaml`

```yaml
  - id: SAN-003                                  # = @SAN-003 tag = file prefix
    file: features/sanity/SAN-003_Session-Scheduling.feature
    title: "Session Scheduling"
    env_allow: [preprod]                         # [preprod] | [preprod, prod]
    mode: writes-data                            # read-only | writes-data
    tags: ["@preprod", "@writes-data", "@P2"]
    priority: P2                                 # P1 runs first … P4
    enabled: true
    owner: "Ujjwala Kadam"
    stop_on_s1: true
    timeout_min: 20
```

Rules the guards enforce:
- **Unregistered file = never runs** (G5).
- `mode: writes-data` **cannot** list `prod` in `env_allow` (G2 blocks it at run time).
- A suite is allowed on prod only if it's `mode: read-only` **and** has `prod` in `env_allow` **and** is tagged `@prod-safe`.
- Tags in the file and the registry must agree. If they don't, the stricter one wins and a warning is shown.

Then try it: "Dry run SAN-003 on preprod" checks the registry and guards without opening the browser.

## Secrets

No credentials live in this hub. ENV files hold **env var names** only: `QA_PREPROD_ADMIN_USER`, `QA_PREPROD_ADMIN_PASSWORD`, `QA_PREPROD_FACILITATOR_USER`, `QA_PREPROD_FACILITATOR_PASSWORD`, and the `QA_PROD_*` pair. The older `QA_PREPROD_USER` / `QA_PROD_USER` names are accepted as the admin account when the role-specific variable is empty. Session files live in `.auth/` (git-ignored).

Suggested `.gitignore` for the code project: `.auth/`, `.env`, `04_RESULTS/evidence/`, `test-results/`, `playwright-report/`.

## Code runner

Hub folders stay the source of truth. The code layout maps onto them:

| Spec folder | In this repo |
|---|---|
| features | `features/smoke`, `features/sanity` (registered from `03_ORCHESTRATOR/SUITE-REGISTRY.yaml`) |
| steps | `src/steps` |
| pages | `src/pages` |
| fixtures | `src/fixtures.ts` |
| config | `01_ENV/*.yaml`, `.env`, `src/config` |
| utils | `src/guards`, `src/verdict`, `src/cleanup`, `src/auth` |
| reports | `playwright-report/`, `04_RESULTS/`, `reports/TRACEABILITY.md` |
| 02_SUITES | pointer only; new features go in `features/` |
| 00_CORE | rules the guards and the verdict still follow |
| 04_RESULTS/RUN-LOG.md | append-only IST history |

One command for the whole suite: `ENV=preprod npm run test:all`. Smoke is about 5 minutes and sanity about 10 when the app responds; a smoke failure aborts the rest and the verdict is `UNSTABLE`. `READ_ONLY=1` or `DRY_RUN=1` skips every `@writes-data` scenario. Created names are `AUTO_SMOKE_<timestamp>_...` and are deleted at the end, including after a failure.

Node.js 20 or newer.

### Setup

```bash
npm install
npx playwright install chromium   # browsers; a dry run does not need them
cp .env.example .env              # fill in secrets locally; never commit .env
```

### Dry run (no browser)

```bash
npm run dry-run
ENV=preprod npm run test:smoke
ENV=preprod npm run test:sanity
ENV=preprod npm run test:all
ENV=preprod READ_ONLY=1 npm run test:all
npm run report
```

`npm run dry-run` parses features, checks the registry, and runs guards. It does not open a browser. Prod stays blocked while `base_url` is `<PROD_BASE_URL>`.

### Run locally

`ENV` is `preprod` or `prod`. `npm run test:smoke`, `test:sanity`, and `test:all` are the three entry points. `npm run qa -- --selection SMK-001` still runs one suite.

Outputs:

- HTML report: `playwright-report/index.html`
- JSON (QA-CORE §7): `04_RESULTS/evidence/<run_id>/results.json`
- Text summary: `04_RESULTS/evidence/<run_id>/summary.txt`
- Scenario YAML: `04_RESULTS/evidence/<run_id>/results.yaml`
- One IST row appended to `04_RESULTS/RUN-LOG.md`

Append a row from an existing summary (for example after copying an artifact down):

```bash
npm run append-run-log -- --summary 04_RESULTS/evidence/<run_id>/results.json
```

### Microsoft SSO and MFA

Admin defaults to Microsoft SSO (tenant `7f602e3c-0f60-42ed-a9cd-df9907a0b0c0`). Facilitator defaults to email/password. Each role has its own `.auth/<env>-<role>.storageState.json`. The known login page is `https://admintest.bts-studio.com/login`.

If Microsoft asks for MFA, a passkey, number matching, SMS, or consent, the run stops as **BLOCKED** / `MFA-REQUIRED` and tells you to refresh the session on a machine with a display:

```bash
npm run auth:preprod
npm run auth:prod
```

### CI

`.github/workflows/qa-sanity.yml` does not run on push. Weekday 09:00 IST it runs preprod smoke. `workflow_dispatch` takes `env` and `selection` (`smoke`, `sanity`, `all`). The HTML report and the verdict summary are uploaded. Slack uses `SLACK_WEBHOOK_URL` when `QA_NOTIFY` includes `slack`, and the message includes the Actions run link.

| Secret | Used for |
|---|---|
| `QA_PREPROD_ADMIN_USER` / `QA_PREPROD_ADMIN_PASSWORD` | Pre-prod admin (falls back to `QA_PREPROD_USER` / `QA_PREPROD_PASSWORD`) |
| `QA_PREPROD_FACILITATOR_USER` / `QA_PREPROD_FACILITATOR_PASSWORD` | Pre-prod facilitator |
| `QA_PROD_ADMIN_*` and `QA_PROD_FACILITATOR_*` | Prod accounts |
| `QA_NOTIFY` | Optional. `slack`, `email`, or `slack,email`. Unset means off |
| `SLACK_WEBHOOK_URL` | Optional. Used only when `QA_NOTIFY` includes `slack` |

### Add a suite

1. Add `features/smoke` or `features/sanity/<ID>_<Name>.feature` and register it (the two steps above). Tag `@smoke` or `@sanity`. Use `@writes-data` and `@test-data` when the scenario creates `AUTO_SMOKE_{timestamp}` data.
2. Reuse the step sentences already implemented under `src/steps/`. `npm run dry-run` fails when a sentence has no definition.
3. There is no third list to update. The runner discovers files from the registry.

### Notifications

Off unless `QA_NOTIFY` is set.

- Slack posts the QA-CORE summary to `SLACK_WEBHOOK_URL`. The channel name in the ENV file is informational.
- Email does not send. When email is enabled, the subject and body are written to `notification-email.json` in the evidence folder.

### Checks

```bash
npm run lint
npm run typecheck
npm test
npm run dry-run
```

### Inconsistencies reconciled

- ORCH-PROMPT examples use `QA_ENV`. This runner's primary variable is `ENV`. `QA_ENV` still works.
- G4 is described as an after-login check in QA-GUARDS and as a pre-run credential check in ORCH-PROMPT. Both run: env-var names before login, host and marker after.
- A literal reading of "any host that belongs to the other env" would block Microsoft SSO, because those hosts are in both allow-lists. Shared SSO hosts stay allowed. The other environment's application host does not.
- A placeholder in `allowed_hosts` (not only `base_url`) blocks the run. Prod stays blocked until both `<PROD_BASE_URL>` and `<PROD_HOST>` are real.
- Record names use `AUTO_SMOKE_<timestamp>`, compared case-insensitively. Description, date, and validation strings are not identifiers. Leaving a field empty is the validation scenario.
- `And I delete the journey "..." if it exists` sits under a `Then`. The runner treats it as the cleanup action it describes.
- QA-CORE prefers viewport screenshots on prod. `ENV-PROD.yaml` sets `evidence.full_page: true` and turns video off. The runner follows the ENV file.
- QA-GUARDS §6 ("section 5") is still a placeholder. G1–G9 are the enforced baseline.
- The example row in `04_RESULTS/RUN-LOG.md` is left in place. New rows append above the HTML comment.
- A `# TODO` directly above a step marks that step as an assumption (mismatch is BLOCKED, not FAIL). A `# TODO` directly above `Examples` marks the whole outline. A TODO that says "drop this scenario" marks the rest of that scenario.

### Open items (TODO)

Search the hub for `TODO(user)` and `# TODO`. The main ones: the prod base URL, confirming the preprod URL, the post-login marker, the real navigation and page names, the journey and cohort field names, the QA test accounts, the Slack channel and email recipients, and merging your "section 5" safety spec into `QA-GUARDS.md` §6.
