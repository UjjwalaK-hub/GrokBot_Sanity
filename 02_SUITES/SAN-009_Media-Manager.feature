# Source: owner brief (sanity: Media Manager — open the library, search for an asset).
# The library, the search field, and the search text (QA_MEDIA_SEARCH) are not confirmed.

@SAN-009 @prod-safe @sanity @P3
Feature: @sanity SAN-009 Media Manager

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    When I sign in as the "admin" role

  @S3 @admin
  Scenario: UNVERIFIED - needs confirmation — open the media library and search
    Then the media library should be open
    When I search the media library
