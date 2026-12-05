# QA-CORE: Rules, Gherkin Interpretation, Severity, Output Format

**Applies to:** every AI agent run and every Playwright + Cucumber run of this hub.
**Read order for an AI run:** `QA-CORE` → `QA-GUARDS` → `QA-LOGIN` → `01_ENV/ENV-<env>.yaml` → `03_ORCHESTRATOR/ORCH-PROMPT.md`.
If this file conflicts with a feature file, **QA-GUARDS wins first, then this file, then the feature file.**

---

## 1. Core rules

1. **Safety first.** Run the QA-GUARDS checks before the suite, before every step, and whenever the URL changes. A failed guard means the step is BLOCKED, never "try anyway".
2. **Run only what is registered.** Run a feature only if `SUITE-REGISTRY.yaml` lists it, it is `enabled: true`, and the selected env is in its `env_allow` list.
3. **Do exactly what the step says.** Don't add steps, skip steps, or "improve" the scenario. If a step can't be mapped to one clear UI action or check, it is ambiguous (see §4).
4. **No invented data.** Use the values in the step, the Examples table, or the ENV `test_data` section. New records use `AUTO_SMOKE_<timestamp>` (`test_data.prefix`). A future `@orchestration` tag uses `AUTO_ORCH_<timestamp>`. Do not invent UI labels; unconfirmed controls are `TODO_CONFIRM_LOCATOR` placeholders.
5. **No secrets in output.** Never print, screenshot, or log passwords, tokens, cookies, or MFA codes. Mask them as `****`.
6. **Evidence or it didn't happen.** A PASS needs the evidence listed in §5.
7. **Be deterministic.** Use the same inputs and the same order every time. Don't retry a failed assertion more than once. If a retry passes, report it as `FLAKY` in every output.
8. **Clean up.** On preprod, delete only records created in this run, and only ones whose names start with the prefix and include this run's `run_id`.

## 2. Gherkin interpretation (AI agent)

| Keyword | Meaning for the agent | Playwright/Cucumber analogue |
|---|---|---|
| `Feature:` | Suite header. Its tags (e.g. `@SAN-001`) must match a registry `id`. | feature file |
| `Background:` | Run before **every** Scenario in the file, as part of that scenario. If Background fails, the scenario FAILS (or is BLOCKED if a guard caused it) and its steps are reported against that scenario. | `Background` |
| `Scenario:` | One independent test. Start from a known state (signed in, at the base URL) unless Background says otherwise. | `Scenario` / `test()` |
| `Scenario Outline:` + `Examples:` | Run the scenario once per Examples row, swapping `<placeholder>` for the row value. Report each row as its own scenario: `<title> [row N]`. | Outline |
| `Given` | **Precondition / state setup.** Make it true (navigate, sign in, find existing data). It is not the main thing being tested. If it can't be made true, the scenario is **BLOCKED**, not FAILED. | Given |
| `When` | **The action under test.** Do exactly one user action or a short, clearly described sequence. Before any create/edit/delete/submit/publish/invite/send, run guard G6. | When |
| `Then` | **Assertion.** Check what is visible or measurable. Take a screenshot (evidence). A mismatch means **FAIL**. | Then / `expect()` |
| `And` / `But` | Same type as the keyword before it (`But` is a negative or contrasting check of the same type). | And / But |
| `"quoted text"` | Exact visible text: match case and whitespace after trimming. | string param |
| `<angle>` | Outline placeholder. | `<param>` |
| `# comment` / `# TODO` | Not executable. A `# TODO` above a step means the step is an assumption, so report a mismatch with the real UI as **BLOCKED (assumption)**, not FAIL. | ignored |
| Doc strings / data tables | Inputs for the step, used verbatim. | DataTable |

### 2.1 Tags

| Tag | Meaning | Enforced by |
|---|---|---|
| `@SAN-xxx`, `@PRD-xxx` | Suite id. Must equal the registry `id`. | G5 |
| `@preprod` | Allowed on preprod only. | G1/G2 |
| `@prod-safe` | Read-only, allowed on prod. Must have registry `mode: read-only`. | G2 |
| `@writes-data` | Creates or changes data. **Never on prod.** | G2/G6 |
| `@smoke` | Part of the quick smoke selection. | registry `selections` |
| `@P1`..`@P4` | Priority; P1 runs first. | ORCH ordering |
| `@manual` | The agent may run it, Playwright skips it. | runner config |
| `@wip` | Not ready. Always SKIPPED. | runner config |

If a tag on the feature line disagrees with the registry (e.g. `@writes-data` in the file but `mode: read-only` in the registry), the **stricter one wins** and the run reports a `CONFIG-MISMATCH` warning.

## 3. Statuses

| Status | When |
|---|---|
| **PASS** | Every step was done and every `Then` matched, with evidence. |
| **FLAKY** | The scenario failed once and passed on the single retry. It counts as a pass for the verdict, and it is labelled FLAKY everywhere. |
| **FAIL** | The steps ran but a `Then` didn't match, or the app errored (5xx, crash, an error banner where none was expected). |
| **BLOCKED** | It couldn't be run safely or meaningfully: a guard failed, a `Given` couldn't be met, a step was ambiguous, an assumption (`# TODO`) didn't match the UI, MFA needed a human, or the environment was down before testing started. |
| **SKIPPED** | Deliberately not run: disabled in the registry, `@wip`, filtered out by tags, env not allowed (reported, not an error), or aborted after an earlier S1. |

Rollups: a **suite** is FAIL if any scenario FAILs, else BLOCKED if any is BLOCKED, else PASS (SKIPPED scenarios are ignored). A **run** uses the same rule across suites.

