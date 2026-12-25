/**
 * Highlight palette shared by the devotional page, the devotional's scripture
 * and the Bible reader, so a mark made in one place has the same ink in the
 * others.
 *
 * The look is a marker (Nick's pick, 2026-12-25): one stroke for each line, with
 * slanted ends and a slightly uneven edge. The ink lies behind the words. At
 * night it is deep and the words on it turn brighter, so they stay easy to read.
 */
import type { BibleHighlightColor } from '@/lib/store';

/** `rgb` is the ink; `peak` is its strongest alpha on that ground. */
export interface HighlightInk {
  rgb: string;
  peak: number;
}

const PAPER_PEAK = 0.66;
const NIGHT_PEAK = 0.24;

const INKS: Record<BibleHighlightColor, string> = {
  yellow: '246, 205, 74',
  green: '142, 202, 128',
  blue: '128, 188, 236',
  purple: '188, 160, 228',
  red: '244, 152, 142',
};

export const HIGHLIGHT_INK = Object.fromEntries(Object.entries(INKS).map(([color, rgb]) => [
  color, { light: { rgb, peak: PAPER_PEAK }, dark: { rgb, peak: NIGHT_PEAK } },
])) as Record<BibleHighlightColor, { light: HighlightInk; dark: HighlightInk }>;

export function highlightInk(color: BibleHighlightColor, isDark: boolean): HighlightInk {
  return isDark ? HIGHLIGHT_INK[color].dark : HIGHLIGHT_INK[color].light;
}

/** Words that lie on ink. `red` is for the words of Jesus. */
export const WORDS_ON_INK = {
  light: { text: '#1C1710', red: '#9B2217' },
  dark: { text: '#FFFCF7', red: '#FFBAAE' },
} as const;

/** Where the ink gathers: a wet start, a drier body, and a last touch as the
 *  pen lifts. Fractions of `peak` at each stop. */
export const HIGHLIGHT_STROKE_STOPS: { location: number; alpha: number }[] = [
  { location: 0, alpha: 1 },
  { location: 0.08, alpha: 0.79 },
  { location: 0.8, alpha: 0.7 },
  { location: 1, alpha: 0.91 },
];

/** The slant of the ends, as a CSS gradient angle and in em of the text. */
const LEAN = { angle: '99.4deg', clear: '0.17em', ink: '0.2em' } as const;

function rgba({ rgb, peak }: HighlightInk, fraction: number): string {
  return `rgba(${rgb}, ${(peak * fraction).toFixed(2)})`;
}

/** The stroke as a CSS `background-image`. Its ends are clear, which cuts them at a slant. */
export function highlighterStroke(ink: HighlightInk): string {
  const [entry, full, body, exit] = HIGHLIGHT_STROKE_STOPS;
  return `linear-gradient(${LEAN.angle}, transparent ${LEAN.clear}, ${rgba(ink, entry.alpha)} ${LEAN.ink}, ${rgba(ink, full.alpha)} calc(${LEAN.ink} + ${full.location * 100}%), ${rgba(ink, body.alpha)} ${body.location * 100}%, ${rgba(ink, exit.alpha)} calc(100% - ${LEAN.ink}), transparent calc(100% - ${LEAN.clear}))`;
}

/** Flat fallback for surfaces that can only paint one color behind text
 *  (nested Text spans). The body alpha of the stroke, in both themes. */
export function highlighterFlatBand(ink: HighlightInk): string {
  return rgba(ink, HIGHLIGHT_STROKE_STOPS[2].alpha);
}

/** Where the stroke sits for each reading face, in em. Measured 2026-09-10
 *  from the fonts' own metrics: `top` = font-box ascent − tallest ascender
 *  − 0.05; `height` = ascender + descender + 0.10. Anchored to the letters,
 *  not to the font box, which is what made the old band float high. For CSS. */
export const HIGHLIGHT_STROKE_FIT: Record<string, { top: number; height: number }> = {
  'Source Serif 4': { top: 0.24, height: 1.09 },
  'EB Garamond': { top: 0.25, height: 1.1 },
  Lora: { top: 0.2, height: 1.13 },
  Inter: { top: 0.16, height: 1.08 },
  'Crimson Text': { top: 0.22, height: 1.0 },
  Merriweather: { top: 0.1, height: 1.2 },
  Georgia: { top: 0.2, height: 1.1 },
};

/** Native reading-font family → the web family the fit table is keyed by. */
export const READING_FONT_WEB_NAMES: Record<string, string> = {
  SourceSerifPro_400Regular: 'Source Serif 4',
  'SourceSerifPro-Regular': 'Source Serif 4',
  EBGaramond_400Regular: 'EB Garamond',
  Lora_400Regular: 'Lora',
  Inter_400Regular: 'Inter',
  'Inter-Regular': 'Inter',
  CrimsonText_400Regular: 'Crimson Text',
  Merriweather_400Regular: 'Merriweather',
};

export function webFontNameFor(nativeFont: string): string {
  return READING_FONT_WEB_NAMES[nativeFont] ?? 'Georgia';
}

/** Where the stroke sits on a line of native text, in em of the text. */
export type StrokeFit = { rise: number; height: number };

/** The same letters in the font files the app bundles, whose boxes differ from
 *  the web faces. React Native sets the font's own box in the middle of the
 *  line, so `rise` counts from there up: tallest ascender − (ascent − descent)
 *  / 2 + 0.05. `height` = ascender + descender + 0.05, so the foot of the
 *  stroke ends with the longest letters. */
const NATIVE_STROKE_FIT: Record<string, StrokeFit> = {
  'Source Serif 4': { rise: 0.5, height: 1.03 },
  'EB Garamond': { rise: 0.4, height: 1.04 },
  Lora: { rise: 0.44, height: 1.06 },
  Inter: { rise: 0.41, height: 0.98 },
  'Crimson Text': { rise: 0.43, height: 0.95 },
  Merriweather: { rise: 0.51, height: 1.11 },
  Georgia: { rise: 0.46, height: 1.02 },
};

export function strokeFitFor(nativeFont: string): StrokeFit {
  return NATIVE_STROKE_FIT[webFontNameFor(nativeFont)] ?? NATIVE_STROKE_FIT.Georgia;
}

/** Solid swatches: the pickers, the reading page's toolbar, and the dots in Saved and Contents. */
export const HIGHLIGHT_COLORS: { key: BibleHighlightColor; color: string }[] = [
  { key: 'yellow', color: '#F0C850' },
  { key: 'green', color: '#6BBF7B' },
  { key: 'blue', color: '#6BA3D6' },
  { key: 'purple', color: '#A874C0' },
  { key: 'red', color: '#E87070' },
];

/** Text colour while a verse is selected (inverted against the selection mark). */
export const SELECTED_VERSE_TEXT = { light: '#FFFDF8', dark: '#221B12' } as const;
