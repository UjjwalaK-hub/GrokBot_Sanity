# Studio side of a Lovable-built sim only. Do not open the sim UI or score it.
# TODO(user): confirm the Studio sim integration entry and the screen-push control.
# Data uses AUTO_SMOKE_. READ_ONLY skips the write scenario; the dashboard check stays read-only
# only when the feature is not tagged writes-data. This feature is writes-data because of the push.

@SAN-100 @sanity @writes-data @test-data @P3
Feature: SAN-100 Studio sim integration
  Studio keeps sim data after refresh and can push a screen and export.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in

  Scenario: Studio sim data survives refresh and supports push and export
    When I open the Studio sim integration "AUTO_SMOKE_{timestamp}_sim"
    And I fill "Session label" with "AUTO_SMOKE_{timestamp}_sim"
    And I click "Save"
    And I refresh the page
    Then I should still see the text "AUTO_SMOKE_{timestamp}_sim"
    When I push the current screen to the test participant
    And I export the Studio sim data
    Then the Studio sim dashboard values should be visible
    And there should be no failed network calls with status 5xx
