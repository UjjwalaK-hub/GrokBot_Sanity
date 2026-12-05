@sanity @admin @mutates
Feature: Notifications

  # REQ-SAN-11
  Scenario: A notification plan can be drafted and its logs opened without sending
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I create a draft notification plan named with the auto prefix
    And I add a notification item to the draft
    Then the notification plan stays a draft
    When I open notification logs
    Then the notification logs are visible
