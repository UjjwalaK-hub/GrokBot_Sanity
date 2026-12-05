import type { Severity } from '../config/types';

export type GuardId = 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6' | 'G7' | 'G8' | 'G9' | 'W1' | 'W2' | 'W3' | 'W4' | 'STEPS';
export type GuardCheckpoint = 'PRE-RUN' | 'PRE-SUITE' | 'PRE-STEP' | 'ON-URL-CHANGE' | 'POST-RUN';
export type GuardStatus = 'PASS' | 'BLOCK' | 'SKIP' | 'WARN';
export type GuardScope = 'run' | 'suite' | 'step';

export interface GuardResult {
  id: GuardId;
  checkpoint: GuardCheckpoint;
  status: GuardStatus;
  severity: Severity | null;
  scope: GuardScope;
  stopRun: boolean;
  message: string;
  suiteId?: string;
  step?: string;
}

export function guard(partial: GuardResult): GuardResult {
  return partial;
}
