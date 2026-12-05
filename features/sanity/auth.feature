@sanity
Feature: Authentication

  # REQ-SAN-01
  @anonymous
  Scenario: Valid admin login reaches the admin home
    Given I open the login page
    When I sign in as "Admin"
    Then I see the app chooser
    When I open the "Experience Cloud" app
    Then I land on the admin home

  # REQ-SAN-02
  @anonymous
  Scenario: Invalid credentials show a login error
    Given I open the login page
    When I sign in with an unknown email
    Then I see a login error
    And I am on the login page

  # REQ-SAN-03
  @facilitator
  Scenario: A facilitator cannot open user management
    Given I am authenticated as "Facilitator"
    When I open user management directly
    Then I see an access denied state
