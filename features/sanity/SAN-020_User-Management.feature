# Read-only admin check. TODO(user): confirm the Users page search field and row role.
# We open the first row so this does not depend on a real learner name.

@SAN-020 @sanity @prod-safe @P2
Feature: SAN-020 User management
  An admin can list users, search, and open a user without changing data.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in
    And I am on the "Users" page

  Scenario: User list loads and the first user opens
    Then I should see the page heading "Users"
    When I search the user list for "a"
    Then the results list should finish loading within 10 seconds
    When I open the first user in the list
    Then the main content should finish loading within 10 seconds
    And there should be no failed network calls with status 5xx
