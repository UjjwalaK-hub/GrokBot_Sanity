# TODO(user): confirm Sign out lives in the user menu.
# Clearing cookies is the session-expiry check we can do without waiting for the real idle timeout.

@SMK-005 @smoke @prod-safe @P1
Feature: SMK-005 Logout and session expiry
  Sign-out and a cleared session both return to the login card.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in

  Scenario: Sign out returns to the login card
    When I open the user menu
    And I click "Sign out"
    Then I should see the card "BTS Studio Admin"
    And I should not see the signed-in marker

  Scenario: A cleared session cannot open the home page
    When I clear the session cookies
    Then opening the home page again should show the login page
