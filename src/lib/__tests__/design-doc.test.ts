import { readFileSync } from 'fs';
import { join } from 'path';

import { Delay, Duration, Loop, Narrative } from '@/constants/animations';
import { ACCENT_THEMES, DarkColors, LightColors } from '@/constants/colors';
import { FontSize } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';

jest.mock('react-native-reanimated', () => ({
  Easing: new Proxy({}, { get: () => () => (value: number) => value }),
}));

const doc = readFileSync(join(process.cwd(), 'DESIGN.md'), 'utf8');

/** The rows of the table under a heading cell, as trimmed cells without backticks. */
const table = (firstCell: string) => {
  const lines = doc.slice(doc.indexOf(`| ${firstCell} |`)).split('\n');
  const end = lines.findIndex((line) => !line.startsWith('|'));
  return lines.slice(2, end).map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim().replace(/`/g, '')));
};
const numbers = (list: string) => list.split(',').map(Number);

describe('DESIGN.md tells the truth about the tokens', () => {
  it('lists every type size', () => {
    const listed = table('`FontSize`').flatMap(([a, av, b, bv]) => [[a, Number(av)], [b, Number(bv)]]);
    expect(Object.fromEntries(listed)).toEqual(FontSize);
    expect(numbers(doc.match(/sizes: \[([^\]]+)\]/)![1])).toEqual([...Object.values(FontSize)].sort((a, b) => a - b));
  });

  it('lists every type preset with its size, line height and tracking', () => {
    const listed = table('Preset').map(([name, , size, line, tracking]) => [name, size, line, tracking]);
    const actual = Object.entries(Typography).map(([name, preset]) => [
      name,
      String(preset.fontSize),
      'lineHeight' in preset ? String(preset.lineHeight) : 'none',
      'letterSpacing' in preset ? String(preset.letterSpacing) : 'none',
    ]);
    expect(listed.sort()).toEqual(actual.sort());
  });

  it('lists the accents, spacing and radii', () => {
    const accents = ACCENT_THEMES.map(({ name, dark, light }) => `| ${name} | \`${dark}\` | \`${light}\` |`);
    expect(accents.filter((row) => !doc.includes(row))).toEqual([]);
    const [spacing, radii] = [...doc.matchAll(/ {2}scale: \[([^\]]+)\]/g)].map((match) => numbers(match[1]));
    expect(spacing).toEqual([...new Set(Object.values(Spacing))].sort((a, b) => a - b));
    expect(radii).toEqual([...new Set(Object.values(Radius))].sort((a, b) => a - b));
  });

  it('quotes the theme colors as they are', () => {
    for (const token of ['background', 'text', 'accent', 'error'] as const) {
      expect(doc).toContain(DarkColors[token]);
      expect(doc).toContain(LightColors[token]);
    }
  });

  it('lists every duration', () => {
    for (const [name, scale] of Object.entries({ Duration, Narrative, Loop, Delay })) {
      const steps = Object.entries(scale).map(([step, value]) => `${step} ${value}`).join(', ');
      expect(doc).toContain(`| \`${name}\` | ${steps} |`);
    }
  });
});
