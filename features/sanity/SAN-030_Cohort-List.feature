# Read-only. TODO(user): confirm the Archived tab label.

@SAN-030 @sanity @prod-safe @P2
Feature: SAN-030 Cohort list
  The cohort list and its Archived tab open without errors.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in
    And I am on the "Cohorts" page

  Scenario: Active and archived cohort tabs load
    Then I should see the page heading "Cohorts"
    When I open the "Archived" tab
    Then the results list should finish loading within 10 seconds
    And there should be no error banner on the page
    And there should be no failed network calls with status 5xx
