// Initial-JS budget (PLAN.md §1.4, M11): the JS the landing page loads up front — the entry
// script and everything index.html modulepreloads — must stay at or under 120 KB gzipped
// (fonts excluded). Lazy chunks (snapdom capture, gallery, spike) are not preloaded and do
// not count. Run `npm run build` first.
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET_BYTES = 120 * 1024;
const distIndex = new URL('../web/dist/index.html', import.meta.url);
const distAssets = new URL('../web/dist/assets/', import.meta.url);

if (!existsSync(distIndex)) {
  console.error('check:bundle — web/dist/index.html not found. Run `npm run build` first.');
  process.exit(1);
}

const html = readFileSync(distIndex, 'utf8');
const refs = new Set<string>();
for (const match of html.matchAll(/["']\/?(?:\.\/)?assets\/([^"']+\.js)["']/g)) {
  if (match[1]) refs.add(match[1]);
}

// Walk the static import graph from those entries: chunks imported at startup count towards
// the budget; chunks behind dynamic import() (snapdom capture) do not.
const queue = [...refs];
const seen = new Set<string>();
let total = 0;
while (queue.length > 0) {
  const name = queue.pop() as string;
  if (seen.has(name)) continue;
  seen.add(name);
  const file = new URL(name, distAssets);
  if (!existsSync(file)) continue;
  const code = readFileSync(file, 'utf8');
  const bytes = gzipSync(code).length;
  total += bytes;
  console.log(`  ${(bytes / 1024).toFixed(1).padStart(7)} KB  ${name}`);
  for (const match of code.matchAll(/(?:from|import)\s*["`](\.\/[^"`]+\.js)["`]/g)) {
    if (match[1]) queue.push(match[1].replace('./', ''));
  }
}
const kb = (total / 1024).toFixed(1);
const budgetKb = (BUDGET_BYTES / 1024).toFixed(0);
if (total > BUDGET_BYTES) {
  console.error(
    `check:bundle — initial JS is ${kb} KB gzipped, over the ${budgetKb} KB budget (§1.4). ` +
      'Move code behind a dynamic import (see export/capture.ts) or trim it.',
  );
  process.exit(1);
}
console.log(`check:bundle ok — initial JS ${kb} KB gzipped (budget ${budgetKb} KB).`);
