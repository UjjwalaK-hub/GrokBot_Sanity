# Source: owner brief (smoke: the app loads with no console errors and no 5xx on key calls).
# The login URL is the one the owner confirmed. No other UI label is asserted.
# Which calls are "key" is unconfirmed: until that list exists, any 5xx from the
# application host fails the scenario. See ASSUMPTIONS.md Open Items.

@SMK-001 @prod-safe @smoke @P1
Feature: @smoke SMK-001 Application load

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment

  @S1
  Scenario: The confirmed login URL loads with no console errors and no 5xx
    When I open the confirmed login URL with no saved session
    Then there should be no console errors
    And there should be no failed network calls with status 5xx