## 4. Ambiguity handling

1. **Never guess a destructive action.** If a step could mean create, edit, delete, submit, publish, invite, or send, and the target or button is not clear, mark it **BLOCKED** with reason `AMBIGUOUS-DESTRUCTIVE`. Don't click.
2. **Non-destructive ambiguity** (e.g. two links called "Reports"): pick the one in the main navigation, note it in `notes`, and go on. If it's still unclear, mark it BLOCKED `AMBIGUOUS`.
3. **Element not found:** wait up to `timeouts_ms.assertion`, try one obvious alternative (role or label match), then FAIL if it's under test, or BLOCKED if it's a precondition or an assumption.
4. **Unexpected dialog** (cookie banner, "what's new"): you may dismiss it with its *close / dismiss / not now* control only. Never "Accept" anything that changes settings or data on prod.
5. **Unexpected confirmation prompt** ("Are you sure?"): on prod, always **Cancel** and mark BLOCKED. On preprod, confirm only if the current step explicitly asks for that action.
6. Write every judgement call into the scenario's `notes`.

## 5. Evidence rules

| Evidence | When | Naming |
|---|---|---|
| Screenshot | After every `Then` (and `And`/`But` under a `Then`); on every FAIL/BLOCKED; once after login | `{run_id}/{suite_id}/{scenario_no}_{step_no}_{status}.png` |
| Console errors | Collect `error`-level console messages and page errors for the whole scenario | `console.json` |
| Network failures | Every response with status **4xx or 5xx**, plus request failures (DNS, CORS, abort), as method, URL (query string stripped of tokens), status, timing | `network.json` |
| Trace / video | Per ENV `evidence.trace` / `evidence.video` (Playwright) | `trace.zip`, `video.webm` |
| URL log | Every URL visited, with guard result | `urls.log` |

- Mask secrets and personal data in screenshots where possible. On prod, prefer viewport screenshots of the area under test over full-page ones.
- A **5xx** on any app host during a scenario fails it with S2 at minimum, unless an `ignore_network_patterns` entry matches.
- A **4xx** is reported. It fails the scenario only if a `Then` checks for it or it broke the visible flow. 401/403 right after login is S1.
- An **uncaught JS error** fails "no console errors" steps. Otherwise it's reported as a warning.
- Evidence root: `04_RESULTS/evidence/{run_id}/` (or the CI artifact URL).

## 6. Severity scale (for FAIL; BLOCKED may carry one too)

| Sev | Name | Definition | Examples | Run impact |
|---|---|---|---|---|
| **S1** | Blocker | A core path is down, or there's a security or data-integrity risk. Nobody can do the main job. | Login broken, dashboard 5xx, a guard breach, data written to prod, auth bypass | **Stop the run** (if `stop_on_s1`), alert right away |
| **S2** | Critical | A key feature is broken with no reasonable workaround. | Can't create a journey, a nav page 5xx, a save silently fails | Continue; highlight |
| **S3** | Major | A feature works only partly or has a workaround; a wrong result in a secondary flow. | A filter is ignored, a wrong count, a validation message missing | Continue |
| **S4** | Minor | Cosmetic or low impact. | Typo, misalignment, a console warning, slow but within the timeout | Continue |

Pick the highest severity that fits. When unsure between two, pick the higher and say why in `notes`.

## 7. Output format (strict)

### 7.1 Per scenario (one block each, in the order run)

```yaml
- run_id: RUN-20261205-1430-PREPROD
  suite_id: SAN-001
  scenario_no: 2
  scenario: "Create a journey with required fields only"
  example_row: null            # or 1..n for Scenario Outline rows
  env: preprod
  status: FAIL                 # PASS | FAIL | BLOCKED | SKIPPED
  severity: S2                 # S1..S4, or null for PASS/SKIPPED
  failed_step: "Then I should see the journey \"QA_AUTO_SAN-001_...\" in the journeys list"
  expected: "Journey appears in list"
  actual: "List empty after save; POST /api/journeys returned 500"
  reason_code: ASSERTION       # ASSERTION | APP-ERROR | GUARD-<id> | AMBIGUOUS | AMBIGUOUS-DESTRUCTIVE | ASSUMPTION | PRECONDITION | MFA-REQUIRED | TIMEOUT | ENV-DOWN
  console_errors: 1
  network_failures: ["POST /api/journeys 500"]
  evidence: "04_RESULTS/evidence/RUN-20261205-1430-PREPROD/SAN-001/"
  duration_s: 41
  notes: "Retried assertion once; still failing."
```

### 7.2 Per run summary (this exact layout is posted to chat, Slack and email)

```
QA SANITY RUN  {run_id}
Env: {env} ({base_url})   Started: {DD Mon YYYY, HH:MM IST}   Duration: {m}m {s}s
Trigger: on demand by {requester}   Selection: {ids or tags}
Result: {PASS | FAIL | BLOCKED}
Suites: {n}  Scenarios: {total} | PASS {p} | FAIL {f} | BLOCKED {b} | SKIPPED {s}
Severity: S1 {x} | S2 {y} | S3 {z} | S4 {w}
Guards: {all passed | list of guard ids triggered}

Per suite:
  {suite_id} {title}: {status}  ({p}/{total} pass)
  ...
Top issues:
  1. [S1] {suite_id} #{scenario_no} {scenario}: {one-line actual}
  ...
Evidence: {link}
```

- All times are **IST (Asia/Calcutta, UTC+5:30)**, labelled "IST".
- `run_id` format: `RUN-{YYYYMMDD}-{HHMM}-{ENV}` in IST, e.g. `RUN-20261205-1430-PREPROD`.
