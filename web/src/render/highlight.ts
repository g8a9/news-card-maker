// Headline highlighting (PLAN.md §15 E3): `==text==` in the headline renders as a marker
// highlight. Parsing is pure text splitting — the markers are never treated as markup.

export interface HighlightSegment {
  text: string;
  marked: boolean;
}

/**
 * Splits a headline into plain and highlighted segments. Rules: the first `==` opens, the next
 * `==` closes; an empty pair (`====`) or an unmatched `==` stays literal text.
 */
export function splitHighlight(text: string): HighlightSegment[] {
  const segments: HighlightSegment[] = [];
  let rest = text;
  while (rest.length > 0) {
    const open = rest.indexOf('==');
    if (open === -1) {
      segments.push({ text: rest, marked: false });
      break;
    }
    const close = rest.indexOf('==', open + 2);
    if (close === -1 || close === open + 2) {
      // Unmatched or empty: keep everything up to and including this `==` as literal text.
      segments.push({ text: rest.slice(0, open + 2), marked: false });
      rest = rest.slice(open + 2);
      continue;
    }
    if (open > 0) segments.push({ text: rest.slice(0, open), marked: false });
    segments.push({ text: rest.slice(open + 2, close), marked: true });
    rest = rest.slice(close + 2);
  }
  const merged: HighlightSegment[] = [];
  for (const seg of segments) {
    if (seg.text === '') continue;
    const last = merged.at(-1);
    if (last && last.marked === seg.marked) last.text += seg.text;
    else merged.push({ ...seg });
  }
  return merged;
}

/** The plain text of a headline with highlight markers applied (for alt text and speech). */
export function plainHeadline(text: string): string {
  return splitHighlight(text)
    .map((s) => s.text)
    .join('');
}
