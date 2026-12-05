# Source: owner brief (sanity: the Studio side of Lovable-built sims).
# Covers persistence after refresh and after sign-out, screen push to the participant,
# data export, and dashboard values. Never the sim's own UI or scoring.

@SAN-010 @preprod @writes-data @sanity @P2
Feature: @sanity SAN-010 Studio side of sims

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    When I sign in as the "admin" role

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — studio sim data persists after refresh
    Then studio sim data should persist after refresh

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — studio sim data persists after sign-out
    Then studio sim data should persist after signing out and back in

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — push the current studio screen to the participant
    When I push the current studio screen to the participant

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — export studio sim data
    When I export the studio sim data

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — studio dashboard values populate
    Then the studio sim dashboard values should be populated
