# BTS-STUDIO-QA-HUB

On-demand QA **sanity hub** for **BTS Studio Admin**, built to be run two ways from the same files:

1. **AI-run**: an AI agent reads the Gherkin and drives a real browser by following `03_ORCHESTRATOR/ORCH-PROMPT.md`.
2. **Code-run**: a Playwright + Cucumber project (`playwright-bdd` or `@cucumber/cucumber`) consumes `01_ENV/*.yaml`, `02_SUITES/*.feature` and `03_ORCHESTRATOR/SUITE-REGISTRY.yaml` **unchanged**.

Environments: **preprod** (writes allowed, QA test data only) and **prod** (**strictly read-only**). Both use Microsoft SSO.
Results go to chat, Slack and email. Runs happen **only when asked**.

```
BTS-STUDIO-QA-HUB
├── README.md                     ← this file
├── 00_CORE
│   ├── QA-CORE.md                rules, Gherkin interpretation, severity, statuses, output format
│   ├── QA-GUARDS.md              environment safety checks G1–G9 (+ placeholder for "section 5")
│   └── QA-LOGIN.md               Microsoft SSO login routine, MFA stop rule, session reuse
├── 01_ENV
│   ├── ENV-PREPROD.yaml          base URL, allowed hosts, auth env-var names, test-data prefix
│   └── ENV-PROD.yaml             same keys; read_only: true
├── 02_SUITES
│   ├── SAN-001_Journey-Creation.feature   preprod, writes data
│   ├── SAN-002_Cohort-Setup.feature       preprod, writes data
│   └── PRD-001_Platform-Health.feature    prod-safe, read-only
├── 03_ORCHESTRATOR
│   ├── SUITE-REGISTRY.yaml       what may run where, priority, mode
│   └── ORCH-PROMPT.md            master prompt for the AI orchestrator
└── 04_RESULTS
    └── RUN-LOG.md                append-only run history (IST)
```

## Running

**AI:** "Follow ORCH-PROMPT. env=preprod, selection=smoke." (or `env=prod, selection=PRD-001`). The agent asks for the env if you don't give it, and never assumes prod.

