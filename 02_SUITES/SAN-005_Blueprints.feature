# Source: owner brief (sanity: Journey Blueprint rules and Cohort Blueprint overrides).
# V1 has no OR logic, no Hide/Show action, and no static dates at journey blueprint level.
# Those controls are asserted absent once their locators are confirmed. They are not confirmed yet.

@SAN-005 @preprod @writes-data @sanity @P2
Feature: @sanity SAN-005 Blueprint rules

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    When I sign in as the "admin" role

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — journey blueprint has no OR logic
    When I create a journey named with the run data prefix
    Then the journey blueprint should not offer OR logic

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — journey blueprint has no Hide or Show action
    When I create a journey named with the run data prefix
    Then the journey blueprint should not offer a Hide or Show action

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — journey blueprint has no static dates
    When I create a journey named with the run data prefix
    Then the journey blueprint should not offer static dates

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — a cohort blueprint override is available
    When I create a cohort named with the run data prefix
    Then a cohort blueprint override should be available
