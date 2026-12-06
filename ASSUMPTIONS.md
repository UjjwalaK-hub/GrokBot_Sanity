# Assumptions

Nothing in this suite has been executed against the live BTS Studio app.

## Confirmed by the owner

- Pre-prod login URL: `https://admintest.bts-studio.com/login`
- Sign-in can be Microsoft SSO or email/password. Pre-prod labels confirmed on 2026-12-06 are in the next section. Production labels are not confirmed.
- Roles are Admin and Facilitator. One pre-prod test account can open both apps. When `QA_PREPROD_FACILITATOR_USER` and `QA_PREPROD_FACILITATOR_PASSWORD` are both unset, the Facilitator role uses the Admin env vars and the run logs that fallback without printing values. Prod does not fall back.
- The production URL is not known. Production stays read-only until it is configured.
- Records this suite creates are named `AUTO_SMOKE_<timestamp>`.
- A later `@orchestration` tag would use `AUTO_ORCH_<timestamp>`. That tag is not a suite yet.
- Smoke is the short fail-fast set (about 5 minutes). Sanity is the broader set (about 10 minutes).
- `DRY_RUN` and `READ_ONLY` disable create and publish and override the YAML.
- Production writes, if explicitly enabled, may target only a designated test client and cohort.
- Notifications are never sent to real users.
- Out of scope: accessibility, performance and load, and the sim's own UI or scoring.

## Confirmed on pre-prod 2026-12-06

Confirmed on `https://admintest.bts-studio.com`. These values were recorded from that check. This suite was not executed against the live app while they were filled in.

- Login heading: "Sign in to your account"
- Email textbox label: "Email address"
- Password textbox label: "Password"
- Button: "Sign in"
- Button: "Sign in with Microsoft"
- Email/password sign-in works for the test account and does not ask for MFA. Pre-prod `auth.method` is `email_password`.
- After submit, the URL stays on `/login` and the app chooser is shown.
- App chooser heading: "Choose your app"
- App chooser text: "You have access to more than one experience. Pick where you want to go."
- App chooser buttons: "Admin portal", "Facilitator app", "Dashboard app"
- Admin chooses "Admin portal". Facilitator chooses "Facilitator app".
- After "Admin portal", the landing URL is `https://admintest.bts-studio.com/` (path `/`). Wait for the signed-in marker. The chooser may stay visible for a moment. Do not sleep.
- Signed-in marker: button "User menu" (top-right banner, shows initials)
- Also on the admin home: button "Notifications", button "Open apps", heading "Clients", button "New client", list "Recent activity"
- Sign out: open button "User menu", then button "Sign out"
- Admin home has no left sidebar.
- Banner link "Facilitator" goes to `/open-facilitator`
- Card "Administration", subtitle "Manage users & settings", shortcuts "Admin", "Users", "Profile", "Agent Garden". Where those shortcuts land is not confirmed.
- Card "Library", subtitle "Create & curate shared assets", goes to `/media`. The page content is not confirmed.
- Card "Facilitator", subtitle "Manage live sessions", goes to `/open-facilitator`. The page content is not confirmed.
- The route after choosing "Facilitator app" is not confirmed.

## How unconfirmed UI is handled

A step that needs a label, menu item, route, or field the owner has not confirmed does not guess. It stops as **BLOCKED** and reports the placeholder. The Playwright result for that step is skipped, so a missing label is not a product failure and does not mark the build UNSTABLE.

Scenarios whose controls are unconfirmed are titled `UNVERIFIED - needs confirmation`. Each of those scenarios cites the owner brief in the feature file as the source of the outcome.

The application-load scenario is not unverified. It opens only the confirmed login URL and checks console errors and application-host 5xx responses. Which calls count as the "key calls" is still an open item: until that list exists, every 5xx from the application host fails the check. No API path is invented.

Session expiry is not simulated by deleting cookies. The step waits until the owner confirms how a session expires.

## Open Items

Replace each placeholder with a confirmed role, test id, or label before the step can pass. Config lines are values the owner sets; they are not UI labels.

