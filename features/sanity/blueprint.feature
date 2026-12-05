@sanity @admin @mutates
Feature: Blueprint rules

  # REQ-SAN-08
  Scenario: Journey blueprint accepts a basic unlock rule and hides unsupported V1 controls
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I create a journey named with the auto prefix
    And I open journey blueprint rules
    Then OR logic is not available
    And Hide and Show actions are not available
    And a static date rule is not available at journey blueprint level
    When I apply a basic unlock rule
    Then the basic unlock rule is saved

  # REQ-SAN-09
  Scenario: Cohort blueprint can override the basic unlock rule
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I create a journey named with the auto prefix
    And I create a cohort named with the auto prefix
    And I open cohort blueprint overrides
    And I apply a cohort override for the unlock rule
    Then the cohort override is saved
