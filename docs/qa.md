# Manual QA checklist

Automated tests cover a lot (see `AGENTS.md`), but a few things need a real browser or a real slides app.
Tick a row when you have checked it, with the date and the browser or app version. Nothing below has been
ticked yet: the implementation was verified with Playwright's Chromium, Firefox and WebKit builds only.
The owner has live-tested each deployment from M8 through M10 (2026-12-11) and reported it working;
rows below stay unticked unless that specific check was confirmed.

## Automated quality gates (M11, 2026-12-11)

Measured in the M11 session; see `docs/decisions/0012-polish-v1.md` for the full §1.4 table.

| Gate                               | How                                                                                                  | Result                                            |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Initial JS ≤ 120 KB gzipped (§1.4) | `npm run build && npm run check:bundle` (also a CI step)                                             | 66.6 KB (snapdom capture library loads lazily)    |
| Lighthouse (landing)               | `lighthouse` against the built preview, performance + accessibility                                  | Performance 98, Accessibility 100 (local lab run) |
| axe audits                         | `tests/e2e/accessibility.spec.ts` — landing, editor, blocked state, Settings/help/manual dialogs     | 0 violations in Chromium, Firefox, WebKit         |
| i18n end to end                    | `tests/e2e/i18n.spec.ts` — Arabic/Hebrew RTL, Japanese, Italian ISO-8859-1 through the full pipeline | Passing in all three engines                      |

## Copy to the clipboard (PLAN.md §8.2, M5 acceptance)

| Browser (desktop)   | Check                                                                                                                                                                                                                                                            | Status |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Chrome              | **Copy image** puts a PNG on the clipboard; paste into a slide shows the card at 2×                                                                                                                                                                              | ☐      |
| Firefox (127+)      | Same. The Promise-valued `ClipboardItem` is created inside the click handler                                                                                                                                                                                     | ☐      |
| Safari (macOS)      | Same. This is the one most likely to differ: Safari only accepts an image that is handed to `ClipboardItem` as a Promise inside the gesture, and it may draw the first capture without some fonts or images (the app discards one warm-up capture, PLAN.md §8.1) | ☐      |
| Safari (macOS)      | Press Copy straight after the card appears (before the 600 ms pre-render): the picture must still be complete                                                                                                                                                    | ☐      |
| Any                 | Block clipboard access for the site: the "Copy the image" dialog appears with the picture and a working Download button                                                                                                                                          | ☐      |
| iOS / iPadOS Safari | Download or Share works at 2×; a 4× export of a tall card shows "(reduced)" under the preview (16.7 megapixel canvas limit)                                                                                                                                      | ☐      |

Automated: Chromium reads the clipboard back and checks the PNG and its size (`tests/e2e/export.spec.ts`);
Firefox and WebKit only check that Copy either succeeds or opens the fallback dialog, because tests cannot
read their clipboard.

## Pasting into slides

| App                    | Check                                                                                                                       | Status |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------ |
| Google Slides (Chrome) | Paste: the card keeps its rounded, transparent corners on a light and on a dark slide                                       | ☐      |
| PowerPoint for Mac     | Paste, then resize: no jagged edges at 2×. Alt text from "Copy alt text" arrives with the picture (extra E4, not built yet) | ☐      |
| PowerPoint for Windows | Paste from Chrome and from Edge                                                                                             | ☐      |
| Keynote                | Paste: transparency is kept                                                                                                 | ☐      |

## Export

| Check                                                                                                                                                                                       | Status |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 4× export of a 16:9 card (4800 × 2700) opens and looks sharp                                                                                                                                | ☐      |
| JPEG export of a Dark or Paper card has no white edges (it is filled with the card colour)                                                                                                  | ☐      |
| WebP export (Chrome, Safari 17+) opens in Preview and in a browser; Firefox does not offer it (snapdom's WebP export does not finish there, see the comment in `web/src/export/capture.ts`) | ☐      |
| Frame with the "Blurred image" backdrop, shadow "Strong": no banding at 2×                                                                                                                  | ☐      |

## Live sites

| Check                                                                                                                                     | Status |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Paste five articles from outlets you read; headline, outlet, date and image are right                                                     | ☐      |
| The bookmarklet works on a live Economist article in Chrome and in Safari (M6 acceptance)                                                 | ☐      |
| The same on a live Guardian, NYT and FT article, and in Firefox                                                                           | ☐      |
| `npm run smoke -- --proxy <deployed proxy>` report has no surprises after the first deploy                                                | ☐      |
| The example Reddit post (`scripts/smoke-urls.txt`) on the deployed site gives the headline, subreddit, author, logo and the Reddit banner | ☐      |
| A link from Reddit's Share button opens the right post, or shows the share-link message                                                   | ☐      |
| A `redd.it` short link shows the message asking for the full address                                                                      | ☐      |
| A post on a user's profile (`/user/<name>/comments/…`) makes a card (not tried yet)                                                       | ☐      |
| The bookmarklet on a Reddit post: note which of title, text, date and picture come out right (not tuned for Reddit yet)                   | ☐      |

## Keyboard and accessibility

| Check                                                                                                                                      | Status |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| Whole flow with the keyboard only in Chrome, Firefox and Safari (Safari needs "Press Tab to highlight each item" turned on, or Option+Tab) | ☐      |
| VoiceOver reads the preview as a picture with the generated alt text and announces toasts                                                  | ☐      |

## Fallbacks (PLAN.md §11, M6)

Automated: the bookmarklet code from the install dialog is run on a served article page in Chromium,
Firefox and WebKit and the card appears (`tests/e2e/fallbacks.spec.ts`); so are the blocked → paste flow,
a dropped `.html` file and manual mode. What tests cannot do is use a real bookmark or a real site.

| Check                                                                                                                                        | Status |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Chrome / Edge: drag "Make news card" from the dialog to the bookmarks bar, open a live article, click it: the card appears here              | ☐      |
| Safari (macOS): same, dragging to the Favorites bar                                                                                          | ☐      |
| Firefox: same. On a site with a strict Content-Security-Policy the bookmark may do nothing; the dialog says to use Paste page source instead | ☐      |
| iOS Safari: bookmark any page, edit it, paste the code from **Copy code** as the address; run it from the bookmarks list on an article       | ☐      |
| A paywalled or bot-protected article (Economist, FT, NYT) read with the bookmarklet gives headline, subtitle and date                        | ☐      |
| View Source (Ctrl/⌘ U) → select all → paste into **Paste page source**: card appears; the address is found without typing it                 | ☐      |
| Save the page as "Webpage, HTML only" and drop the file on the landing page and on a card: the paste dialog opens with the file ready        | ☐      |
| Start from scratch with an outlet picked: logo and colours arrive; with no link, the card prints no address                                  | ☐      |
| A blocked link (for example an Economist article) shows the message with three actions and no card; Copy and Download are not offered        | ☐      |
