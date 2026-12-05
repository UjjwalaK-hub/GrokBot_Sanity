# Source: owner brief (sanity: publish pipeline — publish, view the diff, version shows in history).
# Publish, diff, and history controls are not confirmed.

@SAN-007 @preprod @writes-data @sanity @P1
Feature: @sanity SAN-007 Publish pipeline

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    When I sign in as the "admin" role

  @S1 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — publish, diff, and version history
    When I create a journey named with the run data prefix
    And I publish the journey
    Then the publish diff should be visible
    And the published version should show in history