- `TODO_CONFIRM_LOCATOR: landing route after the Facilitator app chooser selection`
- `TODO_CONFIRM_LOCATOR: page content after the Library card (/media)`
- `TODO_CONFIRM_LOCATOR: page content after the Facilitator home link (/open-facilitator)`
- `TODO_CONFIRM_LOCATOR: page content after an Administration shortcut (Admin, Users, Profile, or Agent Garden)`
- `TODO_CONFIRM_LOCATOR: how a session expires`
- `TODO_CONFIRM_LOCATOR: message shown for an invalid password`
- `TODO_CONFIRM_LOCATOR: admin-only area used for the role check`
- `TODO_CONFIRM_LOCATOR: user management list`
- `TODO_CONFIRM_LOCATOR: user management search field`
- `TODO_CONFIRM_LOCATOR: a user row in user management`
- `TODO_CONFIRM_LOCATOR: cohort list`
- `TODO_CONFIRM_LOCATOR: archived cohorts tab`
- `TODO_CONFIRM_LOCATOR: control that creates a journey`
- `TODO_CONFIRM_LOCATOR: journey name field`
- `TODO_CONFIRM_LOCATOR: control that adds a journey stage`
- `TODO_CONFIRM_LOCATOR: control that adds a journey node or content`
- `TODO_CONFIRM_LOCATOR: control that saves a journey draft`
- `TODO_CONFIRM_LOCATOR: control that reorders journey content`
- `TODO_CONFIRM_LOCATOR: OR-logic control on the journey blueprint (V1 must not show one)`
- `TODO_CONFIRM_LOCATOR: Hide/Show action on the journey blueprint (V1 must not show one)`
- `TODO_CONFIRM_LOCATOR: static dates on the journey blueprint (V1 must not show them)`
- `TODO_CONFIRM_LOCATOR: cohort blueprint override control`
- `TODO_CONFIRM_LOCATOR: control that creates a cohort`
- `TODO_CONFIRM_LOCATOR: cohort name field`
- `TODO_CONFIRM_LOCATOR: control that adds a cohort member`
- `TODO_CONFIRM_LOCATOR: control that assigns a journey to a cohort`
- `TODO_CONFIRM_LOCATOR: control that publishes a journey`
- `TODO_CONFIRM_LOCATOR: publish diff view`
- `TODO_CONFIRM_LOCATOR: version history entry for a publish`
- `TODO_CONFIRM_LOCATOR: control that creates a notification plan or item`
- `TODO_CONFIRM_LOCATOR: notification log view`
- `TODO_CONFIRM_LOCATOR: media library`
- `TODO_CONFIRM_LOCATOR: media library search field`
- `TODO_CONFIRM_LOCATOR: Studio-side surface of a Lovable-built sim`
- `TODO_CONFIRM_LOCATOR: Studio-side sim field whose value should persist`
- `TODO_CONFIRM_LOCATOR: Studio control that pushes the current screen to the participant`
- `TODO_CONFIRM_LOCATOR: Studio control that exports sim data`
- `TODO_CONFIRM_LOCATOR: Studio dashboard values fed by the sim`
- `TODO_CONFIRM_LOCATOR: URL path fragment that identifies the designated prod test client`
- `TODO_CONFIRM_LOCATOR: control that archives or deletes a record named with the data prefix`
- `TODO_CONFIRM_LOCATOR: which network calls are the key calls for the smoke health check`
- `TODO_CONFIRM_LOCATOR: prod login path`
- `TODO_CONFIRM_CONFIG: QA_USER_SEARCH (text used to search user management)`
- `TODO_CONFIRM_CONFIG: QA_MEDIA_SEARCH (text used to search the media library)`
- `TODO_CONFIRM_CONFIG: QA_PREPROD_TEST_MEMBER_EMAIL (mailbox for the cohort member; never a real user)`
- `TODO_CONFIRM_CONFIG: QA_PROD_TEST_CLIENT (designated prod test client; required before any prod write)`
- `TODO_CONFIRM_CONFIG: QA_PROD_TEST_COHORT (designated prod test cohort; required before any prod write)`

## Interim checks

- Console errors are Playwright `console` events of type `error`, plus page errors.
- 5xx checks use the application host from the ENV base URL. Third-party hosts are not called key calls.
- Created names look like `AUTO_SMOKE_20261205T154700123Z`. Teardown archives or deletes those names, and older `AUTO_SMOKE_` / `AUTO_ORCH_` names, once the archive control is confirmed. Until then teardown still runs and reports the placeholder.
- A scenario that passes on the single retry is **FLAKY** in the summary, the JSON result, the run log, and the Playwright annotation.
- A smoke scenario that fails stops the rest of the run. The summary opens with `STUDIO PRE-PROD: UNSTABLE (N critical failures)` (or `PROD`).
