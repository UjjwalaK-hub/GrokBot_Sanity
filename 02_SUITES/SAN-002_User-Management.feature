# Source: owner brief (sanity: User Management — list, search, open a user).
# The list, search field, and row are not confirmed. The search text is QA_USER_SEARCH.

@SAN-002 @prod-safe @sanity @P2
Feature: @sanity SAN-002 User Management

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    When I sign in as the "admin" role

  @S2 @admin
  Scenario: UNVERIFIED - needs confirmation — user management lists users
    Then user management should list users

  @S2 @admin
  Scenario: UNVERIFIED - needs confirmation — user management search
    When I search user management
    Then user management should list users

  @S2 @admin
  Scenario: UNVERIFIED - needs confirmation — open a user
    When I open a user from user management
    Then user management should list users
