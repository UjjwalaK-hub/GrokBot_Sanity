@smoke @anonymous
Feature: Role login

  # REQ-SMK-02
  Scenario: Admin login reaches the app chooser and admin home
    Given I open the login page
    When I sign in as "Admin"
    Then I see the app chooser
    And the app chooser lists "Experience Cloud"
    And the app chooser lists "Momenta"
    When I open the "Experience Cloud" app
    Then I land on the admin home

  # REQ-SMK-03
  Scenario: Facilitator login reaches the app chooser and facilitator home
    Given I open the login page
    When I sign in as "Facilitator"
    Then I see the app chooser
    And the app chooser lists "Experience Cloud"
    And the app chooser lists "Momenta"
    When I open the "Experience Cloud" app
    Then I land on the facilitator home
