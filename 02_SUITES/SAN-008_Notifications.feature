# Source: owner brief (sanity: notifications — create a plan/item, view logs).
# This suite never sends a notification to a real user.

@SAN-008 @preprod @writes-data @sanity @P2
Feature: @sanity SAN-008 Notifications

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    When I sign in as the "admin" role

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — create a notification item and view logs
    When I create a notification item named with the run data prefix
    Then the notification logs should be visible
