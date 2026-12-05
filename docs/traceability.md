# Traceability

Requirement ids belong to this suite. Replace them with product backlog ids when those are confirmed. The scenario title is the stable link to the feature file.

| ID | Suite | Module | Scenario | Requirement | Mutates | Prod note |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-SMK-01 | smoke | Shell | The studio shell loads without console or server errors | The app loads, and key calls on the Studio origin do not return 5xx or console errors. | no | Read-only. |
| REQ-SMK-02 | smoke | Auth | Admin login reaches the app chooser and admin home | Admin can sign in, see the chooser, and open Experience Cloud. | no | Uses the Admin account only. |
| REQ-SMK-03 | smoke | Auth | Facilitator login reaches the app chooser and facilitator home | Facilitator can sign in, see the chooser, and open Experience Cloud. | no | Uses the Facilitator account only. |
| REQ-SMK-04 | smoke | Dashboard | Admin dashboard cards render | Admin home cards render a value. | no | Read-only. |
| REQ-SMK-05 | smoke | Dashboard | Facilitator dashboard cards render | Facilitator home cards render a value. | no | Read-only. |
| REQ-SMK-06 | smoke | Navigation | Main sidebar item opens without an error | Each main sidebar item, including Communication and Media Manager, opens without a fatal error or 5xx. | no | Does not open a learner record. |
| REQ-SMK-07 | smoke | Session | Logout ends the session | Logout returns to login, and a protected page redirects there. | no | Clears only this browser context. |
| REQ-SMK-08 | smoke | Session | An expired session returns to login | Clearing the session sends the next protected navigation to login. | no | Simulated expiry, not a wall-clock timeout. |
| REQ-SAN-01 | sanity | Auth | Valid admin login reaches the admin home | A valid Admin password reaches the admin home. | no | Same path as smoke, owned by sanity so the suite can run alone. |
| REQ-SAN-02 | sanity | Auth | Invalid credentials show a login error | An unknown email shows an error and stays on login. | no | Uses auto.smoke.invalid@example.com so the real Admin is not locked. |
| REQ-SAN-03 | sanity | Auth | A facilitator cannot open user management | Facilitator is denied user management and sees no user rows. | no | Direct navigation. |
| REQ-SAN-04 | sanity | Users | Admin can search and open a user | Admin can search their own account inside the test client and open it. | no | Stays in TEST_CLIENT_NAME. |
| REQ-SAN-05 | sanity | Cohorts | Cohort list includes the Archived tab | The Archived tab selects and its panel renders. | no | Stays in TEST_CLIENT_NAME. An empty archive is a pass. |
| REQ-SAN-06 | sanity | Cohorts | Admin can create a cohort, add a synthetic member, and assign a journey | Create a labelled cohort, add a synthetic member without an invite, and assign a labelled journey. | yes | Test client only. Member address is auto.smoke.<timestamp>@example.com. |
| REQ-SAN-07 | sanity | Journey editor | Admin can draft a journey, add a stage and content, and reorder nodes | Create a draft, add a stage and two nodes, save, and reorder. | yes | Name starts with AUTO_SMOKE_. Archived afterwards. |
| REQ-SAN-08 | sanity | Journey blueprint | Journey blueprint accepts a basic unlock rule and hides unsupported V1 controls | A single equals/unlock rule can be saved. OR, Hide/Show, and static date are absent. | yes | Rule values are cohort_language / equals / en / unlock_stage. |
| REQ-SAN-09 | sanity | Cohort blueprint | Cohort blueprint can override the basic unlock rule | A cohort override value can be saved. | yes | Override value is fr. |
| REQ-SAN-10 | sanity | Publish | Publishing a labelled journey shows a diff and a history version | Publish shows a diff containing the journey name and a version row. | yes | Publishes only the labelled journey in the test client. |
| REQ-SAN-11 | sanity | Notifications | A notification plan can be drafted and its logs opened without sending | A draft plan and item stay in Draft, and the log panel opens. | yes | The send control is never clicked, on any environment. |
| REQ-SAN-12 | sanity | Media | Media library search returns a results region | Search renders a results region and a numeric status. | no | Test client. Empty count is a pass. |
| REQ-SAN-13 | sanity | Simulations | Studio simulation notes persist after a refresh | A Studio-side note survives reload. | yes | Does not open the participant sim. |
| REQ-SAN-14 | sanity | Simulations | Studio simulation notes persist after logout and login | The same note survives a new Admin session. | yes | Studio panel only. |
| REQ-SAN-15 | sanity | Simulations | Studio can push the current screen to the participant | Studio push shows an acknowledgement. | yes | Can move a participant who is in the test client sim. Not reversible. |
| REQ-SAN-16 | sanity | Simulations | Studio can export simulation data | Studio export downloads a csv, json, or xlsx file. | no | Studio side only. |
| REQ-SAN-17 | sanity | Simulations | Studio dashboard shows a simulation value | The Studio dashboard widget shows a non-empty value. | no | Not the sim's own scoring screen. |

Pass/fail rows for a run live in [results-template.md](results-template.md). Copy one row per execution.
