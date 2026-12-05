# Writes AUTO_SMOKE_<timestamp> data only. READ_ONLY skips this feature.
# TODO(user): confirm Create Journey, stage, node, Save draft, and reorder controls.
# V1 does not assert OR logic here; that lives on the blueprint feature.

@SAN-040 @sanity @writes-data @test-data @P2
Feature: SAN-040 Journey editor
  Create a journey, add a stage and a node, save a draft, and reorder.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in
    And I am on the "Journeys" page

  Scenario: Create a draft journey with a stage and a node
    When I click "Create Journey"
    And I fill "Journey name" with "AUTO_SMOKE_{timestamp}_journey"
    And I add a stage named "AUTO_SMOKE_{timestamp}_stage"
    And I add a content node named "AUTO_SMOKE_{timestamp}_node"
    And I save the journey draft
    Then I should see a success message
    And I should see the journey "AUTO_SMOKE_{timestamp}_journey" in the journeys list
    When I open the journey "AUTO_SMOKE_{timestamp}_journey"
    And I reorder the stages
    Then I should see a success message
    And there should be no failed network calls with status 5xx

  Scenario: Empty journey name is rejected
    When I click "Create Journey"
    And I leave "Journey name" empty
    And I click "Save"
    Then I should see the validation message "Journey name is required"
    But I should not see a success message

  Scenario: Delete the smoke journey
    When I delete the journey "AUTO_SMOKE_{timestamp}_journey" if it exists
    Then I should not see the journey "AUTO_SMOKE_{timestamp}_journey" in the journeys list
