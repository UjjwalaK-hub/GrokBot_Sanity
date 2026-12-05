import { expect } from '@playwright/test';
import { MediaManagerPage } from '../pages/media-manager.page';
import { NotificationsPage } from '../pages/notifications.page';
import { buildLabel } from '../utils/safety';
import { Then, When } from './bdd';

When('I create a draft notification plan named with the auto prefix', async ({ page, bag, cleanupBin, $testInfo }) => {
  const name = buildLabel('notification', Date.now(), $testInfo.parallelIndex);
  bag.notification = name;
  cleanupBin.track('notification', name);
  await new NotificationsPage(page).createDraft(name);
});

When('I add a notification item to the draft', async ({ page, bag }) => {
  if (!bag.notification) throw new Error('Create a labelled notification plan before adding an item.');
  await new NotificationsPage(page).addItem(bag.notification);
});

Then('the notification plan stays a draft', async ({ page }) => {
  await new NotificationsPage(page).expectDraft();
});

When('I open notification logs', async ({ page }) => {
  await new NotificationsPage(page).openLogs();
});

Then('the notification logs are visible', async ({ page }) => {
  await expect(new NotificationsPage(page).loc('notification.logPanel')).toBeVisible();
});

When('I open the media library', async ({ page }) => {
  await new MediaManagerPage(page).open();
});

When('I search the media library', async ({ page }) => {
  await new MediaManagerPage(page).search();
});

Then('the media search results region is visible', async ({ page }) => {
  await expect(new MediaManagerPage(page).loc('media.results')).toBeVisible();
  await expect(new MediaManagerPage(page).loc('media.status')).toBeVisible();
});
