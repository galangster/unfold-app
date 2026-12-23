import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const COMPONENTS = join(__dirname, '../../components');

const sheets = (readdirSync(COMPONENTS, { recursive: true }) as string[])
  .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__'))
  .map((file) => ({ file, source: readFileSync(join(COMPONENTS, file), 'utf8') }));

describe('sheets slide away when they close', () => {
  // A sheet inside a Modal vanishes the moment its parent hides it, and an
  // `exiting` animation never gets to run. So a sheet slides out first and
  // calls `onClose` after.
  const moving = sheets.filter(({ source }) => source.includes('<SheetScrim') && source.includes('slideOut('));

  it('finds the sheets', () => {
    expect(moving.length).toBeGreaterThanOrEqual(8);
  });

  it.each(moving.map(({ file, source }) => [file, source]))('%s', (_file, source) => {
    for (const prop of ['onPress', 'onRequestClose', 'onAccessibilityEscape']) {
      expect(source).not.toContain(`${prop}={onClose}`);
    }
    expect(source).not.toContain('SlideOutDown');
    expect(source).toContain('.onSheetLayout}');
  });

  it('gives buttons inside the shared Sheet the same way out', () => {
    for (const { source } of sheets) {
      const content = source.match(/<Sheet [\s\S]*?<\/Sheet>/g) ?? [];
      for (const block of content) expect(block).not.toMatch(/onPress=\{onClose\}/);
    }
  });

  it('keeps one side margin, the page margin', () => {
    for (const { source } of sheets) expect(source).not.toMatch(/<Sheet [^>]*contentPadding/);
  });
});
