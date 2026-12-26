/**
 * CompanionOrb always rendered a TouchableOpacity with accessibilityRole
 * "button", even for decorative orbs that pass no onPress — VoiceOver
 * announced "Companion orb, button" for something you can't actually press.
 * It should fall back to a plain, non-accessible View when onPress is absent.
 * Ask keeps one decorative orb in the toolbar.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync(join(__dirname, '../../components/CompanionOrb.tsx'), 'utf8');

describe('CompanionOrb touchable-only-when-pressable source contract', () => {
  it('only makes the orb pressable when onPress is provided', () => {
    expect(source).toMatch(/\{onPress \? \(\s*<PressFade/);
  });

  it('renders a plain View with no accessibility role/label as the non-pressable fallback', () => {
    const fallbackStart = source.indexOf('<View style={{ width: size, height: size }}>');
    const fallbackBlock = source.slice(fallbackStart, fallbackStart + 160);
    expect(fallbackStart).toBeGreaterThan(-1);
    expect(fallbackBlock).toContain('{face}');
    expect(fallbackBlock).not.toContain('accessibilityRole');
    expect(fallbackBlock).not.toContain('accessibilityLabel');
  });
});