**Playwright:** the code runner is in this repo. `ENV=preprod npm run qa -- --selection smoke`. `QA_ENV` is accepted as an alias of `ENV`. See [Code runner](#code-runner-playwright--cucumber).

## Adding a feature file (the only 2 steps)

### 1. Drop the file into `02_SUITES/`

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
- Data you create must be named `QA_AUTO_<ID>_{run_id}_<slug>` (guard G7). End with a cleanup scenario.
- Mark anything you're unsure about with `# TODO` above the step. The AI reports a mismatch there as BLOCKED, not FAIL.
- `PRD-` files: navigation and reading only. No create/edit/delete/submit/publish/invite/send (guards G2/G6).
- Reuse existing step wording where possible (see the three suites) so Playwright step definitions stay shared.

### 2. Register it in `03_ORCHESTRATOR/SUITE-REGISTRY.yaml`

```yaml
  - id: SAN-003                                  # = @SAN-003 tag = file prefix
    file: 02_SUITES/SAN-003_Session-Scheduling.feature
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

No credentials live in this hub. ENV files hold only **env var names** (`QA_PREPROD_USER`, `QA_PREPROD_PASSWORD`, `QA_PROD_USER`, `QA_PROD_PASSWORD`). Provide them via the AI agent's vault, CI secrets, or a local `.env` (git-ignored). Playwright session files live in `.auth/` (git-ignored, never zipped).

Suggested `.gitignore` for the code project: `.auth/`, `.env`, `04_RESULTS/evidence/`, `test-results/`, `playwright-report/`.

## Code runner (Playwright + Cucumber)

The runner is [playwright-bdd](https://github.com/vitalets/playwright-bdd). It reads `01_ENV`, `02_SUITES`, and `03_ORCHESTRATOR/SUITE-REGISTRY.yaml` directly. There is no second copy of the features. Adding a suite is still: drop the `.feature` file in, register it, reuse the existing step sentences.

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
# same thing, explicit:
ENV=preprod npm run qa -- --dry-run --selection full_preprod
```

This parses the selected features, checks them against the registry, and runs the pre-run guards. It does not open a site and does not need credentials. `ENV=prod npm run qa -- --dry-run --selection prod_health` is **blocked** while `base_url` is `<PROD_BASE_URL>`.

### Run locally

```bash
ENV=preprod npm run qa -- --selection smoke
ENV=preprod npm run qa -- --selection SAN-001
ENV=preprod npm run qa -- --selection @P1
ENV=preprod npm run qa -- --selection full_preprod --requester "Ujjwala Kadam"
ENV=prod npm run qa -- --selection prod_health
```

`ENV` is `preprod` or `prod`. Selection is a registry name (`smoke`, `prod_health`, `full_preprod`, `all`), a suite id, a comma-separated list of ids, or a `@tag`.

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

Credentials are the env vars named in the ENV file: `QA_PREPROD_USER`, `QA_PREPROD_PASSWORD`, `QA_PROD_USER`, `QA_PROD_PASSWORD`. Nothing else is read. Session files are `.auth/preprod.storageState.json` and `.auth/prod.storageState.json` (git-ignored).

If Microsoft asks for MFA, a passkey, number matching, SMS, or consent, the run stops as **BLOCKED** / `MFA-REQUIRED` and tells you to refresh the session on a machine with a display:

```bash
npm run auth:preprod
npm run auth:prod
```

### CI

`.github/workflows/qa-sanity.yml` is `workflow_dispatch` only. It does not run on push. Inputs are `env` and `selection`. Secrets come from GitHub Actions secrets. The HTML report, JSON summary, and evidence directory are uploaded as an artifact. A prod run fails the job until `<PROD_BASE_URL>` and `<PROD_HOST>` are replaced; that block is intentional.

| Secret | Used for |
|---|---|
| `QA_PREPROD_USER` / `QA_PREPROD_PASSWORD` | Pre-prod Microsoft account |
| `QA_PROD_USER` / `QA_PROD_PASSWORD` | Prod Microsoft account |
| `QA_NOTIFY` | Optional. `slack`, `email`, or `slack,email`. Unset means off |
| `SLACK_WEBHOOK_URL` | Optional. Used only when `QA_NOTIFY` includes `slack` |

### Add a suite

1. Add `02_SUITES/<ID>_<Name>.feature` and register it in `03_ORCHESTRATOR/SUITE-REGISTRY.yaml` (the two steps above).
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
- SAN-002 participant emails use lowercase `qa_auto_` and do not include the run id. The prefix check is case-insensitive. A missing run id is a warning, not a block. Description, date, and validation strings are not identifiers. "Leave the field empty" is the validation scenario, not record creation.
- `And I delete the journey "..." if it exists` sits under a `Then`. The runner treats it as the cleanup action it describes.
- QA-CORE prefers viewport screenshots on prod. `ENV-PROD.yaml` sets `evidence.full_page: true` and turns video off. The runner follows the ENV file.
- QA-GUARDS §6 ("section 5") is still a placeholder. G1–G9 are the enforced baseline.
- The example row in `04_RESULTS/RUN-LOG.md` is left in place. New rows append above the HTML comment.
- A `# TODO` directly above a step marks that step as an assumption (mismatch is BLOCKED, not FAIL). A `# TODO` directly above `Examples` marks the whole outline. A TODO that says "drop this scenario" marks the rest of that scenario.

### Open items (TODO)

Search the hub for `TODO(user)` and `# TODO`. The main ones: the prod base URL, confirming the preprod URL, the post-login marker, the real navigation and page names, the journey and cohort field names, the QA test accounts, the Slack channel and email recipients, and merging your "section 5" safety spec into `QA-GUARDS.md` §6.
