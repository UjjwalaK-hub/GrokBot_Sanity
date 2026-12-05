# Source: owner brief (sanity: cohort list, including the Archived tab).
# The list and the Archived tab control are not confirmed.

@SAN-003 @prod-safe @sanity @P2
Feature: @sanity SAN-003 Cohort list

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    When I sign in as the "admin" role

  @S2 @admin
  Scenario: UNVERIFIED - needs confirmation — the cohort list is visible
    Then the cohort list should be visible

  @S2 @admin
  Scenario: UNVERIFIED - needs confirmation — the archived cohort tab is visible
    Then the archived cohort tab should be visible
