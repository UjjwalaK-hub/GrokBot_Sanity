# Suite:    PRD-001  Platform Health
# Mode:     read-only (prod-safe). Allowed envs: preprod, prod
# Registry: 03_ORCHESTRATOR/SUITE-REGISTRY.yaml -> id PRD-001
# RULE: this file must NEVER contain a step that creates, edits, deletes,
#       submits, publishes, invites or sends anything (QA-GUARDS G2/G6).
#       Only navigation, reading, and sign in/out.
# NOTE: we only know the login page so far. Page names below are
#       assumptions marked # TODO; confirm them against the real app.

@PRD-001 @prod-safe @smoke @P1
Feature: PRD-001 Platform Health
  As a QA engineer
  I want a read-only health check of BTS Studio Admin
  So that I know the platform is up and usable without changing any data

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment

  Scenario: Login page is reachable and renders correctly
    Given I open the base URL with no saved session
    Then the page title should be "BTS Studio Admin"
    And I should see the heading "Sign in to your account"
    And I should see the button "Sign in with Microsoft"
    And I should see an input with placeholder "you@bts.com"
    And I should see the button "Sign in"
    And there should be no console errors
    And there should be no failed network calls with status 5xx

  Scenario: Sign in with Microsoft SSO succeeds
    Given I am on the login page
    When I sign in with Microsoft SSO using the environment test account
    Then I should be redirected back to the application host
    And I should see the signed-in marker
    And there should be no failed network calls with status 401 or 403
    And there should be no failed network calls with status 5xx

  Scenario: Dashboard loads after login
    Given I am signed in
    When I open the home page
    # TODO(user): confirm the landing page is called "Dashboard" and what it shows
    Then I should see the page heading "Dashboard"
    And the main content should finish loading within 10 seconds
    And there should be no console errors
    And there should be no failed network calls with status 5xx

  Scenario Outline: Key navigation page "<page>" loads read-only
    Given I am signed in
    When I open "<page>" from the main navigation
    Then I should see the page heading "<heading>"
    And the main content should finish loading within 10 seconds
    And there should be no error banner on the page
    And there should be no console errors
    And there should be no failed network calls with status 5xx

    # TODO(user): replace with the real main navigation items of BTS Studio Admin.
    #             Read-only pages only: do not list pages that save on open.
    Examples:
      | page     | heading  |
      | Journeys | Journeys |
      | Cohorts  | Cohorts  |
      | Users    | Users    |
      | Reports  | Reports  |
      | Settings | Settings |

  Scenario: Search is read-only and returns without errors
    Given I am signed in
    # TODO(user): confirm a global or list search exists; drop this scenario if not
    And I am on the "Journeys" page
    When I type "QA_AUTO_" into the search field
    Then the results list should finish loading within 10 seconds
    And there should be no failed network calls with status 5xx

  Scenario: Sign out ends the session
    Given I am signed in
    # TODO(user): confirm where the sign-out control lives (user menu / avatar)
    When I open the user menu
    And I click "Sign out"
    Then I should see the heading "Sign in to your account"
    But I should not see the signed-in marker
    And opening the home page again should show the login page
