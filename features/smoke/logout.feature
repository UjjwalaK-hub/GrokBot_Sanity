@smoke @admin
Feature: Session end

  # REQ-SMK-07
  Scenario: Logout ends the session
    Given I am authenticated as "Admin"
    When I log out
    Then I am on the login page
    And a protected page redirects to login

  # REQ-SMK-08
  Scenario: An expired session returns to login
    Given I am authenticated as "Admin"
    When the session is expired
    Then I am on the login page
