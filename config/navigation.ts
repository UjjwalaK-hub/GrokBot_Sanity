/**
 * Guessed main sidebar. Add a row here and a matching Examples row in
 * features/smoke/navigation.feature when the live shell has another item.
 */
export const sidebarItems = [
  { item: 'Dashboard', nav: 'nav.dashboard', page: 'page.dashboard', route: '/dashboard' },
  { item: 'Journeys', nav: 'nav.journeys', page: 'page.journeys', route: '/journeys' },
  { item: 'Cohorts', nav: 'nav.cohorts', page: 'page.cohorts', route: '/cohorts' },
  { item: 'Users', nav: 'nav.users', page: 'page.users', route: '/users' },
  { item: 'Communication', nav: 'nav.communication', page: 'page.communication', route: '/communication' },
  { item: 'Media Manager', nav: 'nav.media', page: 'page.media', route: '/media' },
  { item: 'Notifications', nav: 'nav.notifications', page: 'page.notifications', route: '/notifications' },
  { item: 'Blueprints', nav: 'nav.blueprints', page: 'page.blueprints', route: '/blueprints' },
] as const;

export type SidebarItem = (typeof sidebarItems)[number];

export function sidebarItem(name: string): SidebarItem {
  const found = sidebarItems.find((item) => item.item === name);
  if (!found) {
    throw new Error(`No sidebar mapping for "${name}". Add it to config/navigation.ts and the navigation examples.`);
  }
  return found;
}
