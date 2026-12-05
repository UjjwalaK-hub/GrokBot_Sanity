import { readEnv } from '../config/env';
import { CohortPage } from '../pages/cohort.page';
import { UserManagementPage } from '../pages/user-management.page';
import { buildLabel, syntheticMemberEmail } from '../utils/safety';
import { Then, When } from './bdd';

When('I search users for the admin email', async ({ page }) => {
  await new UserManagementPage(page).search(readEnv().adminEmail);
});

When('I open the first user in the results', async ({ page }) => {
  await new UserManagementPage(page).openFirst(readEnv().adminEmail);
});

Then('the user profile is visible', async ({ page }) => {
  await new UserManagementPage(page).expectProfile(readEnv().adminEmail);
});

When('I open the cohort list', async ({ page }) => {
  await new CohortPage(page).openList();
});

When('I open the Archived cohorts tab', async ({ page }) => {
  await new CohortPage(page).openArchivedTab();
});

Then('the archived cohort tab is selected', async ({ page }) => {
  await new CohortPage(page).expectArchivedTab();
});

When('I create a cohort named with the auto prefix', async ({ page, bag, cleanupBin, $testInfo }) => {
  const name = buildLabel('cohort', Date.now(), $testInfo.parallelIndex);
  bag.cohort = name;
  cleanupBin.track('cohort', name);
  await new CohortPage(page).create(name);
});

When('I add a synthetic member without sending an invite', async ({ page, bag }) => {
  const email = syntheticMemberEmail();
  bag.memberEmail = email;
  await new CohortPage(page).addSilentMember(email);
});

When('I assign the labelled journey to the cohort', async ({ page, bag }) => {
  const journey = bag.journey;
  if (!journey) throw new Error('Create a labelled journey in this scenario before assigning it.');
  await new CohortPage(page).assignJourney(journey);
});

Then('the cohort shows the member and the assigned journey', async ({ page, bag }) => {
  if (!bag.memberEmail || !bag.journey) {
    throw new Error('The scenario did not record a synthetic member and a labelled journey.');
  }
  await new CohortPage(page).expectMemberAndJourney(bag.memberEmail, bag.journey);
});
