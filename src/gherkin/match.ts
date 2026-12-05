import { CucumberExpression, ParameterTypeRegistry } from '@cucumber/cucumber-expressions';
import { STEP_PATTERNS } from './catalogue';

const registry = new ParameterTypeRegistry();
const compiled = STEP_PATTERNS.map((pattern) => ({
  pattern,
  expression: new CucumberExpression(pattern, registry),
}));

export interface StepMatch {
  pattern: string;
}

export function matchStep(stepText: string): StepMatch | { error: 'none' | 'ambiguous'; patterns: string[] } {
  const patterns = compiled
    .filter((item) => item.expression.match(stepText) !== null)
    .map((item) => item.pattern);
  if (patterns.length === 1) return { pattern: patterns[0]! };
  if (patterns.length === 0) return { error: 'none', patterns };
  return { error: 'ambiguous', patterns };
}

export function isStepMatch(value: StepMatch | { error: string }): value is StepMatch {
  return 'pattern' in value;
}
