import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

function run(args: string[]): number {
  const result = spawnSync('npx', args, { stdio: 'inherit' });
  return result.status ?? 1;
}

function openHtml(): number {
  if (!fs.existsSync('reports/playwright-html')) {
    console.error('No Allure results and no Playwright HTML report. Run npm run test:smoke or npm run test:all first.');
    return 1;
  }
  console.log('Opening the Playwright HTML report.');
  return run(['playwright', 'show-report', 'reports/playwright-html']);
}

if (!fs.existsSync('allure-results')) {
  process.exit(openHtml());
}

const generated = run(['allure', 'generate', 'allure-results', '--clean', '-o', 'allure-report']);
if (generated !== 0) {
  console.log('Allure generation failed. Falling back to the Playwright HTML report.');
  process.exit(openHtml());
}

if (process.env.CI) {
  console.log('Allure report written to allure-report');
  process.exit(0);
}

console.log('Opening the Allure report. Use npm run report:html for the Playwright report.');
process.exit(run(['allure', 'open', 'allure-report']));
