/**
 * Named targets the workflow can select.
 * URLs and passwords stay in the environment. This file only records how a target should behave.
 */
export const environments = {
  'pre-prod': {
    envName: 'PRE-PROD',
    schedule: 'weekdays',
    writes: 'Labelled AUTO_SMOKE_ data inside TEST_CLIENT_NAME, archived after the scenario.',
  },
  prod: {
    envName: 'PROD',
    schedule: 'manual dispatch only',
    writes: 'Same labelled data, and only inside TEST_CLIENT_NAME. Notifications are drafted and never sent.',
  },
} as const;

export type EnvironmentKey = keyof typeof environments;
