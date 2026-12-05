# TODO(user): confirm these sidebar labels. Communication and Media Manager are required by the spec.
# Read-only. Do not include items that save on open.

@SMK-004 @smoke @prod-safe @P1
Feature: SMK-004 Sidebar navigation
  Every main sidebar item opens without an error banner or a 5xx.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in

  Scenario Outline: Sidebar item "<item>" opens
    When I open "<item>" from the sidebar
    Then I should see the page heading "<heading>"
    And the main content should finish loading within 10 seconds
    And there should be no error banner on the page
    And there should be no failed network calls with status 5xx

    Examples:
      | item            | heading         |
      | Journeys        | Journeys        |
      | Cohorts         | Cohorts         |
      | Users           | Users           |
      | Communication   | Communication   |
      | Media Manager   | Media Manager   |
      | Notifications   | Notifications   |
      | Reports         | Reports         |
      | Settings        | Settings        |
