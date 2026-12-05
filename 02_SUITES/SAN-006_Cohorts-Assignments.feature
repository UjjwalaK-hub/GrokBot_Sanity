# Source: owner brief (sanity: cohorts and assignments — create a cohort, add a member, assign a journey).
# The member mailbox is QA_PREPROD_TEST_MEMBER_EMAIL. Notifications are never sent.

@SAN-006 @preprod @writes-data @sanity @P2
Feature: @sanity SAN-006 Cohorts and assignments

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    When I sign in as the "admin" role

  @S2 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — create a cohort, add a member, and assign a journey
    When I create a journey named with the run data prefix
    And I create a cohort named with the run data prefix
    And I add a test member to the cohort
    And I assign the journey to the cohort
