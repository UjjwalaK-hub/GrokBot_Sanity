@sanity @admin
Feature: Cohorts

  # REQ-SAN-05
  Scenario: Cohort list includes the Archived tab
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I open the cohort list
    And I open the Archived cohorts tab
    Then the archived cohort tab is selected

  # REQ-SAN-06
  @mutates
  Scenario: Admin can create a cohort, add a synthetic member, and assign a journey
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I create a journey named with the auto prefix
    And I create a cohort named with the auto prefix
    And I add a synthetic member without sending an invite
    And I assign the labelled journey to the cohort
    Then the cohort shows the member and the assigned journey
