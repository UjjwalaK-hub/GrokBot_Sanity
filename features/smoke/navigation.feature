@smoke @admin
Feature: Main navigation

  # REQ-SMK-06
  # Add a row here and in config/navigation.ts when the live sidebar has another item.
  Scenario Outline: Main sidebar item opens without an error
    Given I am authenticated as "Admin"
    When I open the "<item>" section
    Then the "<item>" section loads without an error

    Examples:
      | item            |
      | Dashboard       |
      | Journeys        |
      | Cohorts         |
      | Users           |
      | Communication   |
      | Media Manager   |
      | Notifications   |
      | Blueprints      |
