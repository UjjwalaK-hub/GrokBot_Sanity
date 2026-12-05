# BTS Studio QA

Smoke and sanity coverage for BTS Studio (Experience Cloud 2.0, with the legacy Momenta app visible on the chooser). One command signs in as Admin and Facilitator, exercises the authoring paths that should hold after a deploy, and prints a health verdict.

The suite is safe to point at production only after the placeholders below are replaced and `TEST_CLIENT_NAME` is the designated test client. It never sends a notification, never invites a real learner, and never creates data whose name does not start with `AUTO_SMOKE_`.

Locators, routes, and several flows are guesses. They are listed at the bottom so they can be confirmed against the live app. Do not treat a red run as a product defect until the locator in the failure is one you have confirmed.

## Setup

Requires Node.js 20.18 or newer (22 is what CI uses).

```bash
npm ci
npx playwright install chromium
cp .env.example .env
```

Edit `.env`. Replace every `PLACEHOLDER` and the bare `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `FACILITATOR_EMAIL` / `FACILITATOR_PASSWORD` values. The runner exits before launching a browser while those are still placeholders.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `ENV_NAME` | Printed in the verdict. Use `PRE-PROD` or `PROD`. |
| `BASE_URL` | Studio origin, for example `https://PLACEHOLDER_PREPROD_BASE_URL`. |
| `TEST_CLIENT_NAME` | Only client the suite will read or write learner-facing data in. Default `PLACEHOLDER_TEST_CLIENT`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Admin account. |
| `FACILITATOR_EMAIL` / `FACILITATOR_PASSWORD` | Facilitator account. |
| `SIM_ACTIVITY_NAME` | Studio simulation to open. Default `PLACEHOLDER_SIM_ACTIVITY`. |
| `MEDIA_SEARCH_TERM` | Optional media query. Default `PLACEHOLDER_MEDIA_ASSET` searches for `AUTO_SMOKE_` and accepts a zero count. |
| `REPORT_URL` | Link included in Slack. Default `https://PLACEHOLDER_REPORT_URL`. |
| `SLACK_WEBHOOK_URL` | Incoming webhook. Empty or `https://PLACEHOLDER_SLACK_WEBHOOK_URL` skips the post. |
| `READ_ONLY` | `true` skips every `@mutates` scenario. |
| `DRY_RUN` | Same switch as `READ_ONLY`. |

`PROD` and `production` are treated as production. `PRE-PROD` and `preprod` are not. Production still allows labelled creates inside the test client. It does not allow a run to leave that client, and it never sends notifications.

## How to run

```bash
npm run test:smoke    # about 5 minutes, stops on the first smoke failure
npm run test:sanity   # about 10 minutes
npm run test:all      # smoke, then sanity only if smoke passed
npm run test:unit     # config and verdict checks, no browser
npm run typecheck
```

Target for the browser suites together is 10–15 minutes. Workers are capped at 2. Each test retries once. A pass on the retry is reported as `FLAKY` and the verdict stays healthy: `STUDIO PRE-PROD: HEALTHY (1 flaky)`.

Set `READ_ONLY=true` or `DRY_RUN=true` to skip create, publish, screen-push, and simulation-note steps. The report annotation is `READ_ONLY: create and publish steps are disabled`.

### Health verdict

The last lines of the run are the verdict. The same line is written to `reports/health-verdict.txt`.

```text
STUDIO PRE-PROD: HEALTHY
STUDIO PRE-PROD: UNSTABLE (2 critical failures)
STUDIO PROD: NOT CONFIGURED
```

| Exit code | Meaning |
| --- | --- |
| 0 | Healthy, including flaky passes. |
| 1 | Unstable. Smoke failure stops `test:all` before sanity. |
| 2 | Not configured. No browser was launched. |

A smoke failure is a critical failure. Sanity failures are counted separately once smoke has passed. Missing `TEST_CLIENT_NAME` or `SIM_ACTIVITY_NAME` skips those scenarios and the verdict is unstable, so an unconfigured client cannot look healthy.

