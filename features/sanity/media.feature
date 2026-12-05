@sanity @admin
Feature: Media manager

  # REQ-SAN-12
  Scenario: Media library search returns a results region
    Given I am authenticated as "Admin"
    And I am working in the designated test client
    When I open the media library
    And I search the media library
    Then the media search results region is visible
