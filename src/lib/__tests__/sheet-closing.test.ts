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
  const moving = sheets.filter(({ source }) => /<Sheet(Scrim|Frame)\b/.test(source) && source.includes('slideOut('));

  it('finds the sheets', () => {
    expect(moving.length).toBeGreaterThanOrEqual(8);
  });

  it.each(moving.map(({ file, source }) => [file, source]))('%s', (_file, source) => {
    for (const prop of ['onPress', 'onRequestClose', 'onAccessibilityEscape', 'onDismiss', 'onBackdropPress']) {
      expect(source).not.toContain(`${prop}={onClose}`);
    }
    expect(source).not.toContain('SlideOutDown');
    // The shared frame measures the surface; a sheet that draws its own must do it.
    if (!source.includes('<SheetFrame')) expect(source).toContain('.onSheetLayout}');
  });

  it('builds every sheet on the shared frame, apart from three with a reason', () => {
    // CheckInSheet: a fixed height, and Android's keyboard shrinks it.
    // The voice sheets: they play their own entrance and wait for a recording to stop.
    const own = sheets
      .filter(({ file, source }) => source.includes('<SheetScrim') && !file.endsWith('SheetFrame.tsx'))
      .map(({ file }) => file.split('/').pop())
      .sort();
    expect(own).toEqual(['CheckInSheet.tsx', 'OnboardingVoiceAnswerSheet.tsx', 'VoiceCheckInSheet.tsx']);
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
