@smoke @anonymous
Feature: Application load

  # REQ-SMK-01
  Scenario: The studio shell loads without console or server errors
    Given I open the studio
    Then there are no console errors
    And key network calls did not return 5xx
