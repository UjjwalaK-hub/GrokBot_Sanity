/** Console noise that does not mean the shell failed to load. 5xx responses are never ignored. */
export const ignoredConsolePatterns: readonly RegExp[] = [
  /favicon\.ico/i,
  /Download the React DevTools/i,
  /Failed to load resource: the server responded with a status of 4\d\d/,
  /net::ERR_BLOCKED_BY_CLIENT/,
  /chrome-extension:\/\//,
];