## How to add a test

1. Add a `Scenario` to `features/smoke` or `features/sanity` with `@smoke` or `@sanity`. Use `@mutates` if it creates, publishes, pushes a screen, or writes a simulation note.
2. Reuse a step in `steps/`. If you need a new one, add it next to the domain file. `npx bddgen` fails when a step has no definition.
3. Put new UI in a page object. Add the locator to `config/selectors.ts` with `guessed: true` and a description. Prefer `data-testid`, then role or label.
4. Add a row to `docs/traceability.md` and, if it is a sidebar item, to `config/navigation.ts` and the examples in `features/smoke/navigation.feature`.
5. Mention the new locator and any invented flow in the assumptions section below.
6. Run `npm run test:unit` so the catalog and traceability checks stay in sync.

Page objects live in `pages/`. Shared auth state is created per worker under `storage/` and is gitignored because it can contain session tokens. Cleanup runs from the `cleanupBin` fixture after the scenario, including when the scenario fails, and `global-teardown.ts` retries anything still marked pending in `reports/cleanup-ledger.jsonl`.

## How to read the report

`npm run report` generates the Allure report from `allure-results` and opens it. In CI it only writes `allure-report/`. Screenshots, traces, and video are retained on failure and Allure attaches them.

`npm run report:html` opens the Playwright HTML report at `reports/playwright-html` when Allure is unavailable.

The custom reporter also writes `reports/health-verdict.json` and prints `FLAKY` or `CONFIG` lines under the banner. Copy a row from `docs/results-template.md` when you need a hand-written record. The requirement map is `docs/traceability.md`.

Slack receives the verdict line, pass/fail counts, and `REPORT_URL` when the webhook is a real https URL. A placeholder webhook is a no-op.

## CI

`.github/workflows/qa-suite.yml` does two jobs:

- On a pull request: typecheck, generate the BDD tests, and run the unit tests. It does not call Studio.
- On a weekday schedule (02:30 UTC, which is 08:00 Asia/Kolkata) and on manual dispatch: install Chromium and run the suite.

Dispatch inputs are `environment` (`pre-prod` or `prod`), `suite` (`smoke`, `sanity`, or `all`), and `read_only`. The schedule always runs the full suite against pre-prod. Prod is dispatch-only so a cron cannot write to production by accident.

