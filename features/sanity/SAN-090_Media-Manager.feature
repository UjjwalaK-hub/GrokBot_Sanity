# Read-only library search. TODO(user): confirm the Media Manager search field.

@SAN-090 @sanity @prod-safe @P3
Feature: SAN-090 Media Manager
  The media library opens and a search returns without a 5xx.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in

  Scenario: Media library search loads
    When I open "Media Manager" from the sidebar
    Then I should see the page heading "Media Manager"
    When I search the media library for "AUTO_SMOKE_"
    Then the results list should finish loading within 10 seconds
    And there should be no failed network calls with status 5xx
