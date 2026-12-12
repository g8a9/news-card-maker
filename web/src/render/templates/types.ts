import type { ArticleModel } from '../../core/types.ts';
import type { CardContent } from '../content.ts';
import type { Parts, RenderAssets } from '../parts.ts';
import type { CardStyle, ResolvedSize } from '../style.ts';

export interface HeadlineBounds {
  /** Headline size in auto-height mode, in u, before the user's scale. */
  autoU: number;
  /** Bounds the fitter searches in fixed-size mode. */
  minU: number;
  maxU: number;
}

export interface TemplateContext {
  card: HTMLElement;
  parts: Parts;
  article: ArticleModel;
  style: CardStyle;
  content: CardContent;
  assets: RenderAssets;
  size: ResolvedSize;
  orientation: 'landscape' | 'square' | 'portrait';
  hasImage: boolean;
}

export interface Template {
  id: 'classic' | 'split' | 'headline' | 'hero' | 'browser' | 'strip';
  headline: HeadlineBounds;
  /** Arranges the parts into the (empty) card element. */
  build(ctx: TemplateContext): void;
}
