# 0007: Phases 2 and 3 are postponed and tracked as GitHub issues

- **Status:** accepted, 2026-11-25
- **Plan reference:** §15 (Phase 2, Phase 3), E10

Phase 1 (M0–M7) has been live since 2026-11-11, with the site at https://cards.gattanasio.cc and the proxy
at https://api.gattanasio.cc. The owner wants Reddit links supported next, ahead of the rest of the plan.

## Changes

1. **Phases 2 and 3 move to future releases.** Each item is a GitHub issue that a new session can start
   from. Every issue gives the reason for the work, its scope, the acceptance criteria from §15, the
   PLAN.md sections and current files to start from, notes from Phase 1, and a "done when" checklist.
   - M8–M11 are [#1–#4](https://github.com/g8a9/news-card-maker/milestone/1), in milestone `v1.0`, with
     the label `phase-2`.
   - E1–E10 are [#5–#14](https://github.com/g8a9/news-card-maker/milestone/2), in milestone `v1.1`, with
     the label `phase-3`.
2. **PLAN.md stays the design; the issues track status.** §15 links each item to its issue. When an item
   lands, close the issue and, as before, tick §15 and add the `CHANGELOG.md` line.
3. **Reddit leaves E10 and comes first.** Reddit posts are planned for `v0.2`, with their own design doc
   and implementation plan under `docs/superpowers/`. E10 (#14) keeps YouTube, arXiv, Wikipedia and the
   generic oEmbed source.
