import { DarkColors, LightColors } from '@/constants/colors';
import { resolveGeneratingPalette } from '../generating-palette';

describe('resolveGeneratingPalette', () => {
  it.each([['dark', DarkColors], ['light', LightColors]] as const)('follows the %s theme and fills its buttons with the accent', (_, theme) => {
    const colors = resolveGeneratingPalette(theme);

    expect(colors).toEqual({
      ...theme,
      cardBackground: theme.backgroundElevated,
      buttonBackground: theme.accent,
      buttonBackgroundPressed: theme.accent,
      contrastText: theme.background,
    });
  });

  it('uses readable ink for the saved Gold accent, which is lighter than the base theme gold', () => {
    const colors = resolveGeneratingPalette({ ...LightColors, accent: '#9A7B3C' });

    expect(colors.buttonBackground).toBe('#9A7B3C');
    expect(colors.contrastText).toBe('#000000');
  });

  it('uses light ink if a custom dark-mode accent is too dark for the usual ink', () => {
    const colors = resolveGeneratingPalette({ ...DarkColors, accent: '#395D93' });

    expect(colors.contrastText).toBe('#FFFFFF');
  });
});
