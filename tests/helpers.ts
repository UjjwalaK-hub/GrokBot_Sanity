import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { startMockStudio, type MockFaults, type MockStudio } from "../mock/bts-studio.js";
import type { EnvSource } from "../suites/core/config.js";
import type { KvStore } from "../suites/core/history.js";
import type { CheckResult, SuiteRunResult } from "../suites/core/types.js";

export type MemoryKv = KvStore & { data: Map<string, unknown> };

export function memoryKv(): MemoryKv {
  const data = new Map<string, unknown>();
  return {
    data,
    async get(key) {
      const value = data.get(key);
      return value === undefined ? undefined : structuredClone(value);
    },
    async put(key, value) {
      data.set(key, structuredClone(value));
    },
  };
}

export type Harness = {
  studio: MockStudio;
  env: EnvSource;
  stateDir: string;
  close(): Promise<void>;
};

/** Mock BTS Studio plus an isolated env (fresh storageState dir, fast budgets). */
export async function startHarness(options: { faults?: MockFaults; env?: EnvSource } = {}): Promise<Harness> {
  const studio = await startMockStudio({ faults: options.faults });
  const stateDir = await mkdtemp(path.join(os.tmpdir(), "grokbot-test-"));
  const credentials: EnvSource = {};
  for (const environment of ["PREPROD", "PROD"]) {
    for (const role of ["creator", "reviewer", "admin"]) {
      credentials[`BTS_${environment}_${role.toUpperCase()}_USERNAME`] = role;
      credentials[`BTS_${environment}_${role.toUpperCase()}_PASSWORD`] = `${role}-pass`;
    }
  }
  const env: EnvSource = {
    ...credentials,
    BTS_STORAGE_STATE_DIR: stateDir,
    BTS_API_LATENCY_SAMPLES: "3",
    BTS_NAV_TIMEOUT_MS: "8000",
    ...options.env,
  };
  return {
    studio,
    env,
    stateDir,
    async close() {
      await studio.close();
      await rm(stateDir, { recursive: true, force: true });
    },
  };
}

export function check(result: SuiteRunResult, id: string): CheckResult {
  const found = result.checks.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`check ${id} not found; have ${result.checks.map((candidate) => candidate.id).join(", ")}`);
  }
  return found;
}

export function failing(result: SuiteRunResult): string[] {
  return result.checks.filter((candidate) => candidate.status === "fail").map((candidate) => candidate.id);
}

/** Mutating requests that are not the allowlisted login / token exchange. */
export function productWrites(studio: MockStudio): string[] {
  return studio
    .mutatingRequests()
    .filter((entry) => entry.path !== "/auth/login" && entry.path !== "/auth/token" && entry.path !== "/graphql")
    .map((entry) => `${entry.method} ${entry.path}`);
}
