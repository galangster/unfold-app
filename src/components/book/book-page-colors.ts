import { BOOK_PAGE } from '@/constants/palettes';
import type { ColorTheme } from '@/constants/colors';

export type BookPageColors = {
  ink: string;
  muted: string;
  accent: string;
  surface: string;
  light: string;
  fold: string;
  rim: string;
  rule: string;
};

export function bookPageColors(colors: ColorTheme, isDark: boolean): BookPageColors {
  return { ...(isDark ? BOOK_PAGE.dark : BOOK_PAGE.light), ink: colors.text, accent: colors.accent };
}
