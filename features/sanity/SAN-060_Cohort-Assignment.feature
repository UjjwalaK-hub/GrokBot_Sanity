# Create a cohort, add AUTO_SMOKE_ members, assign the smoke journey.
# Never invite or email real people. READ_ONLY skips this feature.
# TODO(user): confirm cohort fields and the Assign journey control.

@SAN-060 @sanity @writes-data @test-data @P2
Feature: SAN-060 Cohort assignment
  A cohort can be created, given test members, and assigned a journey.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in
    And a journey named "AUTO_SMOKE_{timestamp}_assigned" exists
    And I am on the "Cohorts" page

  Scenario: Create a cohort and assign the journey
    When I click "Create Cohort"
    And I fill "Cohort name" with "AUTO_SMOKE_{timestamp}_cohort"
    And I select "AUTO_SMOKE_{timestamp}_assigned" in "Journey"
    And I click "Save"
    Then I should see the cohort "AUTO_SMOKE_{timestamp}_cohort" in the cohorts list
    When I open the cohort "AUTO_SMOKE_{timestamp}_cohort"
    And I open the "Participants" tab
    And I add the participants:
      | email                                      |
      | auto_smoke_{timestamp}_learner1@bts.com    |
      | auto_smoke_{timestamp}_learner2@bts.com    |
    And I click "Save"
    Then the cohort should show 2 participants
    When I assign the journey "AUTO_SMOKE_{timestamp}_assigned" to the cohort "AUTO_SMOKE_{timestamp}_cohort"
    Then I should see a success message
    And there should be no failed network calls with status 5xx

  Scenario: Delete the smoke cohort and journey
    When I delete the cohort "AUTO_SMOKE_{timestamp}_cohort"
    And I confirm the deletion
    Then I should not see the cohort "AUTO_SMOKE_{timestamp}_cohort" in the cohorts list
    When I delete the journey "AUTO_SMOKE_{timestamp}_assigned" if it exists
    Then I should not see the journey "AUTO_SMOKE_{timestamp}_assigned" in the journeys list
