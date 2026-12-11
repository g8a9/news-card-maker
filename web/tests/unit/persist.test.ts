// Persistence (PLAN.md §10): privacy settings (M9), last-used style and presets (M10).
import { beforeEach, describe, expect, it } from 'vitest';
import { defaultStyle } from '../../src/render/style.ts';
import {
  DEFAULT_SETTINGS,
  deletePreset,
  exportPresetsJson,
  importPresetsJson,
  loadPresets,
  loadSettings,
  loadStyle,
  savePreset,
  saveSettings,
  saveStyle,
} from '../../src/state/persist.ts';

beforeEach(() => localStorage.clear());

describe('loadSettings / saveSettings', () => {
  it('defaults when nothing is stored', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({
      wayback: true,
      feedDiscovery: true,
      googleFavicon: false,
    });
  });

  it('round-trips through localStorage', () => {
    saveSettings({ wayback: false, feedDiscovery: true, googleFavicon: true });
    expect(loadSettings()).toEqual({ wayback: false, feedDiscovery: true, googleFavicon: true });
  });

  it('falls back to defaults for corrupt or partial data', () => {
    localStorage.setItem('ncm.v1.settings', '{not json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);

    localStorage.setItem('ncm.v1.settings', JSON.stringify({ wayback: false, extra: 1 }));
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, wayback: false });

    localStorage.setItem('ncm.v1.settings', JSON.stringify({ wayback: 'yes' }));
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe('loadStyle / saveStyle', () => {
  it('defaults when nothing is stored', () => {
    expect(loadStyle()).toEqual(defaultStyle());
  });

  it('round-trips a modified style, without the transient autoShown', () => {
    const style = defaultStyle();
    style.theme = 'dark';
    style.size = { preset: '4:3', width: 1200, height: 900 };
    style.autoShown = ['kicker'];
    saveStyle(style);
    const loaded = loadStyle();
    expect(loaded.theme).toBe('dark');
    expect(loaded.size).toEqual({ preset: '4:3', width: 1200, height: 900 });
    expect(loaded.autoShown).toBeUndefined();
  });

  it('falls back to defaults for corrupt or hostile data', () => {
    localStorage.setItem('ncm.v1.style', '{nope');
    expect(loadStyle()).toEqual(defaultStyle());
    localStorage.setItem('ncm.v1.style', JSON.stringify({ theme: 'evil', radius: 999 }));
    expect(loadStyle().theme).toBe('light');
    expect(loadStyle().radius).toBe(4);
  });
});

describe('presets', () => {
  const darkStyle = () => {
    const s = defaultStyle();
    s.theme = 'dark';
    return s;
  };

  it('saves, replaces same-name and deletes', () => {
    savePreset('Lecture deck', darkStyle());
    savePreset('Social', defaultStyle());
    expect(
      loadPresets()
        .map((p) => p.name)
        .sort(),
    ).toEqual(['Lecture deck', 'Social']);

    const paper = defaultStyle();
    paper.theme = 'paper';
    savePreset('Lecture deck', paper);
    const replaced = loadPresets().find((p) => p.name === 'Lecture deck');
    expect(loadPresets()).toHaveLength(2);
    expect(replaced?.style.theme).toBe('paper');

    deletePreset('Social');
    expect(loadPresets().map((p) => p.name)).toEqual(['Lecture deck']);
  });

  it('export/import round-trips', () => {
    savePreset('Lecture deck', darkStyle());
    const text = exportPresetsJson(loadPresets());
    localStorage.clear();
    expect(loadPresets()).toEqual([]);
    const result = importPresetsJson(text);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.presets).toHaveLength(1);
      expect(result.presets[0]?.name).toBe('Lecture deck');
      expect(result.presets[0]?.style.theme).toBe('dark');
    }
  });

  it('imports a single-preset file and rejects junk with a reason', () => {
    const single = importPresetsJson(
      JSON.stringify({ v: 1, name: 'Solo', style: { theme: 'mono' } }),
    );
    expect(single.ok && single.presets[0]?.style.theme).toBe('mono');

    expect(importPresetsJson('{not json')).toEqual({
      ok: false,
      error: "That file isn't valid JSON.",
    });
    expect(importPresetsJson(JSON.stringify({ v: 2, presets: [] })).ok).toBe(false);
    expect(importPresetsJson(JSON.stringify({ v: 1, presets: [{ nope: true }] })).ok).toBe(false);
    expect(importPresetsJson(JSON.stringify([1, 2, 3])).ok).toBe(false);
  });

  it('survives corrupt stored data', () => {
    localStorage.setItem('ncm.v1.presets', '[]]broken');
    expect(loadPresets()).toEqual([]);
    localStorage.setItem(
      'ncm.v1.presets',
      JSON.stringify([{ name: 'Ok', style: { theme: 'dark' } }, { name: 7 }, null]),
    );
    expect(loadPresets()).toHaveLength(1);
    expect(loadPresets()[0]?.style.theme).toBe('dark');
  });
});
