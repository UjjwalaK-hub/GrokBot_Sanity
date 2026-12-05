# Traceability

Each scenario maps to a module and the requirement in the smoke/sanity spec. The results template is `reports/RESULTS-TEMPLATE.md`. A real run writes the filled verdict to `04_RESULTS/evidence/<run_id>/summary.txt`.

| Suite | Scenario | Module | Requirement | Mode |
|---|---|---|---|---|
| SMK-001 | Login page loads without console errors or 5xx | Shell / login | Smoke 1. Application loads | read-only |
| SMK-002 | admin signs in and Studio is chosen | Auth / app chooser | Smoke 2. Admin login | read-only |
| SMK-002 | facilitator signs in and Studio is chosen | Auth / app chooser | Smoke 2. Facilitator login | read-only |
| SMK-003 | Dashboard cards render | Dashboard | Smoke 3. Dashboard loads | read-only |
| SMK-004 | Sidebar item opens (8 rows) | Navigation | Smoke 4. Sidebar, including Communication and Media Manager | read-only |
| SMK-005 | Sign out returns to the login card | Session | Smoke 5. Logout | read-only |
| SMK-005 | A cleared session cannot open the home page | Session | Smoke 5. Session expiry | read-only |
| SAN-010 | Admin valid login reaches the dashboard | Auth | Sanity 1. Valid login | read-only |
| SAN-010 | Invalid password shows an error | Auth | Sanity 1. Invalid login | read-only |
| SAN-010 | Facilitator does not see admin user management | Auth | Sanity 1. Role-based access | read-only |
| SAN-020 | User list loads and the first user opens | Users | Sanity 2. List, search, open a user | read-only |
| SAN-030 | Active and archived cohort tabs load | Cohorts | Sanity 2. Cohort list including Archived | read-only |
| SAN-040 | Create a draft journey with a stage and a node | Journey editor | Sanity 3. Create, stage, node, save draft, reorder | test data |
| SAN-040 | Empty journey name is rejected | Journey editor | Sanity 3. Validation | test data |
| SAN-040 | Delete the smoke journey | Journey editor | Cleanup | test data |
| SAN-050 | Journey blueprint accepts one basic rule | Blueprint | Sanity 4. View and apply a basic rule; no OR, Hide/Show, or static date | test data |
| SAN-050 | Cohort blueprint override | Blueprint | Sanity 4. Cohort blueprint override | test data |
| SAN-060 | Create a cohort and assign the journey | Cohorts | Sanity 5. Create cohort, add member, assign journey | test data |
| SAN-070 | Publish shows a diff and a history version | Publish | Sanity 6. Publish, diff, version history | test data |
| SAN-080 | Create a plan and view logs without sending | Notifications | Sanity 7. Create plan/item, view logs, do not send | test data |
| SAN-090 | Media library search loads | Media | Sanity 8. Open library, search | read-only |
| SAN-100 | Studio sim data survives refresh | Studio sims | Sanity 9. Persist, screen push, export, dashboard values. Not the sim UI | test data |

Out of scope: accessibility, performance/load, and the third-party sim's own UI or scoring.
