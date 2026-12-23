import { ACCENT_THEMES, DarkColors, LightColors } from '@/constants/colors';
import { getBookCategory, type BibleCategory } from '../bible-constants';
import {
  BIBLE_HUB_CATEGORY_TEXT_DARK,
  BIBLE_HUB_CATEGORY_TEXT_LIGHT,
  BIBLE_HUB_MIN_TEXT_CONTRAST,
  accentFillInk,
  bibleHubBookChrome,
  bibleHubCategoryFill,
  bibleHubCategoryText,
  contrastRatio,
} from '@/constants/bible-hub-category-palette';

const CATEGORIES = Object.keys(BIBLE_HUB_CATEGORY_TEXT_DARK) as BibleCategory[];


describe('bible hub category palette contrast', () => {
  it('keeps historical dark text and restored light hues at 4.5:1 on composited fills', () => {
    for (const category of CATEGORIES) {
      const darkText = bibleHubCategoryText(category, true);
      const lightText = bibleHubCategoryText(category, false);
      const darkFill = bibleHubCategoryFill(category, true, DarkColors.background);
      const lightFill = bibleHubCategoryFill(category, false, LightColors.background);
      expect(darkText).toBe(BIBLE_HUB_CATEGORY_TEXT_DARK[category]);
      expect(lightText).toBe(BIBLE_HUB_CATEGORY_TEXT_LIGHT[category]);
      expect(contrastRatio(darkText, darkFill)).toBeGreaterThanOrEqual(BIBLE_HUB_MIN_TEXT_CONTRAST);
      expect(contrastRatio(lightText, lightFill)).toBeGreaterThanOrEqual(BIBLE_HUB_MIN_TEXT_CONTRAST);
    }
  });

  it('deepens only the light Law, teal, and Prophecy hues that failed on an 8% fill', () => {
    expect(BIBLE_HUB_CATEGORY_TEXT_LIGHT.pentateuch).toBe('#B24831');
    expect(BIBLE_HUB_CATEGORY_TEXT_LIGHT.gospels).toBe('#B24831');
    expect(BIBLE_HUB_CATEGORY_TEXT_LIGHT.minorProphets).toBe('#2D7667');
    expect(BIBLE_HUB_CATEGORY_TEXT_LIGHT.acts).toBe('#2D7667');
    expect(BIBLE_HUB_CATEGORY_TEXT_LIGHT.prophecy).toBe('#2D7648');
    expect(BIBLE_HUB_CATEGORY_TEXT_LIGHT.historical).toBe('#6E685E');
    expect(BIBLE_HUB_CATEGORY_TEXT_DARK.pentateuch).toBe('#F59378');
    expect(BIBLE_HUB_CATEGORY_TEXT_DARK.acts).toBe('#7ED0BE');
  });

  it('keeps selected accent fills legible in both themes', () => {
    const darkSelected = bibleHubBookChrome({
      isDark: true,
      isSelected: true,
      background: DarkColors.background,
      accent: DarkColors.accent,
      text: DarkColors.text,
      inputBackground: DarkColors.inputBackground,
    });
    const lightSelected = bibleHubBookChrome({
      isDark: false,
      isSelected: true,
      background: LightColors.background,
      accent: LightColors.accent,
      text: LightColors.text,
      inputBackground: LightColors.inputBackground,
    });

    expect(darkSelected.borderColor).toBe(DarkColors.accent);
    expect(darkSelected.color).toBe(DarkColors.accent);
    expect(lightSelected.borderColor).toBe(LightColors.accent);
    expect(lightSelected.color).toBe(LightColors.text);
    expect(contrastRatio(darkSelected.color, darkSelected.backgroundColor)).toBeGreaterThanOrEqual(
      BIBLE_HUB_MIN_TEXT_CONTRAST,
    );
    expect(contrastRatio(lightSelected.color, lightSelected.backgroundColor)).toBeGreaterThanOrEqual(
      BIBLE_HUB_MIN_TEXT_CONTRAST,
    );
  });

  it('uses distinct History colors for OT History and Acts', () => {
    expect(bibleHubCategoryText(getBookCategory(6), false)).toBe('#6E685E');
    expect(bibleHubCategoryText(getBookCategory(44), false)).toBe('#2D7667');
    expect(bibleHubCategoryText(getBookCategory(6), true)).toBe('#B8B0A2');
    expect(bibleHubCategoryText(getBookCategory(44), true)).toBe('#7ED0BE');
  });

  it('uses single-accent rest chrome instead of category fills', () => {
    const rest = bibleHubBookChrome({
      isDark: true,
      isSelected: false,
      background: DarkColors.background,
      accent: DarkColors.accent,
      text: DarkColors.text,
      inputBackground: DarkColors.inputBackground,
    });

    expect(rest.backgroundColor).toBe(DarkColors.inputBackground);
    expect(rest.color).toBe(DarkColors.text);
    expect(rest.borderColor).toBe('transparent');
  });

  it('keeps accent-fill ink at 4.5:1, using black when the theme ink is too faint', () => {
    const cream = LightColors.contrastText ?? LightColors.background;
    const nearBlack = DarkColors.contrastText ?? DarkColors.background;

    expect(accentFillInk(LightColors.accent, cream)).toBe(cream);
    expect(contrastRatio(accentFillInk(DarkColors.accent, nearBlack), DarkColors.accent))
      .toBeGreaterThanOrEqual(BIBLE_HUB_MIN_TEXT_CONTRAST);

    for (const theme of ACCENT_THEMES) {
      const lightInk = accentFillInk(theme.light, cream);
      const darkInk = accentFillInk(theme.dark, nearBlack);
      expect(contrastRatio(lightInk, theme.light)).toBeGreaterThanOrEqual(BIBLE_HUB_MIN_TEXT_CONTRAST);
      expect(contrastRatio(darkInk, theme.dark)).toBeGreaterThanOrEqual(BIBLE_HUB_MIN_TEXT_CONTRAST);
    }

    // Accents too pale for the theme ink fall back to black.
    expect(accentFillInk('#9A7B3C', cream)).toBe('#000000');
  });
});
