@sanity @admin @mutates
Feature: Journey editor

  # REQ-SAN-07
  Scenario: Admin can draft a journey, add a stage and content, and reorder nodes
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I create a journey named with the auto prefix
    And I add a stage named "Stage A"
    And I add a content node named "Node A"
    And I add a content node named "Node B"
    And I save the journey draft
    And I reorder the content nodes
    Then the journey draft shows the updated node order
