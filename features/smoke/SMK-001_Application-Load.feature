# Smoke: the login page is up. Known UI: BTS Studio Admin card, Microsoft button,
# Email address (you@bts.com), Password, Sign in.
# Read-only. Safe on prod once the prod URL is real.

@SMK-001 @smoke @prod-safe @P1
Feature: SMK-001 Application loads
  The build is alive when the login page renders and the key calls do not 5xx.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment

  Scenario: Login page loads without console errors or 5xx
    Given I open the login page with no saved session
    Then I should see the card "BTS Studio Admin"
    And I should see the button "Sign in with Microsoft"
    And I should see an input with placeholder "you@bts.com"
    And I should see the password field
    And I should see the button "Sign in"
    And there should be no console errors
    And there should be no failed network calls with status 5xx
