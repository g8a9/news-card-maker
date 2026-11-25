# 0008: Reddit posts (v0.2, link cards)

- **Status:** accepted, 2026-11-25
- **Plan reference:** §5.8 (adapters), §11 (bookmarklet), §12 (hard rules). Design:
  `docs/superpowers/specs/2026-11-25-reddit-posts-design.md`.

Reddit answers apps with a bot check instead of the post page, and its data API needs approval. We never
try to get past the check (§12 rule 2).

## Decisions

1. **Links are read from Reddit's embed endpoint, through the proxy.** `https://www.reddit.com/oembed`
   gives the title, author and subreddit but sends no CORS headers, so the browser can't call it
   directly. The proxy and the CSP are unchanged. The reply has no text, date or picture, so the card is
   partial.
2. **No automatic picture.** The embed reply has none, and Reddit's preview image for a text post is only
   the title printed on a picture.
3. **The bot-check page counts as blocked.** A page with no structured title that carries
   `name="js_challenge"` is a challenge.
4. **Share and comment links.** A share link is read once to learn where it redirects. A comment link
   gives the card of its post, with a notice. A real share link has not been tried yet.
5. **v0.2 has link cards only.** The page route (bookmarklet and pasted source) isn't built, because it
   needs a saved copy of a real post page to model, and none has been examined. The partial-card banner
   therefore points to the panel instead of promising the text and date from the bookmarklet; the
   design's sentence comes back with that work. The subtitle will then be Reddit's own preview text, the
   same a link preview shows (§12 rule 3). Until then, any card read from a Reddit page runs through the
   generic extractor and carries a banner: "Reddit pages aren't fully supported yet. Check the headline,
   picture and date before citing."

## Where the build departed from the design

6. **Short links ask for the full address.** The design reads `redd.it/<id>` as
   `reddit.com/comments/<id>/`. The embed endpoint refuses that form, and `redd.it` itself (HTTP 400,
   checked 2026-11-25); it needs the subreddit. Finding it would mean opening the post page, which the
   design allows for share links only, so nothing is requested and the app says what to do.
7. **The card's address is built, not copied.** The design has the canonical form; the plan took the
   reply's link as it was. The address is now made from the pasted post id, the subreddit as Reddit
   spells it and the slug (from the pasted link, else from the reply's link to the same post).
8. **The subreddit and author are switched on for Reddit cards.** New cards hide the section label and
   the byline, so with no Reddit style defaults the card showed neither. The registry's `defaults.show`
   switches the two on for Reddit cards only. They are switched off again for the next card, and theme,
   layout and font stay the user's. Switching one off on a Reddit card does not carry over to the next
   Reddit card.
9. **A subreddit keeps its capitals.** Section labels are set in capitals; labels that start with `r/` or
   `u/` are not.
10. **Smaller calls.** A post on a user's profile shows `u/<name>` as its section. A rate limit on a share
    link is reported as a rate limit. The weekly Smoke run counts a Reddit link card as good without a
    picture or a date.
