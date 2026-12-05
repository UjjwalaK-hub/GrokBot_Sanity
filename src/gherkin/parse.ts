import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AstBuilder, GherkinClassicTokenMatcher, Parser } from '@cucumber/gherkin';
import { IdGenerator } from '@cucumber/messages';
import type { Comment, Examples, Feature, Scenario, Step } from '@cucumber/messages';

export type StepKind = 'given' | 'when' | 'then';

export interface ParsedStep {
  keyword: string;
  kind: StepKind;
  text: string;
  line: number;
  todo: boolean;
  /** Data table including the header row. Empty when the step has no table. */
  table: string[][];
}

export interface PlannedScenario {
  name: string;
  title: string;
  example_row: number | null;
  line: number;
}

export interface ParsedFeature {
  file: string;
  name: string;
  tags: string[];
  idTag: string | null;
  background: ParsedStep[];
  scenarios: {
    name: string;
    line: number;
    tags: string[];
    steps: ParsedStep[];
    rows: PlannedScenario[];
  }[];
  /** Every executable step, background included, for catalogue and guard checks. */
  steps: ParsedStep[];
  todoLines: number[];
}

const idGenerator = IdGenerator.uuid();

export function parseFeature(source: string, file: string): ParsedFeature {
  const parser = new Parser(new AstBuilder(idGenerator), new GherkinClassicTokenMatcher());
  const doc = parser.parse(source);
  if (!doc.feature) throw new Error(`${file} has no Feature`);
  return featureToParsed(doc.feature, doc.comments ?? [], file);
}

export function loadFeatureFiles(root: string): ParsedFeature[] {
  const files = listFeatureFiles(root);
  return files.map((file) => parseFeature(readFileSync(join(root, file), 'utf8'), file));
}

function listFeatureFiles(root: string): string[] {
  const found: string[] = [];
  for (const folder of ['features', '02_SUITES']) {
    walkFeatures(join(root, folder), folder, found);
  }
  return found.sort();
}

function walkFeatures(absolute: string, relative: string, found: string[]): void {
  let entries: string[] = [];
  try {
    entries = readdirSync(absolute);
  } catch {
    return;
  }
  for (const name of entries) {
    if (name.startsWith('.')) continue;
    const abs = join(absolute, name);
    const rel = `${relative}/${name}`;
    if (statSync(abs).isDirectory()) walkFeatures(abs, rel, found);
    else if (name.endsWith('.feature')) found.push(rel);
  }
}

function featureToParsed(feature: Feature, comments: readonly Comment[], file: string): ParsedFeature {
  const tags = feature.tags.map((tag) => tag.name);
  const idTag = suiteIdFromTags(tags);
  let background: ParsedStep[] = [];
  const scenarios: ParsedFeature['scenarios'] = [];
  for (const child of feature.children) {
    if (child.background) {
      background = stepsFrom(child.background.steps, comments, child.background.location.line);
    }
    if (child.scenario) {
      scenarios.push(parseScenario(child.scenario, comments));
    }
  }
  const steps = [...background, ...scenarios.flatMap((scenario) => scenario.steps)];
  const todoLines = steps.filter((step) => step.todo).map((step) => step.line);
  return { file, name: feature.name, tags, idTag, background, scenarios, steps, todoLines };
}

function parseScenario(scenario: Scenario, comments: readonly Comment[]): ParsedFeature['scenarios'][number] {
  const steps = stepsFrom(scenario.steps, comments, scenario.location.line);
  markExampleTodos(scenario, steps, comments);
  markScenarioDropTodos(scenario, steps, comments);
  const rows = expandRows(scenario);
  return {
    name: scenario.name,
    line: scenario.location.line,
    tags: scenario.tags.map((tag) => tag.name),
    steps,
    rows,
  };
}

function stepsFrom(steps: readonly Step[], comments: readonly Comment[], startLine: number): ParsedStep[] {
  const parsed: ParsedStep[] = [];
  let kind: StepKind = 'given';
  let previousLine = startLine;
  for (const step of steps) {
    const keyword = step.keyword.trim().toLowerCase();
    if (keyword === 'given' || keyword === 'when' || keyword === 'then') kind = keyword;
    const todo = comments.some(
      (comment) =>
        /TODO/i.test(comment.text) &&
        comment.location.line > previousLine &&
        comment.location.line < step.location.line,
    );
    parsed.push({
      keyword: step.keyword.trim(),
      kind,
      text: step.text,
      line: step.location.line,
      todo,
      table: step.dataTable ? step.dataTable.rows.map((row) => row.cells.map((cell) => cell.value)) : [],
    });
    previousLine = step.location.line;
  }
  return parsed;
}

/** A TODO sitting immediately above Examples marks every step of that outline. */
function markExampleTodos(scenario: Scenario, steps: ParsedStep[], comments: readonly Comment[]): void {
  if (steps.length === 0) return;
  const lastStepLine = steps[steps.length - 1]!.line;
  for (const examples of scenario.examples) {
    const examplesLine = examples.location.line;
    const marked = comments.some(
      (comment) =>
        /TODO/i.test(comment.text) &&
        comment.location.line > lastStepLine &&
        comment.location.line < examplesLine,
    );
    if (marked) {
      for (const step of steps) step.todo = true;
    }
  }
}

/** "drop this scenario" marks the annotated step and everything after it in the scenario. */
function markScenarioDropTodos(scenario: Scenario, steps: ParsedStep[], comments: readonly Comment[]): void {
  const dropLines = comments
    .filter((comment) => /TODO/i.test(comment.text) && /drop this scenario/i.test(comment.text))
    .map((comment) => comment.location.line);
  if (dropLines.length === 0) return;
  const first = steps.find((step) => dropLines.some((line) => line < step.line));
  if (!first) return;
  let on = false;
  for (const step of steps) {
    if (step.line === first.line) on = true;
    if (on) step.todo = true;
  }
  void scenario;
}

function expandRows(scenario: Scenario): PlannedScenario[] {
  if (scenario.examples.length === 0) {
    return [{ name: scenario.name, title: scenario.name, example_row: null, line: scenario.location.line }];
  }
  const rows: PlannedScenario[] = [];
  let exampleRow = 0;
  for (const examples of scenario.examples) {
    for (const row of examples.tableBody) {
      exampleRow += 1;
      const values = rowValues(examples, row.cells.map((cell) => cell.value));
      rows.push({
        name: scenario.name,
        title: fillTitle(scenario.name, values),
        example_row: exampleRow,
        line: row.location.line,
      });
    }
  }
  return rows;
}

function rowValues(examples: Examples, cells: string[]): Record<string, string> {
  const header = examples.tableHeader?.cells.map((cell) => cell.value) ?? [];
  const values: Record<string, string> = {};
  header.forEach((column, index) => {
    values[column] = cells[index] ?? '';
  });
  return values;
}

function fillTitle(template: string, values: Record<string, string>): string {
  return template.replace(/<(.+?)>/g, (match, key: string) => (values[key] !== undefined ? values[key] : match));
}

export function suiteIdFromTags(tags: string[]): string | null {
  const ids = tags
    .map((tag) => /^@(SMK|SAN|PRD)-\d+$/i.exec(tag)?.[0]?.slice(1) ?? null)
    .filter((tag): tag is string => tag !== null);
  return ids.length === 1 ? ids[0]! : ids.length === 0 ? null : ids.join(',');
}
