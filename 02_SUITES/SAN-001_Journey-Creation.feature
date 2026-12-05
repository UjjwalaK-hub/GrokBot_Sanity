# Suite:    SAN-001  Journey Creation
# Mode:     writes-data. Allowed envs: preprod ONLY (QA-GUARDS G2 blocks prod)
# Registry: 03_ORCHESTRATOR/SUITE-REGISTRY.yaml -> id SAN-001
# DATA:     every record must use the ENV test_data.prefix "QA_AUTO_" and the
#           run id (QA-GUARDS G7). {run_id} is replaced at run time.
# NOTE:     we don't know the real journey screens yet. Field names, buttons
#           and messages are assumptions marked # TODO; confirm them.

@SAN-001 @preprod @writes-data @smoke @P1
Feature: SAN-001 Journey Creation
  As a BTS Studio admin
  I want to create, view, edit and delete a journey
  So that programme designers can build learning journeys

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in
    # TODO(user): confirm the nav label for journeys
    And I am on the "Journeys" page

  Scenario: Journeys list loads
    Then I should see the page heading "Journeys"
    And I should see the button "Create Journey"
    And there should be no failed network calls with status 5xx

  Scenario: Create a journey with required fields only
    # TODO(user): confirm the create button text and required fields
    When I click "Create Journey"
    And I fill "Journey name" with "QA_AUTO_SAN-001_{run_id}_basic"
    And I click "Save"
    Then I should see a success message
    And I should see the journey "QA_AUTO_SAN-001_{run_id}_basic" in the journeys list
    And there should be no failed network calls with status 5xx

  Scenario: Required field validation blocks an empty journey
    When I click "Create Journey"
    And I leave "Journey name" empty
    And I click "Save"
    # TODO(user): confirm the exact validation text
    Then I should see the validation message "Journey name is required"
    But I should not see a success message

  Scenario Outline: Create a journey with optional details (<variant>)
    When I click "Create Journey"
    And I fill "Journey name" with "QA_AUTO_SAN-001_{run_id}_<variant>"
    # TODO(user): confirm optional fields (description, client, dates)
    And I fill "Description" with "<description>"
    And I click "Save"
    Then I should see the journey "QA_AUTO_SAN-001_{run_id}_<variant>" in the journeys list

    Examples:
      | variant   | description                          |
      | desc      | Automated sanity journey             |
      | unicode   | Journée d'essai – テスト – परीक्षण   |

  Scenario: Open and edit a QA journey
    Given a journey named "QA_AUTO_SAN-001_{run_id}_basic" exists
    When I open the journey "QA_AUTO_SAN-001_{run_id}_basic"
    And I click "Edit"
    And I fill "Journey name" with "QA_AUTO_SAN-001_{run_id}_edited"
    And I click "Save"
    Then I should see the journey "QA_AUTO_SAN-001_{run_id}_edited" in the journeys list
    But I should not see the journey "QA_AUTO_SAN-001_{run_id}_basic" in the journeys list

  Scenario: Delete a QA journey (cleanup)
    Given a journey named "QA_AUTO_SAN-001_{run_id}_edited" exists
    When I delete the journey "QA_AUTO_SAN-001_{run_id}_edited"
    # TODO(user): confirm the delete confirmation dialog wording
    And I confirm the deletion
    Then I should not see the journey "QA_AUTO_SAN-001_{run_id}_edited" in the journeys list
