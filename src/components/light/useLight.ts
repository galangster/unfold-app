import { ACCENT_THEMES } from '@/constants/colors';
import { useTheme } from '@/lib/theme';

/**
 * The color light takes. The light theme's accents are dark enough to read as
 * words, so on paper they would fall as a shadow; there the light is the dark
 * theme's version of the same accent.
 */
export function useLight() {
  const { colors, isDark } = useTheme();
  const paired = ACCENT_THEMES.find((theme) => theme.light === colors.accent)?.dark;
  return {
    light: isDark ? colors.accent : paired ?? colors.accent,
    mode: isDark ? ('dark' as const) : ('light' as const),
  };
}
