// Web-app manifest fetching (PLAN.md §6.5): the manifest's theme_color often carries the real
// brand colour when the meta tag is black or white (404 Media), and its largest icon is a logo
// candidate (§6.2). Fetched through the proxy like any other text; failures are silent.
import { type FetchOptions, fetchText } from './proxy.ts';

export interface ManifestIcon {
  url: string;
  /** Largest declared dimension in px, or 0 when the manifest declares none/"any". */
  size: number;
  purpose: string;
}

export interface ManifestInfo {
  name?: string;
  shortName?: string;
  themeColor?: string;
  backgroundColor?: string;
  icons: ManifestIcon[];
}

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;

function iconSize(sizes: unknown): number {
  if (typeof sizes !== 'string') return 0;
  let best = 0;
  for (const part of sizes.toLowerCase().split(/\s+/)) {
    const m = /^(\d+)x(\d+)$/.exec(part);
    if (m) best = Math.max(best, Number(m[1]), Number(m[2]));
  }
  return best;
}

/** Parses manifest JSON; icon URLs resolve against the manifest's own URL (§6.2). */
export function parseManifest(text: string, manifestUrl: string): ManifestInfo | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const root = parsed as Record<string, unknown>;
  const icons: ManifestIcon[] = [];
  if (Array.isArray(root.icons)) {
    for (const entry of root.icons) {
      if (!entry || typeof entry !== 'object') continue;
      const icon = entry as Record<string, unknown>;
      const src = str(icon.src);
      if (!src) continue;
      let url: string;
      try {
        url = new URL(src, manifestUrl).href;
      } catch {
        continue;
      }
      if (!/^https?:\/\//i.test(url)) continue;
      icons.push({
        url,
        size: iconSize(icon.sizes),
        purpose: (str(icon.purpose) ?? 'any').toLowerCase(),
      });
    }
  }
  return {
    name: str(root.name),
    shortName: str(root.short_name),
    themeColor: str(root.theme_color),
    backgroundColor: str(root.background_color),
    icons,
  };
}

/** Fetches and parses one manifest through the proxy. Null on any failure. */
export async function fetchManifest(
  proxy: string,
  manifestUrl: string,
  options: FetchOptions = {},
): Promise<ManifestInfo | null> {
  try {
    const result = await fetchText(proxy, manifestUrl, { ...options, timeoutMs: 6_000 });
    if (result.upstreamStatus !== 200) return null;
    const text = new TextDecoder().decode(result.bytes.slice(0, 512_000));
    return parseManifest(text, result.finalUrl);
  } catch {
    return null;
  }
}
