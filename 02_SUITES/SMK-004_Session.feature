# Source: owner brief (smoke: logout and session expiry).
# Sign-out was confirmed on pre-prod 2026-12-06: open "User menu", then "Sign out".
# How a session expires is still TODO_CONFIRM_LOCATOR, so these scenarios stay unverified.

@SMK-004 @prod-safe @smoke @P1
Feature: @smoke SMK-004 Sign-out and session expiry

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment

  @S1 @admin
  Scenario: UNVERIFIED - needs confirmation — sign-out ends the session
    When I sign in as the "admin" role
    And I sign out
    Then an expired session should return to the login URL

  @S1 @admin
  Scenario: UNVERIFIED - needs confirmation — an expired session returns to the login URL
    When I sign in as the "admin" role
    Then an expired session should return to the login URL
