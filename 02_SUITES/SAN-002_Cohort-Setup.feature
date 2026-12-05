# Suite:    SAN-002  Cohort Setup
# Mode:     writes-data. Allowed envs: preprod ONLY (QA-GUARDS G2 blocks prod)
# Registry: 03_ORCHESTRATOR/SUITE-REGISTRY.yaml -> id SAN-002 (depends_on SAN-001)
# DATA:     prefix "QA_AUTO_" + {run_id} on every record (QA-GUARDS G7).
#           Participants must be QA test users only. Never invite or email
#           real people (G6 also bans "send/invite" unless on preprod with QA data).
# NOTE:     cohort screens are assumptions marked # TODO; confirm them.

@SAN-002 @preprod @writes-data @P2
Feature: SAN-002 Cohort Setup
  As a BTS Studio admin
  I want to set up a cohort linked to a journey and add participants
  So that a programme can be delivered to a group of learners

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in
    # Creates its own journey if SAN-001 didn't leave one
    And a journey named "QA_AUTO_SAN-002_{run_id}_journey" exists
    # TODO(user): confirm the nav label for cohorts
    And I am on the "Cohorts" page

  Scenario: Cohorts list loads
    Then I should see the page heading "Cohorts"
    And I should see the button "Create Cohort"
    And there should be no failed network calls with status 5xx

  Scenario: Create a cohort linked to a journey
    # TODO(user): confirm cohort fields (name, journey, start/end date, timezone)
    When I click "Create Cohort"
    And I fill "Cohort name" with "QA_AUTO_SAN-002_{run_id}_cohort"
    And I select "QA_AUTO_SAN-002_{run_id}_journey" in "Journey"
    And I fill "Start date" with a date 7 days from today
    And I click "Save"
    Then I should see a success message
    And I should see the cohort "QA_AUTO_SAN-002_{run_id}_cohort" in the cohorts list

  Scenario: Add QA test participants to the cohort
    Given a cohort named "QA_AUTO_SAN-002_{run_id}_cohort" exists
    When I open the cohort "QA_AUTO_SAN-002_{run_id}_cohort"
    And I open the "Participants" tab
    # TODO(user): provide QA test participant emails (must be test mailboxes); no real users
    And I add the participants:
      | email                       |
      | qa_auto_learner1@bts.com    |
      | qa_auto_learner2@bts.com    |
    And I click "Save"
    Then the cohort should show 2 participants
    # Do NOT click "Send invites" / "Notify": out of scope for sanity (QA-GUARDS G6 keyword list)

  Scenario: Cohort end date cannot be before start date
    When I click "Create Cohort"
    And I fill "Cohort name" with "QA_AUTO_SAN-002_{run_id}_baddates"
    And I fill "Start date" with a date 7 days from today
    And I fill "End date" with a date 1 days from today
    And I click "Save"
    # TODO(user): confirm validation text
    Then I should see the validation message "End date must be after start date"
    But I should not see the cohort "QA_AUTO_SAN-002_{run_id}_baddates" in the cohorts list

  Scenario: Delete the QA cohort and its journey (cleanup)
    Given a cohort named "QA_AUTO_SAN-002_{run_id}_cohort" exists
    When I delete the cohort "QA_AUTO_SAN-002_{run_id}_cohort"
    And I confirm the deletion
    Then I should not see the cohort "QA_AUTO_SAN-002_{run_id}_cohort" in the cohorts list
    And I delete the journey "QA_AUTO_SAN-002_{run_id}_journey" if it exists
