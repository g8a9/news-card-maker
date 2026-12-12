// E4: Copy alt text and Copy citation (per format) put the right strings on the clipboard.
// Read-back needs Chromium (Firefox/WebKit cannot read the clipboard from tests), mirroring
// the copy tests in export.spec.ts.
import { expect, type Page, test } from '@playwright/test';
import { fixture, mockProxy } from './helpers.ts';

const COURIER =
  'https://www.thecourier.test/transport/2026/nov/06/council-approves-harbour-tram-line';
const HEADLINE = 'Council approves harbour tram line after late vote';
const pages = { [COURIER]: { body: fixture('courier-like-overlay.html') } };

async function settled(page: Page) {
  await expect(page.locator('#app')).toHaveAttribute('data-pipeline', 'done');
  await expect(page.locator('.stage')).toHaveAttribute('data-rendering', 'false');
}

async function openCard(page: Page) {
  await mockProxy(page, { pages });
  await page.goto('/');
  await page.getByLabel('News article link').fill(COURIER);
  await page.keyboard.press('Enter');
  await expect(page.locator('.stage-scaler .nc-headline')).toHaveText(HEADLINE);
  await settled(page);
}

test.describe('copy citation and alt text (E4)', () => {
  test('the ⋯ menu copies alt text and citations to the clipboard', async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'only Chromium lets a test read the clipboard back');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openCard(page);

    await page.locator('#more-btn').click();
    await page.getByRole('menuitem', { name: 'Copy alt text' }).click();
    await expect(page.getByText('Copied alt text')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      `News headline from The Courier: “${HEADLINE}” (Nov 6, 2026)`,
    );

    // The Copy link button puts the shareable URL (with #s= state) on the clipboard.
    await page.getByRole('button', { name: 'Copy link to this card' }).click();
    await expect(page.getByText('Link copied')).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain(`?url=${encodeURIComponent(COURIER)}`);
    expect(link).toContain('#s=');

    // Copy link / Copy citation are action-bar buttons now, not ⋯ menu items.
    await expect(page.getByRole('button', { name: 'Copy link to this card' })).toBeVisible();
    await page.locator('#more-btn').click();
    await expect(page.getByRole('menuitem', { name: 'Copy link to this card' })).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: 'Copy citation…' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Copy citation…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Copy citation' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'APA 7' }).click();
    await expect(page.getByText('Copied APA 7 citation')).toBeVisible();
    await expect(dialog).toBeHidden();
    const apa = await page.evaluate(() => navigator.clipboard.readText());
    expect(apa).toContain('Roe, J. (2026).');
    expect(apa).toContain(HEADLINE);
    expect(apa).toContain(COURIER);

    await page.getByRole('button', { name: 'Copy citation…' }).click();
    await page
      .getByRole('dialog', { name: 'Copy citation' })
      .getByRole('button', { name: 'BibTeX' })
      .click();
    const bib = await page.evaluate(() => navigator.clipboard.readText());
    expect(bib.startsWith('@online{roe2026council,')).toBe(true);
    expect(bib).toContain(`url = {${COURIER}}`);
    expect(bib).toMatch(/urldate = \{\d{4}-\d{2}-\d{2}\}/);
  });
});
