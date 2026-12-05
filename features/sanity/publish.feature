@sanity @admin @mutates
Feature: Publish pipeline

  # REQ-SAN-10
  Scenario: Publishing a labelled journey shows a diff and a history version
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I create a journey named with the auto prefix
    And I add a stage named "Stage A"
    And I add a content node named "Node A"
    And I save the journey draft
    And I publish the labelled journey
    And I view the publish diff
    Then the publish diff includes the labelled journey
    And the published version appears in history
