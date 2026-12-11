// localStorage persistence (PLAN.md §10). Every access is wrapped: the app works without
// storage (private mode, quota, disabled cookies). Settings (M9), the last-used style and
// named presets (M10); history lives in IndexedDB (state/history.ts).
import { type CardStyle, defaultStyle } from '../render/style.ts';
import { sanitiseStyle } from './share.ts';
export interface PrivacySettings {
  /** Internet Archive fallback for blocked pages (default on, §5.8). */
  wayback: boolean;
  /** Discover feeds from the outlet homepage (default on, §5.8). */
  feedDiscovery: boolean;
  /** Google favicon fallback for logos (default off: a third party, §6.2). */
  googleFavicon: boolean;
}

export const DEFAULT_SETTINGS: PrivacySettings = {
  wayback: true,
  feedDiscovery: true,
  googleFavicon: false,
};

const SETTINGS_KEY = 'ncm.v1.settings';

export function loadSettings(): PrivacySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PrivacySettings>;
    return {
      wayback: typeof parsed.wayback === 'boolean' ? parsed.wayback : DEFAULT_SETTINGS.wayback,
      feedDiscovery:
        typeof parsed.feedDiscovery === 'boolean'
          ? parsed.feedDiscovery
          : DEFAULT_SETTINGS.feedDiscovery,
      googleFavicon:
        typeof parsed.googleFavicon === 'boolean'
          ? parsed.googleFavicon
          : DEFAULT_SETTINGS.googleFavicon,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: PrivacySettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable: the settings simply do not persist.
  }
}

// ---- Last-used style and presets -----------------------------------------------------------

const STYLE_KEY = 'ncm.v1.style';
const PRESETS_KEY = 'ncm.v1.presets';

/** The style carried into the next card. Missing or corrupt data means the factory style. */
export function loadStyle(): CardStyle {
  try {
    const raw = localStorage.getItem(STYLE_KEY);
    if (!raw) return defaultStyle();
    return sanitiseStyle(JSON.parse(raw) as unknown, defaultStyle());
  } catch {
    return defaultStyle();
  }
}

export function saveStyle(style: CardStyle): void {
  try {
    const { autoShown: _transient, ...rest } = sanitiseStyle(style, defaultStyle());
    localStorage.setItem(STYLE_KEY, JSON.stringify(rest));
  } catch {
    // Storage unavailable: the style simply is not remembered.
  }
}

export interface Preset {
  name: string;
  style: CardStyle;
}

export const MAX_PRESETS = 50;
const MAX_PRESET_NAME = 60;

function cleanPresets(raw: unknown): Preset[] {
  if (!Array.isArray(raw)) return [];
  const byName = new Map<string, Preset>();
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { name, style } = entry as { name?: unknown; style?: unknown };
    if (typeof name !== 'string') continue;
    const trimmed = name.trim().slice(0, MAX_PRESET_NAME);
    if (trimmed === '') continue;
    byName.set(trimmed, { name: trimmed, style: sanitiseStyle(style, defaultStyle()) });
  }
  return [...byName.values()].slice(0, MAX_PRESETS);
}

export function loadPresets(): Preset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    return cleanPresets(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

function storePresets(presets: Preset[]): Preset[] {
  const clean = cleanPresets(presets);
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(clean));
  } catch {
    // Storage unavailable: presets simply do not persist.
  }
  return clean;
}

/** Adds or replaces a preset of this name. Returns the stored list. */
export function savePreset(name: string, style: CardStyle): Preset[] {
  const clean = name.trim().slice(0, MAX_PRESET_NAME);
  if (clean === '') return loadPresets();
  const others = loadPresets().filter((p) => p.name !== clean);
  return storePresets([{ name: clean, style }, ...others]);
}

export function deletePreset(name: string): Preset[] {
  return storePresets(loadPresets().filter((p) => p.name !== name));
}

/** The export file: `{ v: 1, presets: [...] }` as pretty JSON. */
export function exportPresetsJson(presets: Preset[]): string {
  return JSON.stringify({ v: 1, presets: cleanPresets(presets) }, null, 2);
}

export type ImportResult = { ok: true; presets: Preset[] } | { ok: false; error: string };

/** Parses an exported presets file (or a single `{ v, name, style }` preset). */
export function importPresetsJson(text: string): ImportResult {
  if (text.length > 200_000)
    return { ok: false, error: 'That file is too large to be a presets file.' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file isn’t valid JSON.' };
  }
  if (typeof parsed !== 'object' || parsed === null)
    return { ok: false, error: 'That file doesn’t look like a presets export.' };
  const record = parsed as Record<string, unknown>;
  if (record.v !== 1) return { ok: false, error: 'This presets file is from a different version.' };
  const list = Array.isArray(record.presets)
    ? record.presets
    : typeof record.name === 'string'
      ? [{ name: record.name, style: record.style }]
      : null;
  if (!list) return { ok: false, error: 'That file doesn’t look like a presets export.' };
  const presets = cleanPresets(list);
  if (presets.length === 0)
    return { ok: false, error: 'No usable presets were found in that file.' };
  return { ok: true, presets };
}
