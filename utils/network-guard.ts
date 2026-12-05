import type { Page } from '@playwright/test';
import { ignoredConsolePatterns } from '../config/noise';
import { readEnv } from '../config/env';

export type NetworkGuard = {
  consoleErrors: string[];
  serverErrors: string[];
};

const guards = new WeakMap<Page, NetworkGuard>();

export function attachNetworkGuard(page: Page): NetworkGuard {
  const existing = guards.get(page);
  if (existing) return existing;
  const guard: NetworkGuard = { consoleErrors: [], serverErrors: [] };
  let origin = '';
  try {
    origin = new URL(readEnv().baseUrl).origin;
  } catch {
    origin = '';
  }
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (ignoredConsolePatterns.some((pattern) => pattern.test(text))) return;
    guard.consoleErrors.push(text);
  });
  page.on('response', (response) => {
    if (response.status() < 500 || !origin) return;
    try {
      if (new URL(response.url()).origin !== origin) return;
    } catch {
      return;
    }
    guard.serverErrors.push(`${response.status()} ${response.url()}`);
  });
  guards.set(page, guard);
  return guard;
}

export function readGuard(page: Page): NetworkGuard {
  return guards.get(page) ?? attachNetworkGuard(page);
}
