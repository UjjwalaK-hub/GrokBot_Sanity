# Source: owner brief (smoke: the dashboard renders; every main sidebar item opens,
# including Communication and Media Manager).
# Exact sidebar labels, including those two, are not confirmed.

@SMK-003 @prod-safe @smoke @P1
Feature: @smoke SMK-003 Dashboard and sidebar

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment

  @S1 @admin
  Scenario: UNVERIFIED - needs confirmation — the dashboard renders
    When I sign in as the "admin" role
    Then the dashboard should be rendered
    And there should be no console errors
    And there should be no failed network calls with status 5xx

  @S1 @admin
  Scenario: UNVERIFIED - needs confirmation — each main sidebar item opens
    When I sign in as the "admin" role
    Then each main sidebar item should open
    And there should be no console errors
    And there should be no failed network calls with status 5xx
