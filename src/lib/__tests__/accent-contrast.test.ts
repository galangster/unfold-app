import * as fs from 'fs';
import { HIGHLIGHT_COLORS } from '@/constants/bible-highlight-colors';
import { Tint } from '@/constants/tint';
import * as path from 'path';

import { accentFillInk, contrastRatio } from '@/constants/contrast';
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

  it.each(ACCENT_THEMES.map((accent) => [accent.name, accent[mode]]))('words lit by a search stay readable on %s, on the page, a card and a saved passage', (_name, accent) => {
    const card = over(theme.inputBackground, theme.background);
    const passages = HIGHLIGHT_COLORS.map(({ color }) => over(color, card, Tint.soft));
    for (const surface of [theme.background, card, ...passages]) {
      expect(contrastRatio(theme.text, over(accent, surface, Tint.wash))).toBeGreaterThanOrEqual(AA);
    }
  });

  it('keeps error words readable on their own 15% wash, as on Delete', () => {
    const wash = over(theme.error, theme.backgroundElevated, 0.15);
    expect(contrastRatio(over(theme.error, wash), wash)).toBeGreaterThanOrEqual(AA);
  });

  it('ships the default accent in the theme and the picker alike', () => {
    expect(theme.accent).toBe(ACCENT_THEMES[0][mode]);
  });
});

describe('Home Screen widgets', () => {
  it.each(['UnfoldDashboard', 'UnfoldToday', 'UnfoldStreak', 'UnfoldVerse', 'UnfoldPrayers'])('%s has no ink too faint for words', (name) => {
    const source = fs.readFileSync(path.join(__dirname, `../../widgets/ios/${name}.tsx`), 'utf-8');
    const palettes = [...source.matchAll(/\{\s*bg: '(#\w{6})',([\s\S]*?)\n {6}\}/g)];
    expect(palettes).toHaveLength(2);
    // glyphIdle draws the empty day circles, accentFill and accentSoft are backgrounds and the rest light a star.
    const faint = palettes.flatMap(([, page, inks]) =>
      [...inks.matchAll(/(\w+): '(#\w{6}|rgba\([^)]+\))'/g)]
        .filter(([, token, ink]) => !/^(glyphIdle|accent(Fill|Soft|Line|Glow|Halo|Gone))$/.test(token) && contrastRatio(over(ink, page), page) < AA)
        .map(([, token]) => `${token} on ${page}`));
    expect(faint).toEqual([]);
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

  // Accent words hold 4.5:1 on a wash of up to 15%, so a stronger one is only a border.
  it('never sit on an accent wash above 15%', () => {
    const offenders = files.flatMap((file) =>
      [...fs.readFileSync(file, 'utf-8').matchAll(/(?:backgroundColor|background): [^\n,]*?alpha\(colors\.accent, (0\.\d+)\)/g)]
        .filter(([line, wash]) => Number(wash) > 0.15 && !line.includes('VOICE_WAVEFORM_BARS'))
        .map(([line]) => `${path.relative(root, file)}: ${line}`));
    expect(offenders).toEqual([]);
  });

  // Fading a text token takes it below 4.5:1 without naming a faint one.
  it('are not recreated by fading readable words', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf-8');
      for (const match of source.matchAll(/<(?:Animated\.|Animated|App|Reader)?Text\b((?:[^<>]|=>)*)>/g)) {
        const style = match[1];
        const faded = /color: alpha\(colors\.(?!text,|background,)\w+,/.test(style)
          || /color: alpha\(colors\.text, 0\.[0-5]/.test(style)
          || (/[^a-zA-Z]opacity: (?:[^,}\n]*[^\d.])?0?\.\d/.test(style) && !/color: (?:colors\.text|textColor)\b(?!\w)/.test(style));
        if (faded) offenders.push(`${path.relative(root, file)}: ${style.replace(/\s+/g, ' ').trim().slice(0, 90)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
