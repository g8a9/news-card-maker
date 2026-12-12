// Prepares the pre-baked assets a card needs (PLAN.md §6.4, §7.6, §8.4): a grayscale or dimmed
// image, a recoloured logo, a blurred frame backdrop. Everything is a canvas-derived data URL, so the
// exported PNG never depends on CSS filters or masks.
import { bakeDuotone, bakeImage, blurredBackdrop, duotoneColorsFor } from '../brand/imagefx.ts';
import { chooseTreatment, isSvgLogo, logoStats, recolorLogo } from '../brand/logo.ts';
import { imageClusters } from '../brand/palette.ts';
import { buildTheme } from '../brand/theme.ts';
import type { Outlet } from '../core/registry.ts';
import { type ArticleModel, effective } from '../core/types.ts';
import type { RenderAssets } from './parts.ts';
import type { CardStyle } from './style.ts';

export async function prepareAssets(
  article: ArticleModel,
  style: CardStyle,
  outlet?: Outlet | null,
): Promise<RenderAssets> {
  const assets: RenderAssets = {};
  const image = effective(article.fields.image);
  const logo = effective(article.fields.logo);
  let imagePalette = image?.palette;
  if (style.theme === 'image' && image && !imagePalette) {
    imagePalette = (await imageClusters(image.objectUrl)).map((c) => c.color);
  }
  if (imagePalette) assets.imagePalette = imagePalette;
  const tokens = buildTheme(style.theme, {
    brand: style.accent ?? article.brand.color ?? null,
    paper: article.brand.paper ?? null,
    imagePalette,
  });

  if (image && style.show.image && style.template !== 'headline') {
    // The Mono theme means greyscale images unless the user picked a different effect.
    const filter =
      style.theme === 'mono' && style.imageFilter === 'none' ? 'grayscale' : style.imageFilter;
    try {
      assets.imageSrc =
        filter === 'grayscale' || filter === 'dim'
          ? await bakeImage(image.objectUrl, filter)
          : filter === 'duotone'
            ? // The ramp follows the card's resolved accent (user swatch or brand colour).
              await bakeDuotone(image.objectUrl, duotoneColorsFor(tokens.accent))
            : image.objectUrl;
    } catch {
      assets.imageSrc = image.objectUrl;
    }
  }

  if (logo && style.show.logo) {
    const stats = await logoStats(logo.objectUrl);
    const darkSurface =
      style.theme === 'dark' || style.theme === 'brand' || style.theme === 'image';
    const wordmarkHints = outlet?.logo?.[logo.ref.kind === 'wordmark' ? 'wordmark' : 'icon'];
    const hint = darkSurface ? wordmarkHints?.onDark : wordmarkHints?.onLight;
    const treatment = chooseTreatment({ choice: style.logoStyle, theme: style.theme, stats, hint });
    assets.logoOpaque =
      treatment === 'original' && stats?.opaqueCorners === true && logo.ref.kind !== 'wordmark';
    try {
      assets.logoSrc =
        treatment === 'mono'
          ? await recolorLogo(logo.objectUrl, tokens.ink, isSvgLogo(logo))
          : logo.objectUrl;
    } catch {
      assets.logoSrc = logo.objectUrl;
    }
    // Hero (§7.2): the logo sits mono-white over the image. An opaque-backed logo would become
    // a white slab, so those keep the original treatment.
    if (style.template === 'hero' && stats?.opaqueCorners !== true) {
      try {
        assets.logoWhiteSrc = await recolorLogo(logo.objectUrl, '#FFFFFF', isSvgLogo(logo));
      } catch {
        assets.logoWhiteSrc = null;
      }
    }
  }

  if (style.frame.enabled && style.frame.background.kind === 'blur' && image) {
    try {
      assets.frameBlurSrc = await blurredBackdrop(image.objectUrl);
    } catch {
      assets.frameBlurSrc = null;
    }
  }
  return assets;
}
