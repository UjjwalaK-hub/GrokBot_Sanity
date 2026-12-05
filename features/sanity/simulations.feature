@sanity @admin
Feature: Studio simulations

  # REQ-SAN-13
  @mutates
  Scenario: Studio simulation notes persist after a refresh
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I open the configured simulation in Studio
    And I set the studio simulation note to a unique value
    And I refresh the page
    Then the studio simulation note is still the unique value

  # REQ-SAN-14
  @mutates
  Scenario: Studio simulation notes persist after logout and login
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I open the configured simulation in Studio
    And I set the studio simulation note to a unique value
    When I log out and sign back in as "Admin"
    Then the studio simulation note is still the unique value

  # REQ-SAN-15
  @mutates
  Scenario: Studio can push the current screen to the participant
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I open the configured simulation in Studio
    And I push the current screen to the participant
    Then the screen push is acknowledged

  # REQ-SAN-16
  Scenario: Studio can export simulation data
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I open the configured simulation in Studio
    And I export the simulation data
    Then a simulation export file downloads

  # REQ-SAN-17
  Scenario: Studio dashboard shows a simulation value
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I open the configured simulation in Studio
    Then the studio dashboard shows a simulation value
