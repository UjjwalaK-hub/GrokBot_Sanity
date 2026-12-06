# QA-GUARDS: Environment Safety Checks

**Purpose:** make it impossible for a run (AI or Playwright) to change production data, hit the wrong host, or leave untagged test data on pre-prod.
**Precedence:** these guards override QA-CORE, ORCH-PROMPT, and every feature file. A failed guard can't be overridden from inside a run. Only a human editing this file, the ENV file, or the registry can change it.

---

## 1. When the guards run

| Checkpoint | Guards |
|---|---|
| **PRE-RUN**: before login, once per run | G1, G2, G3, G4, G5, G8 |
| **PRE-SUITE**: before each suite | G2, G5 |
| **PRE-STEP**: before every Given/When/Then step | G3, G6, G7 |
| **ON-URL-CHANGE**: every navigation, redirect, new tab or popup | G3 |
| **POST-RUN** | G9 (cleanup check, preprod only) |

## 2. Hard-block guards

A hard block means: do not perform the action, mark the step/suite/run **BLOCKED** with `reason_code: GUARD-Gx`, take a screenshot, and record it. **G1, G2, G3 (on prod), G4 and G6 (on prod) are S1 and stop the whole run.**

| ID | Rule | Check | On failure |
|---|---|---|---|
| **G1 Unknown env** | The requested env must be exactly `preprod` or `prod`, and `01_ENV/ENV-<ENV>.yaml` must exist and parse, with `env_id` equal to the requested env. | Load the file; compare `env_id`. | BLOCK RUN (S1) |
| **G2 Writes-data on prod** | If `env_id == prod`: every selected suite must have registry `mode: read-only`, `prod` in `env_allow`, and must **not** carry `@writes-data` or `@preprod`. The ENV file must say `read_only: true` and `allow_destructive_actions: false`. | Registry + feature tags + ENV flags. | BLOCK RUN (S1) if the ENV flags are wrong; otherwise BLOCK the suite (S1) |
| **G3 Host mismatch** | Every URL navigated to (including redirects and popups) must have a host listed in the ENV `allowed_hosts`. The first URL must be the ENV `base_url` or that file's confirmed login URL (`base_url` + `login_path`). A base_url still holding a placeholder (`<...>`) fails. On prod, any URL whose host belongs to the pre-prod ENV file (and vice versa) fails. | Parse URL host, exact match (no substring match). | BLOCK RUN (S1) on a base URL mismatch or placeholder; BLOCK the step if a later navigation leaves the allowed hosts |
| **G4 Env cross-check** | After login, the app must look like the expected env: the URL host matches, and if the ENV file defines an env marker (banner, title), it must be present. Credentials used must come from the env var named in that ENV file (no prod creds on preprod and vice versa). | Compare host and marker; check the env var name prefix (`QA_PROD_` / `QA_PREPROD_`). | BLOCK RUN (S1) |
| **G5 Missing registry entry** | Every selected feature must have exactly one registry entry with a matching `id`, the file must exist, the Feature-line tag `@<id>` must match, `enabled` must be true, and the env must be in `env_allow`. | Registry lookup. | Not registered or mismatched: BLOCK the suite. Disabled or env not allowed: SKIPPED |
| **G6 Destructive action on prod** | On `prod`, never click, submit or call anything that would create, edit, update, save, delete, remove, archive, submit, publish, unpublish, invite, share, send, email, import, upload, approve, reject, assign, enrol, reset or change settings. This includes form submits, "Save" buttons, and any non-GET API calls made by the agent. Logout and Sign in are the only allowed form posts. | Classify the step's action and target button text against the list above before acting. When in doubt, it is destructive. | BLOCK RUN (S1). Never click. If a confirm dialog appears, press Cancel |
| **G7 Test-data prefix (preprod)** | Any record the run creates or edits on preprod must have a name/title/identifier starting with ENV `test_data.prefix` (`AUTO_SMOKE_`). `@orchestration` would use `AUTO_ORCH_`. Edits and deletes may only target records that already have the prefix. | Check the value about to be typed or the target row's name. | BLOCK the step (S2) |
| **G8 Secrets hygiene** | Credentials must come from env vars or the vault named in the ENV file, and must never appear in feature files, the registry, logs or screenshots. The required env vars must be set before login. On pre-prod, if both Facilitator username and password env vars are unset and the Admin pair is set, Facilitator sign-in uses the Admin env vars and the run logs that fallback without printing values. Prod requires each role's own vars. | Check the named vars exist (don't print them). Scan the step text for password-like literals. | BLOCK RUN (S1) |
| **G9 Cleanup check (preprod)** | After the run, list records created in this run (prefix + run_id). Delete them if `cleanup_after_run: true`. Report anything left behind. | Search by prefix + run_id. | Warning (S4); never delete non-prefixed data |

Cross-environment note for **G3**: hosts listed in both ENV allow-lists (the Microsoft SSO hosts `login.microsoftonline.com`, `login.live.com`, `aadcdn.msftauth.net`) are shared and are allowed. The cross-env failure is the other environment's application host (its `base_url` host). A placeholder (`<...>`) in `base_url` or in `allowed_hosts` is a run-level block.

**G4** checks the credential env-var *names* (`QA_PREPROD_` / `QA_PROD_`) before login, and the URL host plus env marker after login.

**G7** compares `test_data.prefix` case-insensitively, so `qa_auto_learner1@bts.com` satisfies `QA_AUTO_`. Including `run_id` is recommended and reported, not a hard block. Description, date, and validation-message strings are not record identifiers. Leaving a field empty on purpose is not record creation.

## 3. Soft checks (warn, don't block)

- `W1` A feature tag disagrees with the registry. The stricter interpretation is applied (see QA-CORE §2.1).
- `W2` The saved storageState is older than `session_max_age_hours`, so re-login.
- `W3` Prod run outside agreed hours. TODO(user): define a prod run window if one is needed.
- `W4` More than 20 console errors in one scenario (possible noisy environment).

## 4. Guard log format

Every guard evaluation is appended to `urls.log` / the run record:

```
2026-12-05 14:31:07 IST | RUN-20261205-1430-PROD | PRE-STEP | G6 | PRD-001#3 step 4 | BLOCK | target button "Save changes" classified destructive
```

## 5. Destructive-action keyword list (used by G6, and for ambiguity in QA-CORE §4)

`create, add, new, save, update, edit, apply, delete, remove, archive, restore, submit, publish, unpublish, launch, invite, share, send, email, notify, import, upload, export-to-external, approve, reject, assign, unassign, enrol, enroll, reset, deactivate, activate, duplicate, clone, move, rename, merge, sync, confirm, yes, ok (in a confirm dialog)`

*Navigation-only controls (links, tabs, menu toggles, search/filter fields that don't save, pagination, "View", "Open", "Back", "Cancel", "Close", "Sign in", "Sign out") are allowed on prod.*

---

## 6. ⚠️ PLACEHOLDER: User's "Section 5" safety specification

> **TODO(user): paste your "section 5" environment-safety spec here.**
> Once it's pasted, reconcile it with G1–G9 above: map each of your rules to an existing guard ID or add a new `G10+`.
> **Where your spec is stricter, it wins.** Until it is merged, the guards above are the enforced baseline.

| Section 5 rule (verbatim) | Maps to guard | Gap / action |
|---|---|---|
| _(pending)_ | | |
