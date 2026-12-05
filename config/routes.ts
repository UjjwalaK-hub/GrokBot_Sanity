import { readEnv } from './env';

/** Guessed paths. Confirm each one against the live shell before trusting a failure. */
export const routeCatalog = [
  { id: 'login', path: '/login', description: 'Login form.' },
  { id: 'chooser', path: '/chooser', description: 'App chooser. Login may also land here without this path.' },
  { id: 'dashboard', path: '/dashboard', description: 'Role home after Experience Cloud is chosen.' },
  { id: 'journeys', path: '/journeys', description: 'Journey list and editor entry.' },
  { id: 'cohorts', path: '/cohorts', description: 'Cohort list, including the Archived tab.' },
  { id: 'users', path: '/users', description: 'Admin user management. Facilitators should be denied.' },
  { id: 'communication', path: '/communication', description: 'Communication section.' },
  { id: 'media', path: '/media', description: 'Media Manager library.' },
  { id: 'notifications', path: '/notifications', description: 'Notification plans and logs.' },
  { id: 'blueprints', path: '/blueprints', description: 'Blueprint section opened from the sidebar.' },
] as const;

export type RouteId = (typeof routeCatalog)[number]['id'];

const byId = new Map(routeCatalog.map((route) => [route.id, route.path]));

export function routePath(id: RouteId): string {
  return byId.get(id) ?? routeCatalog.find((route) => route.id === id)!.path;
}

export function absoluteUrl(pathname: string): string {
  const base = readEnv().baseUrl.endsWith('/') ? readEnv().baseUrl : `${readEnv().baseUrl}/`;
  return new URL(pathname.replace(/^\//, ''), base).toString();
}
