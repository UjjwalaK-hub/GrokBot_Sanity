/** READ_ONLY or DRY_RUN disables create, publish, delete, and notification writes. */
export function writesDisabled(): boolean {
  const readOnly = (process.env.READ_ONLY ?? '').trim().toLowerCase();
  const dry = (process.env.DRY_RUN ?? '').trim().toLowerCase();
  return readOnly === '1' || readOnly === 'true' || dry === '1' || dry === 'true';
}
