# Smoke: Admin uses Microsoft SSO. Facilitator uses email/password (ENV roles).
# TODO(user): confirm the app chooser title and that the Studio tile is labelled "Studio".
# MFA stops the run as BLOCKED.

@SMK-002 @smoke @prod-safe @P1
Feature: SMK-002 Role login and app chooser
  Each role reaches Studio through the app chooser.

  Background:
    Given the target environment is loaded from the ENV file
    And all QA guards pass for the current environment

  Scenario Outline: <role> signs in and Studio is chosen
    Given I am on the login page
    When I sign in as "<role>"
    Then I should see the app chooser
    When I choose the "Studio" app
    Then I should be redirected back to the application host
    And I should see the signed-in marker
    And there should be no failed network calls with status 401 or 403
    And there should be no failed network calls with status 5xx

    Examples:
      | role        |
      | admin       |
      | facilitator |
