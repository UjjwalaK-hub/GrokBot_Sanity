# Source: owner brief (sanity: Journey Editor — create a journey, add a stage,
# add a node/content, save draft, reorder).
# Created records are named AUTO_SMOKE_<timestamp>. Editor controls are not confirmed.
# DRY_RUN and READ_ONLY skip this feature.

@SAN-004 @preprod @writes-data @sanity @P1
Feature: @sanity SAN-004 Journey editor

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment
    When I sign in as the "admin" role

  @S1 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — create a journey
    When I create a journey named with the run data prefix

  @S1 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — add a stage
    When I create a journey named with the run data prefix
    And I add a stage to the journey

  @S1 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — add a node
    When I create a journey named with the run data prefix
    And I add a node to the journey

  @S1 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — save a draft
    When I create a journey named with the run data prefix
    And I save the journey draft

  @S1 @admin @writes-data
  Scenario: UNVERIFIED - needs confirmation — reorder journey content
    When I create a journey named with the run data prefix
    And I reorder the journey content
