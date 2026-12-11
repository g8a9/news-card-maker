// E2: the QR code on the card encodes the article URL, generated locally (no service), and the
// exported PNG still scans at 1× and 2× — proven here by decoding the downloads with jsQR.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, type Page, test } from '@playwright/test';
import { fixture, mockProxy } from './helpers.ts';

const COURIER =
  'https://www.thecourier.test/transport/2026/nov/06/council-approves-harbour-tram-line';
const pages = { [COURIER]: { body: fixture('courier-like-overlay.html') } };
const jsqrPath = createRequire(import.meta.url).resolve('jsqr');

async function settled(page: Page) {
  await expect(page.locator('#app')).toHaveAttribute('data-pipeline', 'done');
  await expect(page.locator('.stage')).toHaveAttribute('data-rendering', 'false');
}

async function downloadPng(page: Page): Promise<Buffer> {
  const waiting = page.waitForEvent('download');
  await page.locator('#download-btn').click();
  await page.getByRole('menuitem', { name: 'PNG' }).click();
  const download = await waiting;
  return readFileSync((await download.path()) as string);
}

async function decodeQr(page: Page, png: Buffer): Promise<string | null> {
  // Decode on a blank page: the app's CSP (script-src 'self') rightly refuses injected scripts
  // on the app page itself, and jsQR must never be part of the shipped bundle.
  const decodePage = await page.context().newPage();
  try {
    await decodePage.addScriptTag({ path: jsqrPath });
    const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
    return await decodePage.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const jsQR = (window as unknown as { jsQR: typeof import('jsqr').default }).jsQR;
      return jsQR(imageData.data, imageData.width, imageData.height)?.data ?? null;
    }, dataUrl);
  } finally {
    await decodePage.close();
  }
}

test.describe('QR code (E2)', () => {
  test('toggle shows the plate, and exports scan at 1× and 2×', async ({ page }) => {
    await mockProxy(page, { pages });
    await page.goto('/');
    await page.getByLabel('News article link').fill(COURIER);
    await page.keyboard.press('Enter');
    await expect(page.locator('.stage-scaler .nc-headline')).toBeVisible();
    await settled(page);
    await expect(page.locator('.stage-scaler .nc-qr')).toHaveCount(0);

    await page.getByRole('switch', { name: 'QR code' }).click();
    await settled(page);
    await expect(page.locator('.stage-scaler .nc-qr svg')).toBeVisible();

    await page.locator('#section-export-head').click();
    await page.getByRole('radio', { name: '1×' }).click();
    await settled(page);
    expect(await decodeQr(page, await downloadPng(page))).toBe(COURIER);

    await page.getByRole('radio', { name: '2×' }).click();
    await settled(page);
    expect(await decodeQr(page, await downloadPng(page))).toBe(COURIER);
  });
});
