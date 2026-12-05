import { createBdd } from 'playwright-bdd';
import { repoRoot } from '../config/paths';
import { test } from '../fixtures';
import { aborted } from '../runtime/qa-context';

const { Before, BeforeStep, AfterStep } = createBdd(test);

Before(async ({ qa, $tags, $test }) => {
  const tags = $tags.map((tag) => tag.toLowerCase());
  if (tags.includes('@wip')) {
    qa.noteSkip('@wip');
    $test.skip(true, '@wip');
    return;
  }
  if (tags.includes('@manual')) {
    qa.noteSkip('@manual');
    $test.skip(true, '@manual');
    return;
  }
  if (aborted(repoRoot())) {
    qa.noteSkip('aborted after S1');
    $test.skip(true, 'aborted after S1');
  }
});

BeforeStep(async ({ qa, $step, $bddContext }) => {
  const data = $bddContext.bddTestData.steps[$bddContext.stepIndex];
  const full = data?.textWithKeyword ?? $step.title;
  const keyword = full.endsWith($step.title) ? full.slice(0, full.length - $step.title.length).trim() : 'Given';
  await qa.beforeStep({ text: $step.title, keyword: keyword || 'Given', line: data?.gherkinStepLine ?? 0 });
});

AfterStep(async ({ qa }) => {
  await qa.afterStep();
});
