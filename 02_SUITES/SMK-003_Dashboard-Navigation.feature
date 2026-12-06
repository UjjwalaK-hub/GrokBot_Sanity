# Source: owner brief (smoke: the dashboard renders; every main navigation item opens).
# Confirmed on pre-prod 2026-12-06: admin home has no left sidebar.
# Navigation is the Facilitator banner link (/open-facilitator) and the
# Administration, Library (/media), and Facilitator (/open-facilitator) cards.
# Destination page content, and where the Administration shortcuts land, stay TODO_CONFIRM_LOCATOR.

@SMK-003 @prod-safe @smoke @P1
Feature: @smoke SMK-003 Dashboard and home navigation

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment

  @S1 @admin
  Scenario: the dashboard renders
    When I sign in as the "admin" role
    Then the dashboard should be rendered
    And there should be no console errors
    And there should be no failed network calls with status 5xx

  @S1 @admin
  Scenario: UNVERIFIED - needs confirmation — each main home card and link opens
    When I sign in as the "admin" role
    Then each main home card and link should open
    And there should be no console errors
    And there should be no failed network calls with status 5xx
