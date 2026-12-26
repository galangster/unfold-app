import * as fs from 'fs';
import * as path from 'path';

const src = fs.readFileSync(
  path.join(__dirname, '../../app/(tabs)/(today)/journal.tsx'),
  'utf8',
);

const dismissStart = src.indexOf('<PressFade accessible={false} activeOpacity={PressOpacity.none}');

describe('JA-1 journal composer keyboard-dismiss wrapper', () => {
  it('keeps the full-screen dismiss wrapper out of the accessibility tree', () => {
    expect(dismissStart).toBeGreaterThan(-1);
    expect(src.slice(dismissStart, src.indexOf('>', dismissStart) + 1)).toContain('onPress={Keyboard.dismiss}');
    expect(src.slice(dismissStart, src.indexOf('>', dismissStart) + 1)).not.toContain('accessibilityElementsHidden');
    expect(src.slice(dismissStart, src.indexOf('>', dismissStart) + 1)).not.toContain('importantForAccessibility');
  });
});
