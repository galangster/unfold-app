import * as fs from 'fs';
import * as path from 'path';

import { ACCENT_THEMES, DarkColors, LightColors } from '@/constants/colors';
import { FontSize } from '@/constants/fonts';
import { TOKEN_COPIES } from '@/lib/design-token-copies';

/**
 * Widgets run in their own JavaScript context and the notes editor is Swift, so
 * neither can import the tokens. Their copies are pinned here instead.
 */
const repoRoot = path.join(__dirname, '../../..');
const read = (file: string) => fs.readFileSync(path.join(repoRoot, file), 'utf-8');

const rgb = (hex: string) => {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255].join(',');
};

const WIDGETS = ['UnfoldStreak', 'UnfoldToday', 'UnfoldDashboard', 'UnfoldReadingSession'];

describe('bun run sync:tokens', () => {
  const now = { dark: DarkColors, light: LightColors, accents: ACCENT_THEMES };

  it.each(TOKEN_COPIES.map((copy) => [copy.file, copy.sync] as const))('has been run for %s', (file, sync) => {
    const source = read(file);
    // The first line that differs says more than two whole files.
    const lines = source.split('\n');
    expect(sync(source, now).split('\n').filter((line, at) => line !== lines[at])).toEqual([]);
  });

  it.each(TOKEN_COPIES.map((copy) => [copy.file, copy.sync] as const))('leaves no old color behind in %s', (file, sync) => {
    // Every ink, ground and gold becomes another, at the strength it had.
    const swaps = [[DarkColors.background, '#010203'], [DarkColors.text, '#A1A2A3'], [DarkColors.accent, '#B1B2B3'], [LightColors.background, '#F1F2F3'], [LightColors.text, '#111213'], [LightColors.accent, '#212223']];
    const swap = (value: string) => swaps.reduce((color, [from, to]) => color.replace(from, to).replace(`(${rgb(from).replace(/,/g, ', ')},`, `(${rgb(to).replace(/,/g, ', ')},`), value);
    const repaint = <T extends object>(theme: T) => Object.fromEntries(Object.entries(theme).map(([key, value]) => [key, swap(value as string)])) as T;
    const next = { dark: repaint(DarkColors), light: repaint(LightColors), accents: ACCENT_THEMES.map(repaint) };
    const written = sync(read(file), next);
    const old = swaps.map(([from]) => from);
    const spellings = (color: string) => [color, color.slice(1).match(/../g)!.join('_'), `(${rgb(color)},`];
    expect(old.flatMap(spellings).filter((color) => written.toUpperCase().replace(/, /g, ',').includes(color))).toEqual([]);
    expect(written).toMatch(/#010203|0x01_02_03/);
    // Going back gives the same file, so nothing else was touched.
    expect(sync(written, now)).toBe(read(file));
  });

  it('will not guess at a color it does not know', () => {
    const widget = TOKEN_COPIES[0];
    expect(() => widget.sync(read(widget.file).replace(/accent: '/, "halo: '"), now)).toThrow('halo');
    expect(() => widget.sync('', now)).toThrow('Nothing matches');
  });
});

describe('notes editor type', () => {
  it('only uses the sizes of the app', () => {
    const sizes = [...read('modules/unfold-editor/ios/UnfoldFonts.swift').matchAll(/(?:size: |ofSize: |CGFloat = )(\d+)/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(8);
    expect(sizes.filter((size) => !(Object.values(FontSize) as number[]).includes(size))).toEqual([]);
  });
});

describe('widget copies of the design tokens', () => {
  const allowedHex = [DarkColors, LightColors].flatMap((theme) => [theme.background, theme.text, theme.accent]);
  const allowedRgb = allowedHex.map(rgb);

  it.each(WIDGETS)('%s only paints token colors', (name) => {
    const source = read(`src/widgets/ios/${name}.tsx`);
    const hex = (source.match(/#[0-9A-Fa-f]{6}\b/g) ?? []).map((value) => value.toUpperCase());
    const tints = [...source.matchAll(/rgba\((\d+),\s*(\d+),\s*(\d+),/g)].map((m) => m.slice(1, 4).join(','));
    expect(hex.length).toBeGreaterThan(0);
    expect(hex.filter((value) => !allowedHex.includes(value))).toEqual([]);
    expect(tints.filter((value) => !allowedRgb.includes(value))).toEqual([]);
  });

  it.each(WIDGETS)('%s writes in the two grays of the app', (name) => {
    const plain = (value: string) => value.replace(/\s/g, '');
    const inks = [DarkColors.text, LightColors.text].map(rgb);
    const grays = [DarkColors.textMuted, LightColors.textMuted].map(plain);
    // The mark of a day that isn't read yet is a shape, not a word.
    const source = read(`src/widgets/ios/${name}.tsx`).replace(/glyphIdle: '[^']*'/g, '');
    const tints = (source.match(/rgba\([^)]*\)/g) ?? []).map(plain).filter((value) => inks.some((ink) => value.startsWith(`rgba(${ink},`)));
    expect(tints.filter((value) => !grays.includes(value))).toEqual([]);
  });

  it.each([...WIDGETS, 'UnfoldVerse'])('%s only sets type in the sizes and families of the app', (name) => {
    const source = read(`src/widgets/ios/${name}.tsx`);
    const sizes = [...source.matchAll(/font\(\{ family: F\.\w+, size: ([\d.]+)/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter((size) => !(Object.values(FontSize) as number[]).includes(size))).toEqual([]);
    const families = [...source.match(/const F = \{([^}]*)\}/)![1].matchAll(/: '([^']+)'/g)].map((m) => m[1]);
    const app = read('src/constants/fonts.ts');
    expect(families.filter((family) => !app.includes(`'${family}'`))).toEqual([]);
  });

  it.each(['UnfoldStreak', 'UnfoldToday', 'UnfoldDashboard'])('%s uses each theme accent', (name) => {
    const source = read(`src/widgets/ios/${name}.tsx`);
    expect(source).toContain(`accent: '${LightColors.accent}'`);
    expect(source).toContain(`accent: '${DarkColors.accent}'`);
  });
});

describe('notes editor copy of the design tokens', () => {
  const swift = read('modules/unfold-editor/ios/UnfoldColors.swift');

  const parse = (value: string) => {
    if (value.startsWith('.black')) return ['0,0,0', 1];
    if (value.startsWith('.white')) return ['255,255,255', 1];
    const [, hex, opacity] = value.match(/hex\(0x([0-9A-F_]+)\)(?:\.withAlphaComponent\(([\d.]+)\))?/)!;
    return [rgb(`#${hex.replace(/_/g, '')}`), opacity ? Number(opacity) : 1];
  };
  const token = (value: string) => {
    if (value.startsWith('#')) return [rgb(value), 1];
    const [r, g, b, a] = value.match(/[\d.]+/g)!;
    return [[r, g, b].join(','), Number(a)];
  };

  const entries = [...swift.matchAll(/static let (\w+) = dynamic\(\s*dark: (.+),\s*light: (.+)\)\n/g)];

  it('covers every color the editor declares', () => {
    expect(entries.length).toBe((swift.match(/static let /g) ?? []).length);
  });

  it.each(entries.map(([, name, dark, light]) => [name, dark, light]))('%s matches colors.ts', (name, dark, light) => {
    const key = name as keyof typeof DarkColors;
    expect(parse(dark)).toEqual(token(DarkColors[key] as string));
    expect(parse(light)).toEqual(token(LightColors[key] as string));
  });
});

