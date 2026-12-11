// QR code linking to the article (PLAN.md §15 E2): generated locally with `uqr` — no service,
// no network. The module matrix becomes one SVG path of horizontal runs (one element, crisp at
// any export scale); the quiet zone is the white plate's padding in card.css, so it scans on
// any card theme.
import { encode } from 'uqr';
import { svg } from './h.ts';

/** Longest URL worth encoding; beyond this the plate would need a very dense code. */
const MAX_QR_URL_LENGTH = 2048;

/** The QR SVG for a URL, or null when there is nothing (safely) to encode. */
export function qrSvg(url: string): SVGElement | null {
  const target = url.trim();
  if (target === '' || target.length > MAX_QR_URL_LENGTH) return null;
  if (!/^https?:\/\//i.test(target)) return null;
  let size: number;
  let data: boolean[][];
  try {
    const encoded = encode(target, { ecc: 'M', border: 0 });
    size = encoded.size;
    data = encoded.data;
  } catch {
    return null;
  }
  let d = '';
  for (let y = 0; y < size; y++) {
    const row = data[y] as boolean[];
    let runStart = -1;
    for (let x = 0; x <= size; x++) {
      const on = x < size && row[x] === true;
      if (on && runStart === -1) runStart = x;
      if (!on && runStart !== -1) {
        const len = x - runStart;
        d += `M${runStart} ${y}h${len}v1h${-len}Z`;
        runStart = -1;
      }
    }
  }
  return svg(
    'svg',
    {
      viewBox: `0 0 ${size} ${size}`,
      class: 'nc-qr-svg',
      'aria-hidden': 'true',
      focusable: 'false',
      'shape-rendering': 'crispEdges',
    },
    svg('path', { d, fill: '#000000' }),
  );
}
