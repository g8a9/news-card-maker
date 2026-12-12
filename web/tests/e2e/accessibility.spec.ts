// Accessibility audits (PLAN.md §9.6, M11): axe over the landing page, the editor, the blocked
// empty state and the main dialogs. Zero violations allowed; the report lists rule ids and the
// offending nodes so a regression points straight at the markup.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { fixture, mockProxy } from './helpers.ts';

const COURIER =
  'https://www.thecourier.test/transport/2026/nov/06/council-approves-harbour-tram-line';
const BLOCKED = 'https://www.economy-weekly.test/leaders/2026/11/05/the-case-for-patience';
const pages = {
  [COURIER]: { body: fixture('courier-like-overlay.html') },
  [BLOCKED]: { body: fixture('cloudflare-challenge.html'), status: 403 },
};

async function expectNoViolations(page: Page, where: string) {
  // Exclude snapdom's off-screen capture clones (inert, aria-hidden): they are export
  // scaffolding, not page content, and WebKit's axe scans them anyway.
  const results = await new AxeBuilder({ page }).exclude('.capture-host').analyze();
  const summary = results.violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 5),
  }));
  expect(summary, `${where}: ${JSON.stringify(summary, null, 1)}`).toEqual([]);
}

async function settled(page: Page) {
  await expect(page.locator('#app')).toHaveAttribute('data-pipeline', 'done');
  await expect(page.locator('.stage')).toHaveAttribute('data-rendering', 'false');
}

async function openCard(page: Page) {
  await mockProxy(page, { pages });
  await page.goto('/');
  await page.getByLabel('News article link').fill(COURIER);
  await page.keyboard.press('Enter');
  await expect(page.locator('.stage-scaler .nc-headline')).toBeVisible();
  await settled(page);
}

test.describe('axe audits (M11)', () => {
  // Axe analysis under full parallel load can exceed the 30s default in WebKit.
  test.setTimeout(120_000);
  test('landing page', async ({ page }) => {
    await mockProxy(page, { pages });
    await page.goto('/');
    await expectNoViolations(page, 'landing');
  });

  test('editor with a card, all panel sections openable', async ({ page }) => {
    await openCard(page);
    // Open every section so collapsed controls are audited too.
    for (const id of ['style', 'frame', 'export', 'presets']) {
      await page.locator(`#section-${id}-head`).click();
    }
    await settled(page);
    await expectNoViolations(page, 'editor');
  });

  test('blocked empty state', async ({ page }) => {
    await mockProxy(page, { pages });
    await page.goto('/');
    await page.getByLabel('News article link').fill(BLOCKED);
    await page.keyboard.press('Enter');
    await expect(page.locator('.banner-blocked')).toBeVisible();
    await expectNoViolations(page, 'blocked editor');
  });

  test('settings dialog', async ({ page }) => {
    await mockProxy(page, { pages });
    await page.goto('/');
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await expectNoViolations(page, 'settings dialog');
  });

  test('help and manual dialogs (from the editor)', async ({ page }) => {
    await openCard(page);
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
    await expectNoViolations(page, 'help dialog');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'New', exact: true }).click();
    await page.getByRole('button', { name: 'Start from scratch' }).click();
    await expect(page.getByRole('dialog', { name: /manual|scratch/i })).toBeVisible();
    await expectNoViolations(page, 'manual dialog');
  });
});
