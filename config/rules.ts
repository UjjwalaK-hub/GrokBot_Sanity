/**
 * Invented V1 rule used only inside a labelled journey in the designated test client.
 * Single condition, no OR, action is unlock rather than hide/show, no static date.
 */
export const basicUnlockRule = {
  attribute: 'cohort_language',
  operator: 'equals',
  value: 'en',
  action: 'unlock_stage',
} as const;

export const cohortOverride = {
  value: 'fr',
} as const;

export const experienceCloudApp = 'Experience Cloud';
export const momentaApp = 'Momenta';
