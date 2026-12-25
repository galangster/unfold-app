import { Fixed, type AccentTheme, type ColorTheme } from '@/constants/colors';

/**
 * The places that hold a copy of the colors because they cannot import them:
 * the widgets, the notes editor (Swift), the launch screen (app.json) and
 * DESIGN.md. Each function takes the file and gives it back with today's
 * colors. `bun run sync:tokens` writes them all, and
 * `design-token-mirrors.test.ts` fails while one is behind.
 */
export interface TokenColors {
  dark: ColorTheme;
  light: ColorTheme;
  accents: readonly AccentTheme[];
}

const HEX = /^#([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/i;

/** `[red, green, blue, alpha]` of a token, which is a hex color or an `rgba()`. */
function channels(color: string): [number, number, number, number] {
  const hex = color.match(HEX);
  if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16), 1];
  const parts = color.match(/^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/);
  if (!parts) throw new Error(`Not a color a copy can hold: ${color}`);
  return [Number(parts[1]), Number(parts[2]), Number(parts[3]), Number(parts[4])];
}

const hexOf = ([r, g, b]: readonly number[]) => `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/** Puts the new values where a pattern finds the old ones, and fails if it finds none, so a moved file is noticed. */
function rewrite(source: string, pattern: RegExp, write: (...groups: string[]) => string): string {
  let found = 0;
  const next = source.replace(pattern, (...groups) => {
    found += 1;
    return write(...(groups as string[]));
  });
  if (!found) throw new Error(`Nothing matches ${pattern}`);
  return next;
}

/** The palette `c` of a widget: which token each name is, and whether it keeps a strength of its own. */
const WIDGET_NAMES: Record<string, { token: keyof ColorTheme; faded?: true }> = {
  bg: { token: 'background' },
  text: { token: 'text' },
  textMuted: { token: 'textMuted' },
  accent: { token: 'accent' },
  glyphIdle: { token: 'text', faded: true },
  accentSoft: { token: 'accent', faded: true },
  accentFill: { token: 'accent', faded: true },
  accentLine: { token: 'accent', faded: true },
  accentGlow: { token: 'accent', faded: true },
  accentHalo: { token: 'accent', faded: true },
  accentGone: { token: 'accent', faded: true },
};

function widgetPalette(block: string, theme: ColorTheme): string {
  return rewrite(block, /(\w+): '([^']+)'/g, (_, name, old) => {
    const known = WIDGET_NAMES[name];
    if (!known) throw new Error(`design-token-copies.ts does not know the widget color "${name}"`);
    const color = theme[known.token] as string;
    const [r, g, b] = channels(color);
    const strength = known.faded ? channels(old)[3] : 1;
    return `${name}: '${strength < 1 ? `rgba(${r},${g},${b},${strength})` : color.replace(/,\s+/g, ',')}'`;
  });
}

/** A widget with both themes, or a Live Activity, which is always dark. */
export function syncWidget(source: string, { dark, light }: TokenColors): string {
  if (!source.includes('const c = isLight')) {
    return rewrite(source, /const c = \{[^}]*\}/, (block) => widgetPalette(block, dark));
  }
  return rewrite(source, /(const c = isLight\s*\? \{[^}]*\})(\s*: \{[^}]*\})/, (_, day, night) => widgetPalette(day, light) + widgetPalette(night, dark));
}

function swiftColor(color: string): string {
  const all = channels(color);
  const hex = hexOf(all);
  const base = hex === Fixed.black ? '.black' : hex === Fixed.white ? '.white' : `hex(0x${hex.slice(1).match(/../g)!.join('_')})`;
  return all[3] === 1 ? base : `${base.startsWith('.') ? `UIColor${base}` : base}.withAlphaComponent(${all[3]})`;
}

/** `UnfoldColors.swift`: every `static let` there is named after its token. */
export function syncSwift(source: string, { dark, light }: TokenColors): string {
  return rewrite(source, /static let (\w+) = dynamic\(\s*dark: .+,\s*light: .+\)\n/g, (_, name) => {
    const key = name as keyof ColorTheme;
    if (!dark[key] || !light[key]) throw new Error(`No token is called "${name}"`);
    return `static let ${name} = dynamic(\n    dark: ${swiftColor(dark[key] as string)},\n    light: ${swiftColor(light[key] as string)})\n`;
  });
}

/** `app.json`: the page behind the launch picture. The Android icon has a ground of its own. */
export function syncAppJson(source: string, { dark }: TokenColors): string {
  return rewrite(source, /("adaptiveIcon": \{[^}]*\})|"(backgroundColor|color)": "#[0-9A-Fa-f]{6}"/g, (match, icon, key) =>
    icon ? match : `"${key}": "${dark.background}"`);
}

/** `DESIGN.md`: the colors in its header and in its two tables. A cell such as "text at alpha 0.6" keeps its words. */
export function syncDesignDoc(source: string, { dark, light, accents }: TokenColors): string {
  const cell = (color: string, theme: ColorTheme) => {
    const all = channels(color);
    if (all[3] === 1) return `\`${hexOf(all)}\``;
    const solid = hexOf(all);
    if (solid === hexOf(channels(theme.text))) return `text at alpha ${all[3]}`;
    if (solid === Fixed.white) return `white at alpha ${all[3]}`;
    return `\`rgba(${all.join(', ')})\``;
  };
  const header = (text: string, name: string, theme: ColorTheme) =>
    rewrite(text, new RegExp(`(\\n  ${name}:\\n)((?:    \\w+: "[^"]+"\\n)+)`), (_, title, rows) =>
      title + rows.replace(/(\w+): "[^"]+"/g, (_row, key: keyof ColorTheme) => `${key}: "${theme[key]}"`));
  let next = header(header(source, 'dark', dark), 'light', light);
  next = rewrite(next, /\n\| `(\w+)` \| ([^|]+) \| ([^|]+) \| /g, (row, name) => {
    const key = name as keyof ColorTheme;
    return dark[key] && light[key] ? `\n| \`${name}\` | ${cell(dark[key] as string, dark)} | ${cell(light[key] as string, light)} | ` : row;
  });
  for (const { name, dark: night, light: day } of accents) {
    next = rewrite(next, new RegExp(`\\n\\| ${name} \\| [^|]+ \\| [^|]+ \\|`), () => `\n| ${name} | \`${night}\` | \`${day}\` |`);
  }
  return next;
}

export const TOKEN_COPIES: readonly { file: string; sync: (source: string, colors: TokenColors) => string }[] = [
  ...['UnfoldStreak', 'UnfoldToday', 'UnfoldDashboard', 'UnfoldVerse'].map((name) => ({ file: `src/widgets/ios/${name}.tsx`, sync: syncWidget })),
  { file: 'modules/unfold-editor/ios/UnfoldColors.swift', sync: syncSwift },
  { file: 'app.json', sync: syncAppJson },
  { file: 'DESIGN.md', sync: syncDesignDoc },
];
