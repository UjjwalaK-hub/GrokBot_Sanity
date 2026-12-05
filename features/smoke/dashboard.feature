@smoke
Feature: Dashboard

  # REQ-SMK-04
  @admin
  Scenario: Admin dashboard cards render
    Given I am authenticated as "Admin"
    Then the dashboard is loaded
    And dashboard cards show data

  # REQ-SMK-05
  @facilitator
  Scenario: Facilitator dashboard cards render
    Given I am authenticated as "Facilitator"
    Then the dashboard is loaded
    And dashboard cards show data
