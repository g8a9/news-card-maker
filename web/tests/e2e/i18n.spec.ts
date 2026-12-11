// i18n through the whole pipeline (PLAN.md §14, M11): RTL articles, CJK headlines and a
// Latin-1 page must extract and render in the editor with the right text, language and direction.
// (The dev gallery already renders these fixtures; this exercises fetch → extract → render.)
import { expect, type Page, test } from '@playwright/test';
import { fixture, mockProxy } from './helpers.ts';

async function settled(page: Page) {
  await expect(page.locator('#app')).toHaveAttribute('data-pipeline', 'done');
  await expect(page.locator('.stage')).toHaveAttribute('data-rendering', 'false');
}

interface I18nCase {
  name: string;
  url: string;
  fixture: string;
  headline: string;
  dir: 'ltr' | 'rtl';
  type?: string;
}

const CASES: I18nCase[] = [
  {
    name: 'Arabic (RTL)',
    url: 'https://www.alakhbar.test/news/2026/11/06/economy-1',
    fixture: 'arabic-rtl.html',
    headline: 'ارتفاع أسعار النفط بعد قرار المنتجين',
    dir: 'rtl',
  },
  {
    name: 'Hebrew (RTL)',
    url: 'https://news.example.test/il/2026/11/06/item',
    fixture: 'hebrew-rtl.html',
    headline: 'הממשלה אישרה את התקציב החדש',
    dir: 'rtl',
  },
  {
    name: 'Japanese',
    url: 'https://www.itnews.test/articles/2611/06/news042.html',
    fixture: 'itmedia-like-japanese.html',
    headline: '国産ロボット掃除機、新モデルで障害物検知を大幅強化',
    dir: 'ltr',
  },
  {
    name: 'Italian in ISO-8859-1',
    url: 'https://www.corriera.test/cronache/26_novembre_06/citta-ponte-chiuso-1234.shtml',
    fixture: 'corriera-like-latin1.html',
    headline: 'Città, il ponte resta chiuso fino a marzo',
    dir: 'ltr',
    type: 'text/html; charset=ISO-8859-1',
  },
];

test.describe('i18n articles end to end', () => {
  for (const c of CASES) {
    test(c.name, async ({ page }) => {
      await mockProxy(page, {
        pages: { [c.url]: { body: fixture(c.fixture), type: c.type } },
      });
      await page.goto('/');
      await page.getByLabel('News article link').fill(c.url);
      await page.keyboard.press('Enter');
      await expect(page.locator('.stage-scaler .nc-headline')).toHaveText(c.headline);
      await settled(page);
      const card = page.locator('.stage-scaler .nc-card');
      await expect(card).toHaveAttribute('dir', c.dir);
      // The headline field in the panel carries the same text (no mojibake anywhere).
      await expect(page.getByLabel('Headline', { exact: true })).toHaveValue(c.headline);
    });
  }
});
