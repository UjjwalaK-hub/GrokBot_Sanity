@sanity @admin
Feature: User management

  # REQ-SAN-04
  Scenario: Admin can search and open a user
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I search users for the admin email
    And I open the first user in the results
    Then the user profile is visible
