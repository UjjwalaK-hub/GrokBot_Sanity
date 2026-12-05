# Create a plan and an item, then read logs. Do not send anything to real users.
# TODO(user): confirm notification plan and log screens.
# READ_ONLY skips this feature.

@SAN-080 @sanity @writes-data @test-data @P3
Feature: SAN-080 Notifications
  A notification plan can be drafted and its logs opened without sending.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    And I am signed in
    And I am on the "Notifications" page

  Scenario: Create a plan and view logs without sending
    When I create a notification plan named "AUTO_SMOKE_{timestamp}_plan"
    And I add a notification item named "AUTO_SMOKE_{timestamp}_item"
    And I leave the notification unsent
    Then I should see a success message
    When I open the notification logs
    Then the results list should finish loading within 10 seconds
    And there should be no failed network calls with status 5xx
