import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { sidebarItems } from '../config/navigation';
import { routeCatalog } from '../config/routes';
import { selectorCatalog } from '../config/selectors';

const root = process.cwd();
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const traceability = fs.readFileSync(path.join(root, 'docs/traceability.md'), 'utf8');

function featureSources(): string {
  const dir = path.join(root, 'features');
  const files: string[] = [];
  const walk = (current: string) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.feature')) files.push(fs.readFileSync(full, 'utf8'));
    }
  };
  walk(dir);
  return files.join('\n');
}

describe('catalog stays documented', () => {
  it('lists every guessed selector in the README', () => {
    const ids = new Set<string>();
    for (const spec of selectorCatalog) {
      assert.equal(ids.has(spec.id), false, `duplicate selector ${spec.id}`);
      ids.add(spec.id);
      assert.equal(spec.guessed, true, spec.id);
      assert.ok(spec.description.length > 0, spec.id);
      assert.ok(readme.includes(spec.locator), `README is missing ${spec.locator}`);
    }
  });

  it('lists every guessed route in the README', () => {
    for (const route of routeCatalog) {
      assert.ok(readme.includes(`\`${route.path}\``), route.path);
    }
  });

  it('maps every scenario onto the traceability table', () => {
    const features = featureSources();
    const titles = [...features.matchAll(/^\s*Scenario(?: Outline)?:\s+(.+?)\s*$/gm)].map((match) => match[1] ?? '');
    assert.ok(titles.length >= 20);
    for (const title of titles) {
      assert.ok(traceability.includes(title), `traceability is missing ${title}`);
    }
    const requirementIds = [...features.matchAll(/REQ-[A-Z]+-\d+/g)].map((match) => match[0]);
    assert.equal(new Set(requirementIds).size, requirementIds.length);
    for (const id of requirementIds) {
      assert.ok(traceability.includes(id), id);
    }
  });

  it('keeps navigation examples and the sidebar map together', () => {
    const navigation = fs.readFileSync(path.join(root, 'features/smoke/navigation.feature'), 'utf8');
    for (const item of sidebarItems) {
      assert.ok(navigation.includes(`| ${item.item}`), item.item);
      assert.ok(readme.includes(item.route), item.route);
    }
  });
});
