import { expect, type Page, test } from '@playwright/test';
import { CANONICAL, OEMBED_REPLY, TITLE } from '../fixtures/reddit.ts';
import { mockProxy, type PageReply } from './helpers.ts';

const OEMBED = `https://www.reddit.com/oembed?url=${encodeURIComponent(CANONICAL)}`;
const NOTE =
  "Reddit only shares the title from a link. For the post's text and date, open the post and use the bookmarklet.";
const UNAVAILABLE =
  "Reddit didn't share this post. It may be removed, private or age-restricted. Open it and use the bookmarklet, or paste the page source.";
const COMMENT = 'This link points to a comment. The card shows its post.';

/** Pastes a link with the proxy answering Reddit's embed endpoint with `reply`. */
async function paste(
  page: Page,
  url: string,
  reply: PageReply = { body: JSON.stringify(OEMBED_REPLY), type: 'application/json' },
) {
  const mock = await mockProxy(page, { pages: { [OEMBED]: reply } });
  await page.goto('/');
  await page.getByLabel('News article link').fill(url);
  await page.keyboard.press('Enter');
  return mock;
}

test("a Reddit link gets a quick card from Reddit's embed endpoint", async ({ page }) => {
  const mock = await paste(page, CANONICAL);
  const card = page.locator('.stage-scaler');
  await expect(card.locator('.nc-headline')).toHaveText(TITLE);
  // As Reddit writes it: the section label's capitals don't apply to a subreddit's name.
  await expect(card.locator('.nc-kicker')).toHaveText('r/CardMakers', { useInnerText: true });
  await expect(card.locator('.nc-authors')).toContainText('u/slide_smith');
  await expect(card.locator('.nc-site')).toHaveText('Reddit');
  await expect(page.locator('.banner-text')).toHaveText(NOTE);
  expect(mock.textRequests).toEqual([OEMBED]);
});

test('a comment link shows its post and says so', async ({ page }) => {
  await paste(page, `${CANONICAL}k9x8y7z/`);
  await expect(page.locator('.stage-scaler .nc-headline')).toHaveText(TITLE);
  await expect(page.getByText(COMMENT)).toBeVisible();
});

test('an unavailable Reddit post explains what to do', async ({ page }) => {
  await paste(page, CANONICAL, { status: 404, body: '{}', type: 'application/json' });
  await expect(page.getByText(UNAVAILABLE)).toBeVisible();
});
