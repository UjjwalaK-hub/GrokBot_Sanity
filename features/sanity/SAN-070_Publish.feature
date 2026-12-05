# TODO(user): confirm Publish, the diff view, and version history.
# Publishes only an AUTO_SMOKE_ journey. READ_ONLY skips this feature.

@SAN-070 @sanity @writes-data @test-data @P3
Feature: SAN-070 Publish pipeline
  Publishing a smoke journey shows a diff and a history version.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in
    And a journey named "AUTO_SMOKE_{timestamp}_publish" exists

  Scenario: Publish shows a diff and a history version
    When I open the journey "AUTO_SMOKE_{timestamp}_publish"
    And I publish the journey "AUTO_SMOKE_{timestamp}_publish"
    Then I should see the publish diff
    And I should see a version in the publish history
    And there should be no failed network calls with status 5xx

  Scenario: Delete the published smoke journey
    When I delete the journey "AUTO_SMOKE_{timestamp}_publish" if it exists
    Then I should not see the journey "AUTO_SMOKE_{timestamp}_publish" in the journeys list
