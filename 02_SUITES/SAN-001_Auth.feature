# Source: owner brief (sanity: auth — valid, invalid, role-based access).
# Valid Admin sign-in controls were confirmed on pre-prod 2026-12-06.
# The invalid-password message and the admin-only area are still TODO_CONFIRM_LOCATOR.

@SAN-001 @prod-safe @sanity @P1
Feature: @sanity SAN-001 Authentication

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment

  @S1 @admin
  Scenario: valid Admin sign-in
    When I sign in as the "admin" role
    Then the app chooser should route the "admin" role correctly

  @S1 @admin
  Scenario: UNVERIFIED - needs confirmation — an invalid password is rejected
    When I sign in as the "admin" role with an invalid password
    Then the sign-in should be rejected

  @S1 @admin @facilitator
  Scenario: UNVERIFIED - needs confirmation — role-based access
    When I sign in as the "admin" role
    Then the "admin" role should reach an admin-only area
    When I sign in as the "facilitator" role
    Then the "facilitator" role should be refused an admin-only area
