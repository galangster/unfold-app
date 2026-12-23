import * as fs from 'fs';
import * as path from 'path';

import { accentFillInk, contrastRatio } from '@/lib/bible-hub-category-palette';
import { ACCENT_THEMES, DarkColors, LightColors } from '@/constants/colors';

const AA = 4.5;

const channels = (color: string): [number, number, number, number] => {
  if (color.startsWith('#')) {
    const value = parseInt(color.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255, 1];
  }
  const [r, g, b, a = 1] = color.match(/[\d.]+/g)!.map(Number);
  return [r, g, b, a];
};

/** Flatten a translucent color onto an opaque one. */
const over = (top: string, base: string, opacity = channels(top)[3]) => {
  const [t, b] = [channels(top), channels(base)];
  return `#${[0, 1, 2]
    .map((i) => Math.round(t[i] * opacity + b[i] * (1 - opacity)).toString(16).padStart(2, '0'))
    .join('')}`;
};

const MODES = [
  ['light', LightColors],
  ['dark', DarkColors],
] as const;

describe.each(MODES)('%s mode contrast', (mode, theme) => {
  it.each(ACCENT_THEMES.map((accent) => [accent.name, accent[mode]]))(
    '%s reads as text on every surface it is used on',
    (_name, accent) => {
      for (const surface of [theme.background, theme.backgroundElevated]) {
        expect(contrastRatio(accent, surface)).toBeGreaterThanOrEqual(AA);
      }
      // Selected chips and callouts set accent text on a wash of itself, up to 15%.
      expect(contrastRatio(accent, over(accent, theme.background, 0.15))).toBeGreaterThanOrEqual(AA);
    },
  );

  it.each(ACCENT_THEMES.map((accent) => [accent.name, accent[mode]]))(
    '%s carries readable button labels without a fallback ink',
    (_name, accent) => {
      const ink = theme.contrastText ?? theme.background;
      expect(contrastRatio(ink, accent)).toBeGreaterThanOrEqual(AA);
      expect(accentFillInk(accent, ink)).toBe(ink);
    },
  );

  it.each(['text', 'textMuted', 'error'] as const)('%s is readable on the page and on cards', (token) => {
    for (const surface of [theme.background, theme.backgroundElevated]) {
      expect(contrastRatio(over(theme[token], surface), surface)).toBeGreaterThanOrEqual(AA);
    }
  });

  it('ships the default accent in the theme and the picker alike', () => {
    expect(theme.accent).toBe(ACCENT_THEMES[0][mode]);
  });
});

describe('icon-only grays', () => {
  const root = path.join(__dirname, '../..');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!/^(__tests__|qa|dev)$/.test(entry.name)) walk(full);
      } else if (entry.name.endsWith('.tsx') && !/^(qa-|Qa)/.test(entry.name)) {
        files.push(full);
      }
    }
  };
  walk(root);

  it('never color readable text', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf-8');
      for (const match of source.matchAll(/<((?:Animated\.|App|Reader)?Text)\b([^<]*?color:[^,}<]*\btext(?:Subtle|Hint)\b[^<]*?)>([\s\S]*?)<\/\1>/g)) {
        // Separators and ornaments carry no words.
        const words = match[3].replace(/\\u00B7/g, '').match(/[A-Za-z]/);
        if (words) offenders.push(`${path.relative(root, file)}: ${match[3].trim().slice(0, 40)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
