import { shouldStackSettingsPreferenceRow } from '../preference-row-layout';

// The card is the window less 24pt on each side.
const card = (windowWidth: number) => windowWidth - 48;

describe('settings preference-row layout budget', () => {
  it.each([402, 375])('keeps one line on a %ipt phone at default text', (width) => {
    expect(shouldStackSettingsPreferenceRow(card(width), 1)).toBe(false);
  });

  it('puts the control under the label on a 320pt window', () => {
    expect(shouldStackSettingsPreferenceRow(card(320), 1)).toBe(true);
  });

  it.each([1.64, 2, 2.5, 3])('puts the control under the label at %fx text on every phone', (fontScale) => {
    for (const width of [320, 375, 402]) {
      expect(shouldStackSettingsPreferenceRow(card(width), fontScale)).toBe(true);
    }
  });

  it('stacks until there is a real width and text size to go by', () => {
    expect(shouldStackSettingsPreferenceRow(0, 1)).toBe(true);
    expect(shouldStackSettingsPreferenceRow(354, Number.NaN)).toBe(true);
  });
});
