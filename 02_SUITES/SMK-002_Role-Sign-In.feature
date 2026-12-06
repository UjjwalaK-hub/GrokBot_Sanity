# Source: owner brief (smoke: Admin and Facilitator login, with the app chooser routing correctly).
# Confirmed on pre-prod 2026-12-06: Admin chooses "Admin portal" and lands on /.
# The Facilitator app landing route is still TODO_CONFIRM_LOCATOR.

@SMK-002 @prod-safe @smoke @P1
Feature: @smoke SMK-002 Role sign-in and app chooser

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment

  @S1 @admin
  Scenario: Admin sign-in routes through the app chooser
    When I sign in as the "admin" role
    Then the app chooser should route the "admin" role correctly

  @S1 @facilitator
  Scenario: UNVERIFIED - needs confirmation — Facilitator sign-in routes through the app chooser
    When I sign in as the "facilitator" role
    Then the app chooser should route the "facilitator" role correctly
