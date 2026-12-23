import { memo, type ReactNode } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { BookmarkSimpleIcon, HighlighterIcon, PencilLineIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize, IconWeight } from '@/constants/spacing';
import { alpha } from '@/components/ui';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { highlightSwatch } from '@/lib/highlight-palette';
import type { SavedItem } from '@/lib/saved-highlights';
import type { SavedBookmarkItem } from '@/lib/saved-items';
import { stripOuterQuotes } from '@/lib/cn';
import { Tint } from '@/constants/tint';

type ThemeColors = ReturnType<typeof useTheme>['colors'];

export { type HighlightKey } from '@/lib/highlight-palette';

/** Card radius shared with the swipe-action tray so the tray clips to the card. */
export const SAVED_CARD_RADIUS = Corner.cardPanel;
export const SAVED_CARD_GAP = Spacing['3'];

export function savedItemAccessibilityLabel(item: SavedItem): string {
  return `${item.source === 'bible' ? 'Bible' : 'Devotional'} ${item.kind}, ${item.contextLabel}: ${item.note ?? item.text}`;
}

export function bookmarkAccessibilityLabel(item: SavedBookmarkItem): string {
  return `Bookmark, ${item.label}, ${item.reference}: ${item.quote}`;
}

/**
 * The words that were saved, in the reading font they were read in, so they
 * stand apart from the reader's own note. A highlight keeps its color behind them.
 */
function Passage({ text, tint, colors, numberOfLines }: { text: string; tint?: string; colors: ThemeColors; numberOfLines?: number }) {
  const readingFont = useReadingFont();
  return (
    <View
      style={tint ? {
        backgroundColor: alpha(tint, Tint.soft),
        borderRadius: Corner.badge,
        paddingHorizontal: Spacing['2.5'],
        paddingVertical: Spacing[2],
      } : undefined}
    >
      <Text
        style={{ fontFamily: readingFont.body, fontSize: FontSize.base, color: colors.text, lineHeight: Leading[24] }}
        numberOfLines={numberOfLines}
      >
        "{text}"
      </Text>
    </View>
  );
}

/** The last line of every saved card: what it is, then where it came from. */
function Origin({ icon, label, colors }: { icon: ReactNode; label: string; colors: ThemeColors }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['2'], marginTop: Spacing['3'] }}>
      {icon}
      <Text style={{ flexShrink: 1, fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted }}>
        {label}
      </Text>
    </View>
  );
}

export const SavedRow = memo(function SavedRow({
  item,
  colors,
  isDark,
  onPress,
  /** Set when a parent wrapper already exposes the row to assistive tech. */
  accessibilityElementsHidden,
}: {
  item: SavedItem;
  colors: ThemeColors;
  isDark: boolean;
  onPress: (item: SavedItem) => void;
  accessibilityElementsHidden?: boolean;
}) {
  const accent = highlightSwatch(item.color);

  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={() => onPress(item)}
      style={{
        backgroundColor: colors.inputBackground,
        borderRadius: SAVED_CARD_RADIUS,
        padding: Spacing[5],
        marginBottom: SAVED_CARD_GAP,
      }}
      accessibilityRole="button"
      // contextLabel carries the location — "Genesis 1:1 (BSB)" for a verse,
      // the devotional title otherwise — so a screen reader can tell which
      // verse or devotional the text came from.
      accessibilityLabel={savedItemAccessibilityLabel(item)}
      accessibilityElementsHidden={accessibilityElementsHidden}
      importantForAccessibility={accessibilityElementsHidden ? 'no-hide-descendants' : undefined}
    >
      {item.kind === 'note' ? (
        <>
          <Text
            style={{ fontFamily: FontFamily.body, fontSize: FontSize.base, color: colors.text, lineHeight: Leading[24], marginBottom: Spacing['3'] }}
            numberOfLines={4}
          >
            {item.note}
          </Text>
          <Passage text={stripOuterQuotes(item.text)} tint={item.color === null ? undefined : accent} colors={colors} numberOfLines={2} />
          <Origin icon={<PencilLineIcon size={IconSize.sm} color={colors.accent} weight={IconWeight.base} />} label={`Note · ${item.contextLabel}`} colors={colors} />
        </>
      ) : (
        <>
          <Passage text={stripOuterQuotes(item.text)} tint={accent} colors={colors} />
          <Origin icon={<HighlighterIcon size={IconSize.sm} color={colors.accent} weight={IconWeight.on} />} label={`Highlight · ${item.contextLabel}`} colors={colors} />
        </>
      )}
    </TouchableOpacity>
  );
});

export const BookmarkRow = memo(function BookmarkRow({
  item,
  colors,
  onPress,
  accessibilityElementsHidden,
}: {
  item: SavedBookmarkItem;
  colors: ThemeColors;
  onPress: (item: SavedBookmarkItem) => void;
  accessibilityElementsHidden?: boolean;
}) {
  const { label, reference, quote } = item;
  return (
    <TouchableOpacity
      activeOpacity={PressOpacity.default}
      onPress={() => onPress(item)}
      style={{
        backgroundColor: colors.inputBackground,
        borderRadius: SAVED_CARD_RADIUS,
        padding: Spacing['5'],
        marginBottom: SAVED_CARD_GAP,
      }}
      accessibilityRole="button"
      accessibilityLabel={bookmarkAccessibilityLabel(item)}
      accessibilityElementsHidden={accessibilityElementsHidden}
      importantForAccessibility={accessibilityElementsHidden ? 'no-hide-descendants' : undefined}
    >
      <Passage text={quote} colors={colors} numberOfLines={4} />
      <Origin
        icon={<BookmarkSimpleIcon size={IconSize.sm} color={colors.accent} weight={IconWeight.on} />}
        label={`Bookmark · ${label} · ${reference}`}
        colors={colors}
      />
    </TouchableOpacity>
  );
});
