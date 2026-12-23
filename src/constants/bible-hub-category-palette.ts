import type { BibleCategory } from '@/lib/bible-constants';
import { compositeHex } from './contrast';

/**
 * Historical hub text colors from `42f1f99c^:src/lib/bible-constants.ts`.
 * Light Law / Minor Prophets / Prophecy are deepened only enough to hold
 * 4.5:1 on an 8% fill composited over LightColors.background.
 */
export const BIBLE_HUB_FILL_ALPHA = 0.08;
export const BIBLE_HUB_SELECTED_FILL_ALPHA = 0.15;

export const BIBLE_HUB_CATEGORY_TEXT_DARK: Record<BibleCategory, string> = {
  pentateuch: '#F59378',
  historical: '#B8B0A2',
  wisdom: '#A3C489',
  majorProphets: '#8DB6D8',
  minorProphets: '#7ED0BE',
  gospels: '#F59378',
  acts: '#7ED0BE',
  paulineEpistles: '#C79BD9',
  generalEpistles: '#9EB2E0',
  prophecy: '#7DD5A0',
};

export const BIBLE_HUB_CATEGORY_TEXT_LIGHT: Record<BibleCategory, string> = {
  pentateuch: '#B24831',
  historical: '#6E685E',
  wisdom: '#4A7038',
  majorProphets: '#3D6488',
  minorProphets: '#2D7667',
  gospels: '#B24831',
  acts: '#2D7667',
  paulineEpistles: '#7A4A90',
  generalEpistles: '#4A5E94',
  prophecy: '#2D7648',
};

export const BIBLE_HUB_OT_LEGEND: BibleCategory[] = [
  'pentateuch',
  'historical',
  'wisdom',
  'majorProphets',
  'minorProphets',
];

export const BIBLE_HUB_NT_LEGEND: BibleCategory[] = [
  'gospels',
  'acts',
  'paulineEpistles',
  'generalEpistles',
  'prophecy',
];

export function bibleHubCategoryText(category: BibleCategory, isDark: boolean): string {
  return isDark
    ? BIBLE_HUB_CATEGORY_TEXT_DARK[category]
    : BIBLE_HUB_CATEGORY_TEXT_LIGHT[category];
}

export function bibleHubCategoryFill(
  category: BibleCategory,
  isDark: boolean,
  background: string,
): string {
  return compositeHex(bibleHubCategoryText(category, isDark), background, BIBLE_HUB_FILL_ALPHA);
}

export function bibleHubBookChrome(input: {
  isDark: boolean;
  isSelected: boolean;
  background: string;
  accent: string;
  text: string;
  inputBackground: string;
}): { backgroundColor: string; borderColor: string; color: string } {
  if (input.isSelected) {
    return {
      backgroundColor: compositeHex(
        input.accent,
        input.background,
        BIBLE_HUB_SELECTED_FILL_ALPHA,
      ),
      borderColor: input.accent,
      color: input.isDark ? input.accent : input.text,
    };
  }

  return {
    backgroundColor: input.inputBackground,
    borderColor: 'transparent',
    color: input.text,
  };
}