Create GitHub environments named `pre-prod` and `prod` with secrets `BASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `FACILITATOR_EMAIL`, `FACILITATOR_PASSWORD`, `TEST_CLIENT_NAME`, `SIM_ACTIVITY_NAME`, and optional `SLACK_WEBHOOK_URL`, `MEDIA_SEARCH_TERM`. A scheduled run without those secrets fails as not configured instead of reporting healthy.

## Assumptions

Everything in this section was invented so the suite could be written without a live BTS URL. Confirm or replace it before trusting a failure.

### Placeholder URLs and values

- `BASE_URL` defaults to `https://PLACEHOLDER_PREPROD_BASE_URL`.
- `TEST_CLIENT_NAME` defaults to `PLACEHOLDER_TEST_CLIENT`.
- `SIM_ACTIVITY_NAME` defaults to `PLACEHOLDER_SIM_ACTIVITY`.
- `MEDIA_SEARCH_TERM` defaults to `PLACEHOLDER_MEDIA_ASSET`.
- `REPORT_URL` defaults to `https://PLACEHOLDER_REPORT_URL`.
- `SLACK_WEBHOOK_URL` defaults to `https://PLACEHOLDER_SLACK_WEBHOOK_URL`.
- Unset role variables are the literal strings `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `FACILITATOR_EMAIL`, and `FACILITATOR_PASSWORD`.

### Flows that were invented

- After login both roles see an app chooser. The cards include **Experience Cloud** and **Momenta**. Smoke opens Experience Cloud only. Momenta is asserted as visible and is not entered.
- Admin lands on `[data-testid="admin-home"]`. Facilitator lands on `[data-testid="facilitator-home"]`.
- The main sidebar is Dashboard, Journeys, Cohorts, Users, Communication, Media Manager, Notifications, and Blueprints. Paths are `/login`, `/chooser`, `/dashboard`, `/journeys`, `/cohorts`, `/users`, `/communication`, `/media`, `/notifications`, and `/blueprints`.
- The client switcher shows `TEST_CLIENT_NAME` as an `option` or `menuitem` with that exact accessible name. Mutations and client-scoped reads call it first and stop if that client is not listed.
- Invalid login uses `auto.smoke.invalid@example.com` and `not-the-real-password`. It does not submit the real Admin password, so it does not lock that account. The assumption is that an unknown email shows the same `[data-testid="login-error"]`.
- Session expiry is simulated: cookies are cleared, `localStorage` is cleared, then `/dashboard` is opened. The suite does not wait for the real token lifetime.
- User search looks up `ADMIN_EMAIL` inside the test client and opens that row. The Admin must be visible in that client.
- The Archived cohorts tab is assumed to set `aria-selected="true"` when it is the selected tab.
- Cohort members are only `auto.smoke.<timestamp>@example.com`. The silent-add control is separate from `[data-testid="cohort-send-invite"]`, which the suite never clicks. If that invite control is visible, the scenario fails closed.
- Journey, cohort, notification, and simulation probe names start with `AUTO_SMOKE_`. Cleanup searches by that name and archives or deletes the row. A missing row is treated as already clean.
- Dragging content node "Node B" onto "Node A" is assumed to place Node B first.
- Journey blueprint V1 uses one condition: attribute `cohort_language`, operator `equals`, value `en`, action `unlock_stage`. Those fields are native `<select>` elements except the value, which is a text field. OR, Hide/Show, and static date are asserted absent from the DOM (not merely hidden) once the rule builder is visible. Static date is only asserted at journey blueprint level.
- The cohort override sets the value `fr` from the cohort page.
- Publish confirms through `[data-testid="publish-confirm"]`, then a diff tab shows the journey name and history shows a version row. Cleanup archives the published labelled journey.
- Notification "save draft" is a different control from send. The suite has a `send()` method that always throws. Logs are opened for viewing; a draft is not required to appear as a sent log.
- Media search status text contains a digit, including `0`.
- The simulation checks use a Studio-side note field as a persistence probe. They do not open the participant UI or assert scoring. Screen push only checks the Studio acknowledgement. Export expects a `.csv`, `.json`, or `.xlsx` download. The dashboard value is the Studio widget `[data-testid="sim-dashboard-value"]`.
- Screen push cannot be undone. It is allowed only in the designated test client.
- Adding a synthetic member might leave a user record inside the test client if the product creates one. The email is the handle. The suite archives the cohort and does not delete unrelated users.
- Saved sessions live for 20 minutes in `storage/admin.json` and `storage/facilitator.json`, then the next scenario signs in through the UI again.
- Console errors matching favicon failures, React DevTools noise, HTTP 4xx resource loads, and blocked-by-client messages are ignored. Any 5xx from the `BASE_URL` origin fails the scenario. Other origins are ignored so a third-party outage is not a Studio failure.

### Guessed selectors

Every row is `guessed: true` in `config/selectors.ts`. TODO: replace the `data-testid` once the live shell is inspected.

| Id | Locator | What it is meant to find |
| --- | --- | --- |
| `login.form` | `[data-testid="login-form"]` | Login form container. |
| `login.email` | `[data-testid="login-email"]` | Login email field. |
| `login.password` | `[data-testid="login-password"]` | Login password field. |
| `login.submit` | `[data-testid="login-submit"]` | Sign-in button. |
| `login.error` | `[data-testid="login-error"]` | Invalid-login error. |
| `chooser.root` | `[data-testid="app-chooser"]` | App chooser. |
| `chooser.card` | `[data-testid="app-card"]` | One app card. Filtered by the app name. |
| `shell.sidebar` | `[data-testid="sidebar"]` | Main sidebar. |
| `shell.fatal` | `[data-testid="fatal-error"]` | Fatal error banner. Must stay absent. |
| `shell.clientSwitcher` | `[data-testid="client-switcher"]` | Current client switcher. |
| `shell.accountMenu` | `[data-testid="account-menu"]` | Account menu that contains logout. |
| `shell.logout` | `[data-testid="logout"]` | Logout action. |
| `dashboard.adminHome` | `[data-testid="admin-home"]` | Admin home after Experience Cloud opens. |
| `dashboard.facilitatorHome` | `[data-testid="facilitator-home"]` | Facilitator home after Experience Cloud opens. |
| `dashboard.card` | `[data-testid="dashboard-card"]` | Dashboard card. |
| `dashboard.cardValue` | `[data-testid="dashboard-card-value"]` | Value rendered inside a dashboard card. |
| `nav.dashboard` | `[data-testid="nav-dashboard"]` | Sidebar link for Dashboard. |
| `nav.journeys` | `[data-testid="nav-journeys"]` | Sidebar link for Journeys. |
| `nav.cohorts` | `[data-testid="nav-cohorts"]` | Sidebar link for Cohorts. |
| `nav.users` | `[data-testid="nav-users"]` | Sidebar link for Users. |
| `nav.communication` | `[data-testid="nav-communication"]` | Sidebar link for Communication. |
| `nav.media` | `[data-testid="nav-media-manager"]` | Sidebar link for Media Manager. |
| `nav.notifications` | `[data-testid="nav-notifications"]` | Sidebar link for Notifications. |
| `nav.blueprints` | `[data-testid="nav-blueprints"]` | Sidebar link for Blueprints. |
| `page.dashboard` | `[data-testid="dashboard-page"]` | Dashboard page root. |
| `page.journeys` | `[data-testid="journeys-page"]` | Journeys page root. |
| `page.cohorts` | `[data-testid="cohorts-page"]` | Cohorts page root. |
| `page.users` | `[data-testid="users-page"]` | Users page root. |
| `page.communication` | `[data-testid="communication-page"]` | Communication page root. |
| `page.media` | `[data-testid="media-manager-page"]` | Media Manager page root. |
| `page.notifications` | `[data-testid="notifications-page"]` | Notifications page root. |
| `page.blueprints` | `[data-testid="blueprints-page"]` | Blueprints page root. |
| `page.accessDenied` | `[data-testid="access-denied"]` | Forbidden state for a role that cannot open the page. |
| `users.search` | `[data-testid="user-search"]` | User search field. |
| `users.row` | `[data-testid="user-row"]` | User result row. |
| `users.profile` | `[data-testid="user-profile"]` | Opened user profile. |
| `cohorts.archivedTab` | `[data-testid="cohorts-archived-tab"]` | Archived cohorts tab. |
| `cohorts.archivedPanel` | `[data-testid="cohorts-archived-panel"]` | Archived cohorts panel. |
| `cohorts.create` | `[data-testid="cohort-create"]` | Create cohort. |
| `cohorts.name` | `[data-testid="cohort-name"]` | Cohort name field. |
| `cohorts.save` | `[data-testid="cohort-save"]` | Save cohort. |
| `cohorts.search` | `[data-testid="cohort-search"]` | Cohort search. |
| `cohorts.row` | `[data-testid="cohort-row"]` | Cohort row. |
| `cohorts.empty` | `[data-testid="cohort-empty"]` | Empty cohort search state. |
| `cohorts.silentAdd` | `[data-testid="cohort-member-silent-add"]` | Add a member without sending an invite. |
| `cohorts.memberEmail` | `[data-testid="cohort-member-email"]` | Synthetic member email field. |
| `cohorts.memberSave` | `[data-testid="cohort-member-save"]` | Save the member. Must not send an invite. |
| `cohorts.sendInvite` | `[data-testid="cohort-send-invite"]` | Invite control. The suite never clicks this. |
| `cohorts.journeySearch` | `[data-testid="cohort-journey-search"]` | Search inside the assign-journey picker. |
| `cohorts.journeyOption` | `[data-testid="cohort-journey-option"]` | Journey option in the picker. |
| `cohorts.memberRow` | `[data-testid="cohort-member-row"]` | Member row on the cohort. |
| `cohorts.assignedJourney` | `[data-testid="cohort-assigned-journey"]` | Journey assigned to the cohort. |
| `cohorts.archive` | `[data-testid="cohort-archive"]` | Archive the selected cohort. |
| `journey.create` | `[data-testid="journey-create"]` | Start a new journey. |
| `journey.name` | `[data-testid="journey-name"]` | Journey name field. |
| `journey.createConfirm` | `[data-testid="journey-create-confirm"]` | Confirm the new journey. |
| `journey.stageAdd` | `[data-testid="journey-add-stage"]` | Add a stage. |
| `journey.stageName` | `[data-testid="journey-stage-name"]` | Stage name field. |
| `journey.stageSave` | `[data-testid="journey-stage-save"]` | Save the stage. |
| `journey.stage` | `[data-testid="journey-stage"]` | Stage chip in the editor. |
| `journey.nodeAdd` | `[data-testid="journey-add-node"]` | Add a content node. |
| `journey.nodeName` | `[data-testid="journey-node-name"]` | Content node name field. |
| `journey.nodeSave` | `[data-testid="journey-node-save"]` | Save the content node. |
| `journey.node` | `[data-testid="journey-node"]` | Content node in the editor. Used for reorder. |
| `journey.saveDraft` | `[data-testid="journey-save-draft"]` | Save the journey as a draft. |
| `journey.draftStatus` | `[data-testid="journey-draft-status"]` | Draft status chip. |
| `journey.search` | `[data-testid="journey-search"]` | Journey list search. |
| `journey.row` | `[data-testid="journey-row"]` | Journey row in the list. |
| `journey.empty` | `[data-testid="journey-empty"]` | Empty journey search state. |
| `journey.archive` | `[data-testid="journey-archive"]` | Archive the selected journey. |
| `blueprint.open` | `[data-testid="journey-blueprint-open"]` | Open rules for the current journey. |
| `blueprint.panel` | `[data-testid="blueprint-panel"]` | Journey blueprint rule builder. |
| `blueprint.or` | `[data-testid="blueprint-or-operator"]` | OR operator. V1 must not render this. |
| `blueprint.hideShow` | `[data-testid="blueprint-hide-show-action"]` | Hide/Show action. V1 must not render this. |
| `blueprint.staticDate` | `[data-testid="blueprint-static-date"]` | Static date rule. Absent at journey blueprint level. |
| `blueprint.addRule` | `[data-testid="blueprint-add-rule"]` | Add a rule. |
| `blueprint.attribute` | `[data-testid="blueprint-attribute"]` | Rule attribute select. |
| `blueprint.operator` | `[data-testid="blueprint-operator"]` | Rule operator select. |
| `blueprint.value` | `[data-testid="blueprint-value"]` | Rule comparison value. |
| `blueprint.action` | `[data-testid="blueprint-action"]` | Rule action select. |
| `blueprint.save` | `[data-testid="blueprint-save-rule"]` | Save the rule. |
| `blueprint.ruleRow` | `[data-testid="blueprint-rule-row"]` | Saved journey rule. |
| `blueprint.cohortOverrides` | `[data-testid="cohort-blueprint-overrides"]` | Open cohort blueprint overrides. |
| `blueprint.overridePanel` | `[data-testid="cohort-blueprint-panel"]` | Cohort override builder. |
| `blueprint.overrideValue` | `[data-testid="blueprint-override-value"]` | Cohort override value. |
| `blueprint.saveOverride` | `[data-testid="blueprint-save-override"]` | Save the cohort override. |
| `blueprint.overrideRow` | `[data-testid="blueprint-override-row"]` | Saved cohort override. |
| `publish.button` | `[data-testid="journey-publish"]` | Publish the open journey. |
| `publish.confirm` | `[data-testid="publish-confirm"]` | Confirm publish. |
| `publish.diffTab` | `[data-testid="publish-diff-tab"]` | Open the publish diff. |
| `publish.diff` | `[data-testid="publish-diff"]` | Publish diff body. |
| `publish.history` | `[data-testid="publish-history"]` | Version history panel. |
| `publish.version` | `[data-testid="publish-version"]` | One published version. |
| `notification.create` | `[data-testid="notification-create-plan"]` | Create a notification plan. |
| `notification.name` | `[data-testid="notification-plan-name"]` | Plan name field. |
| `notification.saveDraft` | `[data-testid="notification-save-draft"]` | Save the plan as a draft. Never the send control. |
| `notification.addItem` | `[data-testid="notification-add-item"]` | Add an item to the draft plan. |
| `notification.itemTitle` | `[data-testid="notification-item-title"]` | Notification item title. |
| `notification.itemSave` | `[data-testid="notification-item-save"]` | Save the item onto the draft. |
| `notification.send` | `[data-testid="notification-send"]` | Send control. The suite never clicks this. |
| `notification.status` | `[data-testid="notification-plan-status"]` | Plan status. Must stay Draft. |
| `notification.logs` | `[data-testid="notification-logs"]` | Open notification logs. |
| `notification.logPanel` | `[data-testid="notification-log-panel"]` | Notification log panel. |
| `notification.search` | `[data-testid="notification-search"]` | Notification plan search. |
| `notification.row` | `[data-testid="notification-row"]` | Notification plan row. |
| `notification.empty` | `[data-testid="notification-empty"]` | Empty notification search state. |
| `notification.deleteDraft` | `[data-testid="notification-delete-draft"]` | Delete a draft plan during cleanup. |
| `media.search` | `[data-testid="media-search"]` | Media library search. |
| `media.results` | `[data-testid="media-search-results"]` | Media search results region. |
| `media.status` | `[data-testid="media-search-status"]` | Media search status, including a count. |
| `sim.activitySearch` | `[data-testid="sim-activity-search"]` | Search Studio for a simulation activity. |
| `sim.open` | `[data-testid="sim-activity-open"]` | Open the simulation on the Studio side. |
| `sim.studioPanel` | `[data-testid="sim-studio-panel"]` | Studio-side panel. Not the participant sim. |
| `sim.note` | `[data-testid="sim-studio-note"]` | Studio field used as a persistence probe. |
| `sim.save` | `[data-testid="sim-studio-save"]` | Save Studio-side simulation fields. |
| `sim.push` | `[data-testid="sim-screen-push"]` | Push the current screen to the participant. |
| `sim.pushAck` | `[data-testid="sim-screen-push-success"]` | Acknowledgement that the screen was pushed. |
| `sim.export` | `[data-testid="sim-data-export"]` | Export simulation data from Studio. |
| `sim.dashboardValue` | `[data-testid="sim-dashboard-value"]` | Studio dashboard value fed by the simulation. |
| `archive.confirm` | `[data-testid="archive-confirm"]` | Confirm archive or delete of labelled data. |

### Guessed routes

| Path | Assumed screen |
| --- | --- |
| `/login` | Login form. |
| `/chooser` | App chooser. Login may also render the chooser without this path. |
| `/dashboard` | Role home. |
| `/journeys` | Journey list and the editor entry. Also where Studio simulation search is assumed to live. |
| `/cohorts` | Cohort list and the Archived tab. |
| `/users` | User management. |
| `/communication` | Communication. |
| `/media` | Media Manager. |
| `/notifications` | Notification plans and logs. |
| `/blueprints` | Blueprint section opened from the sidebar. Journey rules themselves are opened from the journey editor. |
