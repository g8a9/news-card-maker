// Web-app manifest parsing (PLAN.md §6.2, §6.5, M8).
import { describe, expect, it } from 'vitest';
import { parseManifest } from '../../src/net/manifest.ts';

describe('parseManifest', () => {
  it('parses colours and resolves icons against the manifest URL', () => {
    const info = parseManifest(
      JSON.stringify({
        name: 'Example News',
        short_name: 'Example',
        theme_color: '#E50B4F',
        background_color: '#000000',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', purpose: 'any maskable' },
          { src: 'data:image/png;base64,AAAA', sizes: 'any' },
          { src: 'https://cdn.example.com/a.png', purpose: 'monochrome' },
        ],
      }),
      'https://www.example.com/app/manifest.webmanifest',
    );
    expect(info?.name).toBe('Example News');
    expect(info?.themeColor).toBe('#E50B4F');
    expect(info?.backgroundColor).toBe('#000000');
    expect(info?.icons).toEqual([
      { url: 'https://www.example.com/icon-192.png', size: 192, purpose: 'any' },
      { url: 'https://www.example.com/app/icons/icon-512.png', size: 512, purpose: 'any maskable' },
      { url: 'https://cdn.example.com/a.png', size: 0, purpose: 'monochrome' },
    ]);
  });

  it('returns null for non-JSON and non-object manifests', () => {
    expect(
      parseManifest('<html>nope</html>', 'https://www.example.com/manifest.webmanifest'),
    ).toBeNull();
    expect(
      parseManifest('"just a string"', 'https://www.example.com/manifest.webmanifest'),
    ).toBeNull();
  });

  it('tolerates missing fields', () => {
    const info = parseManifest('{}', 'https://www.example.com/manifest.webmanifest');
    expect(info).toEqual({ icons: [] });
  });
});
