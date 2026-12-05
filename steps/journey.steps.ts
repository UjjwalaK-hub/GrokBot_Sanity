import { BlueprintPage } from '../pages/blueprint.page';
import { JourneyEditorPage } from '../pages/journey-editor.page';
import { PublishPage } from '../pages/publish.page';
import { buildLabel } from '../utils/safety';
import { Then, When } from './bdd';

When('I create a journey named with the auto prefix', async ({ page, bag, cleanupBin, $testInfo }) => {
  const name = buildLabel('journey', Date.now(), $testInfo.parallelIndex);
  bag.journey = name;
  cleanupBin.track('journey', name);
  await new JourneyEditorPage(page).createDraft(name);
});

When('I add a stage named {string}', async ({ page }, name: string) => {
  await new JourneyEditorPage(page).addStage(name);
});

When('I add a content node named {string}', async ({ page, bag }, name: string) => {
  bag.nodes = [...bag.nodes, name];
  await new JourneyEditorPage(page).addNode(name);
});

When('I save the journey draft', async ({ page }) => {
  await new JourneyEditorPage(page).saveDraft();
});

When('I reorder the content nodes', async ({ page, bag }) => {
  const [first, second] = bag.nodes;
  if (!first || !second) throw new Error('Add two content nodes before reordering them.');
  await new JourneyEditorPage(page).reorderNodes(first, second);
});

Then('the journey draft shows the updated node order', async ({ page, bag }) => {
  const [first, second] = bag.nodes;
  if (!first || !second) throw new Error('The scenario did not record two content nodes.');
  await new JourneyEditorPage(page).expectNodeOrder(first, second);
});

When('I open journey blueprint rules', async ({ page }) => {
  await new BlueprintPage(page).openJourneyRules();
});

Then('OR logic is not available', async ({ page }) => {
  await new BlueprintPage(page).expectV1Limits();
});

Then('Hide and Show actions are not available', async ({ page }) => {
  await new BlueprintPage(page).expectV1Limits();
});

Then('a static date rule is not available at journey blueprint level', async ({ page }) => {
  await new BlueprintPage(page).expectV1Limits();
});

When('I apply a basic unlock rule', async ({ page }) => {
  await new BlueprintPage(page).applyBasicUnlockRule();
});

Then('the basic unlock rule is saved', async ({ page }) => {
  await new BlueprintPage(page).expectBasicRuleSaved();
});

When('I open cohort blueprint overrides', async ({ page, bag }) => {
  if (!bag.cohort) throw new Error('Create a labelled cohort in this scenario before opening overrides.');
  await new BlueprintPage(page).openCohortOverrides(bag.cohort);
});

When('I apply a cohort override for the unlock rule', async ({ page }) => {
  await new BlueprintPage(page).applyCohortOverride();
});

Then('the cohort override is saved', async ({ page }) => {
  await new BlueprintPage(page).expectOverrideSaved();
});

When('I publish the labelled journey', async ({ page, bag }) => {
  if (!bag.journey) throw new Error('Create a labelled journey in this scenario before publishing it.');
  await new PublishPage(page).publish(bag.journey);
});

When('I view the publish diff', async ({ page, bag }) => {
  if (!bag.journey) throw new Error('Create a labelled journey in this scenario before viewing the diff.');
  await new PublishPage(page).expectDiff(bag.journey);
});

Then('the publish diff includes the labelled journey', async ({ page, bag }) => {
  if (!bag.journey) throw new Error('The scenario did not record a labelled journey.');
  await new PublishPage(page).expectDiff(bag.journey);
});

Then('the published version appears in history', async ({ page }) => {
  await new PublishPage(page).expectHistory();
});
