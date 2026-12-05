# V1: no OR logic, no Hide/Show action, no static date at journey blueprint level.
# TODO(user): confirm blueprint screen names. Cohort override is a separate view.
# Writes only AUTO_SMOKE_ rules. READ_ONLY skips this feature.

@SAN-050 @sanity @writes-data @test-data @P2
Feature: SAN-050 Blueprint rules
  View the journey blueprint, apply one basic rule, then a cohort override.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in
    And a journey named "AUTO_SMOKE_{timestamp}_blueprint" exists

  Scenario: Journey blueprint accepts one basic rule and hides V1 exclusions
    When I open the journey "AUTO_SMOKE_{timestamp}_blueprint"
    And I view the journey blueprint
    Then I should not see OR logic on the journey blueprint
    And I should not see a Hide or Show action on the journey blueprint
    When I apply a basic blueprint rule named "AUTO_SMOKE_{timestamp}_rule"
    Then I should see a success message

  Scenario: Cohort blueprint override applies inside the designated cohort
    When I view the cohort blueprint
    And I apply a cohort blueprint override named "AUTO_SMOKE_{timestamp}_override"
    Then I should see a success message

  Scenario: Delete the blueprint journey
    When I delete the journey "AUTO_SMOKE_{timestamp}_blueprint" if it exists
    Then I should not see the journey "AUTO_SMOKE_{timestamp}_blueprint" in the journeys list
