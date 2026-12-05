# TODO(user): confirm the landing heading is "Dashboard" and that cards use a region or test id.

@SMK-003 @smoke @prod-safe @P1
Feature: SMK-003 Dashboard loads
  After login the dashboard renders its cards.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in

  Scenario: Dashboard cards render
    When I open the home page
    Then I should see the page heading "Dashboard"
    And the dashboard cards should finish loading
    And there should be no console errors
    And there should be no failed network calls with status 5xx
