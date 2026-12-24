import { readFileSync } from 'fs';
import { join } from 'path';

function readSource(relativePath: string): string {
  return readFileSync(join(process.cwd(), relativePath), 'utf8');
}

const THEME_KEYBOARD_APPEARANCE = "keyboardAppearance={isDark ? 'dark' : 'light'}";

function countOccurrences(source: string, needle: string): number {
  return source.split(needle).length - 1;
}

// WR-14: every writing surface must drive the iOS keyboard appearance from the
// app theme (not the system theme) so dark-mode users don't get a light keyboard.
describe('writing surfaces keyboard appearance source contract', () => {
  it.each([
    ['src/components/ui/Input.tsx', 1],
    ['src/components/companion/CompanionInput.tsx', 1],
    ['src/components/ui/WritingField.tsx', 1],
    // The note's own editor. Its title is a WritingField.
    ['src/app/(tabs)/(journal)/note-detail.tsx', 1],
  ])('%s sets theme-driven keyboardAppearance on %i input(s)', (file, expectedCount) => {
    const source = readSource(file);
    expect(countOccurrences(source, THEME_KEYBOARD_APPEARANCE)).toBe(expectedCount);
  });

  it.each([
    ['src/components/reading/InlineReflectionJournal.tsx', 1],
    ['src/app/(tabs)/(today)/journal.tsx', 4],
    ['src/app/(tabs)/(journal)/note-detail.tsx', 1],
    ['src/components/home/InlineReflectComposer.tsx', 1],
    ['src/app/onboarding.tsx', 2],
  ])('%s writes through %i shared field(s) and leaves the keyboard to them', (file, expectedCount) => {
    const source = readSource(file);
    expect(countOccurrences(source, '<WritingField')).toBe(expectedCount);
    expect(source).not.toMatch(/<WritingField(?:(?!\/>)[\s\S])*keyboardAppearance/);
  });

  it('the check-in sheet writes through the shared Input only', () => {
    const source = readSource('src/components/CheckInSheet.tsx');
    expect(countOccurrences(source, '<Input\n')).toBe(2);
    expect(source).not.toMatch(/<TextInput\b(?!>)/);
    expect(source).not.toContain('keyboardAppearance');
  });

  it('the shared Input applies keyboardAppearance before rest-prop spread so callers can override', () => {
    const source = readSource('src/components/ui/Input.tsx');
    const appearanceIndex = source.indexOf(THEME_KEYBOARD_APPEARANCE);
    const restSpreadIndex = source.indexOf('{...rest}');
    expect(appearanceIndex).toBeGreaterThan(-1);
    expect(restSpreadIndex).toBeGreaterThan(-1);
    expect(appearanceIndex).toBeLessThan(restSpreadIndex);
  });
});
