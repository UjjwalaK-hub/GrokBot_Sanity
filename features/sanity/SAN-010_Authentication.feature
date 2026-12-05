# Sanity: valid login, invalid login, and a role boundary.
# The invalid password is a fixed dummy, not a credential.
# TODO(user): confirm facilitators cannot see "User management".

@SAN-010 @sanity @prod-safe @P1
Feature: SAN-010 Authentication
  Valid credentials enter Studio. A wrong password does not. Facilitator is not an admin.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment

  Scenario: Admin valid login reaches the dashboard
    Given I am on the login page
    When I sign in as "admin"
    And I choose the "Studio" app
    Then I should see the page heading "Dashboard"
    And there should be no failed network calls with status 401 or 403

  Scenario: Invalid password shows an error and stays signed out
    Given I am on the login page
    When I sign in as "admin" with an invalid password
    Then I should see an invalid login error
    And I should see the card "BTS Studio Admin"

  Scenario: Facilitator does not see admin user management
    Given I am on the login page
    When I sign in as "facilitator"
    And I choose the "Studio" app
    Then I should not see the sidebar item "User management"
