import {
  HIGHLIGHT_INK,
  HIGHLIGHT_STROKE_STOPS,
  WORDS_ON_INK,
  highlightInk,
  highlighterFlatBand,
  highlighterStroke,
  strokeFitFor,
} from '@/constants/bible-highlight-colors';
import { DarkColors, LightColors } from '@/constants/colors';
import type { BibleHighlightColor } from '@/lib/store';

const COLORS = Object.keys(HIGHLIGHT_INK) as BibleHighlightColor[];
const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function light([r, g, b]: number[]): number {
  const [red, green, blue] = [r, g, b].map((value) => {
    const share = value / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** Contrast of words on an ink laid over the page. */
function contrast(words: string, ink: { rgb: string }, strength: number, page: string): number {
  const under = channels(page);
  const band = ink.rgb.split(',').map((value, index) => Number(value) * strength + under[index] * (1 - strength));
  const [low, high] = [light(channels(words)), light(band)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

describe('highlighter ink', () => {
  it('cuts both ends of the CSS stroke at a slant', () => {
    expect(highlighterStroke(highlightInk('yellow', false))).toBe(
      'linear-gradient(99.4deg, transparent 0.17em, rgba(246, 205, 74, 0.66) 0.2em, rgba(246, 205, 74, 0.52) calc(0.2em + 8%), rgba(246, 205, 74, 0.46) 80%, rgba(246, 205, 74, 0.60) calc(100% - 0.2em), transparent calc(100% - 0.17em))',
    );
    expect(highlighterFlatBand(highlightInk('green', true))).toBe('rgba(142, 202, 128, 0.17)');
  });

  it.each(COLORS)('keeps words easy to read on %s, by day and at night', (color) => {
    const { dark, light: day } = HIGHLIGHT_INK[color];
    expect(contrast(WORDS_ON_INK.dark.text, dark, dark.peak, DarkColors.background)).toBeGreaterThan(10);
    expect(contrast(WORDS_ON_INK.dark.red, dark, dark.peak, DarkColors.background)).toBeGreaterThan(6.9);
    expect(contrast(WORDS_ON_INK.light.text, day, day.peak, LightColors.background)).toBeGreaterThan(7);
    // The words of Jesus on the body of the stroke, where nearly all of them lie.
    expect(contrast(WORDS_ON_INK.light.red, day, day.peak * HIGHLIGHT_STROKE_STOPS[1].alpha, LightColors.background)).toBeGreaterThan(4.5);
  });

  it('fits the stroke to the reading face and falls back to Georgia', () => {
    expect(strokeFitFor('Lora_400Regular')).toEqual({ rise: 0.44, height: 1.06 });
    expect(strokeFitFor('SomethingElse')).toEqual({ rise: 0.46, height: 1.02 });
  });
});
