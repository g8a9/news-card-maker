// M10: URL state, last-used style, presets and IndexedDB history (PLAN.md §10).
import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { fixture, mockProxy } from './helpers.ts';

const COURIER =
  'https://www.thecourier.test/transport/2026/nov/06/council-approves-harbour-tram-line';
const HEADLINE = 'Council approves harbour tram line after late vote';
const EDITED = 'My edited headline for the deck';

const pages = { [COURIER]: { body: fixture('courier-like-overlay.html') } };

async function settled(page: Page) {
  await expect(page.locator('#app')).toHaveAttribute('data-pipeline', 'done');
  await expect(page.locator('.stage')).toHaveAttribute('data-rendering', 'false');
}

async function open(page: Page) {
  await mockProxy(page, { pages });
  await page.goto('/');
  await page.getByLabel('News article link').fill(COURIER);
  await page.keyboard.press('Enter');
  await expect(page.locator('.stage-scaler .nc-headline')).toBeVisible();
  await settled(page);
}

const card = (page: Page) => page.locator('.stage-scaler .nc-card');

async function setDark(page: Page) {
  await page.locator('#section-style-head').click();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(card(page)).toHaveClass(/nc-theme-dark/);
  await settled(page);
}

test.describe('sharing and persistence (M10)', () => {
  test('the address bar carries the style and edits; a reload restores the exact card', async ({
    page,
  }) => {
    await open(page);
    await setDark(page);
    await page.getByLabel('Headline', { exact: true }).fill(EDITED);
    await expect(page.locator('.stage-scaler .nc-headline')).toHaveText(EDITED);

    // The debounced #s= sync lands in the URL without a navigation. Poll the decoded payload:
    // an earlier style-only sync may already have put a `#s=` in the address bar.
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const payload = location.hash.replace(/^#s=/, '');
          if (payload === '') return '';
          const b64 = payload.replaceAll('-', '+').replaceAll('_', '/');
          try {
            return atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
          } catch {
            return '';
          }
        }),
      )
      .toContain(EDITED);
    const shared = page.url();
    expect(shared).toContain(`?url=${encodeURIComponent(COURIER)}`);

    await page.reload();
    await expect(page.locator('.stage-scaler .nc-headline')).toHaveText(EDITED);
    await settled(page);
    await expect(card(page)).toHaveClass(/nc-theme-dark/);
    await expect(page.getByLabel('Headline', { exact: true })).toHaveValue(EDITED);

    // Without #s=, the last-used style (dark) is what a fresh load starts from.
    await page.goto(`/?url=${encodeURIComponent(COURIER)}`);
    await expect(page.locator('.stage-scaler .nc-headline')).toHaveText(HEADLINE);
    await settled(page);
    await expect(card(page)).toHaveClass(/nc-theme-dark/);
  });

  test('finished cards appear under Recent cards, reopen exactly, and can be cleared', async ({
    page,
  }) => {
    await open(page);
    await setDark(page);

    await page.getByRole('button', { name: 'New', exact: true }).click();
    await expect(page.getByLabel('News article link')).toBeVisible();
    const recent = page.locator('.recent-card');
    await expect(recent).toContainText(HEADLINE);
    // The thumbnail is captured after the entry lands; Safari/WebKit capture can take seconds.
    await expect(recent.locator('img.recent-thumb')).toBeVisible({ timeout: 20_000 });

    await recent.first().click();
    await expect(page.locator('.stage-scaler .nc-headline')).toHaveText(HEADLINE);
    await settled(page);
    await expect(card(page)).toHaveClass(/nc-theme-dark/);

    await page.getByRole('button', { name: 'New', exact: true }).click();
    await page.getByRole('button', { name: 'Clear history' }).click();
    await expect(page.locator('.recent-card')).toHaveCount(0);
    await expect(page.locator('.recents')).toBeHidden();
  });

  test('presets save, apply, export, import and delete', async ({ page }) => {
    await open(page);
    await setDark(page);

    await page.locator('#section-presets-head').click();
    await page.getByLabel('Preset name').fill('Lecture deck');
    await page.getByRole('button', { name: 'Save current' }).click();
    await expect(page.locator('.preset-note')).toContainText('Saved “Lecture deck”.');
    await expect(page.locator('.preset-row-name')).toHaveText('Lecture deck');

    // Change away, then apply the preset back.
    await page.getByRole('radio', { name: 'Light' }).click();
    await expect(card(page)).toHaveClass(/nc-theme-light/);
    await page.getByRole('button', { name: 'Apply preset Lecture deck' }).click();
    await expect(card(page)).toHaveClass(/nc-theme-dark/);

    // Export downloads the presets as JSON.
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export JSON' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('news-card-presets.json');
    const exported = JSON.parse(await readFile(await download.path(), 'utf8')) as {
      v: number;
      presets: Array<{ name: string; style: { theme: string } }>;
    };
    expect(exported.v).toBe(1);
    expect(exported.presets.map((p) => p.name)).toEqual(['Lecture deck']);
    expect(exported.presets[0]?.style.theme).toBe('dark');

    // Delete it, then import the same file back.
    await page.getByRole('button', { name: 'Delete preset Lecture deck' }).click();
    await expect(page.locator('.preset-row')).toHaveCount(0);
    await page.getByLabel('Import presets JSON file').setInputFiles({
      name: 'news-card-presets.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(exported)),
    });
    await expect(page.locator('.preset-row-name')).toHaveText('Lecture deck');
    await expect(page.locator('.preset-note')).toContainText('Imported 1 preset');

    // Presets persist across a reload too.
    await page.reload();
    await expect(page.locator('.stage-scaler .nc-headline')).toHaveText(HEADLINE);
    await settled(page);
    await page.locator('#section-presets-head').click();
    await expect(page.locator('.preset-row-name')).toHaveText('Lecture deck');
  });
});
