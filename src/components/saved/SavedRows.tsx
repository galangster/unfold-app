import { memo } from 'react';
import { View, TouchableOpacity } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { BookmarkSimpleIcon, PencilLineIcon } from '@/components/icons';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Radius } from '@/constants/radius';
import { Spacing, PressOpacity, IconSize } from '@/constants/spacing';
import { alpha } from '@/components/ui';
import { useTheme } from '@/lib/theme';
import { highlightSwatch } from '@/lib/highlight-palette';
import type { SavedItem } from '@/lib/saved-highlights';
import type { SavedBookmarkItem } from '@/lib/saved-items';
import { stripOuterQuotes } from '@/lib/cn';

type ThemeColors = ReturnType<typeof useTheme>['colors'];

export { HIGHLIGHT_COLORS, type HighlightKey } from '@/lib/highlight-palette';

/** Card radius shared with the swipe-action tray so the tray clips to the card. */
export const SAVED_CARD_RADIUS = Radius.lg;
export const SAVED_CARD_GAP = Spacing['3'];

export function savedItemAccessibilityLabel(item: SavedItem): string {
  return `${item.source === 'bible' ? 'Bible' : 'Devotional'} ${item.kind}, ${item.contextLabel}: ${item.note ?? item.text}`;
}

export function bookmarkAccessibilityLabel(item: SavedBookmarkItem): string {
  return `Bookmark, ${item.label}, ${item.reference}: ${item.quote}`;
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
  const accent = highlightSwatch(item.color, isDark);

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
            style={{
              fontFamily: FontFamily.body,
              fontSize: FontSize.base,
              color: colors.text,
              lineHeight: Leading[24],
              marginBottom: Spacing['3'],
            }}
            numberOfLines={4}
          >
            {item.note}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing['2'], marginBottom: Spacing['2'] }}>
            <PencilLineIcon size={IconSize.sm} color={colors.accent} weight="light" />
            <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.xs, color: colors.accent }}>
              Note · {item.contextLabel}
            </Text>
            {item.color !== null && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['1.5'] }}>
                <View style={{ width: 7, height: 7, borderRadius: Radius.full, backgroundColor: accent }} />
                <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textSubtle }}>
                  Highlighted verse
                </Text>
              </View>
            )}
          </View>
          <Text
            style={{ fontFamily: FontFamily.body, fontSize: FontSize.sm, color: colors.textMuted, lineHeight: Leading[22] }}
            numberOfLines={2}
          >
            {item.text}
          </Text>
        </>
      ) : (
        <>
          {/* Quoted text with inline highlight tint */}
          <View
            style={{
              backgroundColor: alpha(accent, 0.08),
              borderRadius: Radius.tag,
              paddingHorizontal: Spacing['2.5'],
              paddingVertical: Spacing[2],
              marginBottom: Spacing['3'],
            }}
          >
            <Text style={{ fontFamily: FontFamily.bodyItalic, fontSize: FontSize.base, color: colors.text, lineHeight: Leading[24] }}>
              "{stripOuterQuotes(item.text)}"
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing['2'] }}>
            <View style={{ width: 8, height: 8, borderRadius: Radius.full, backgroundColor: accent }} />
            <Text style={{ fontFamily: FontFamily.ui, fontSize: FontSize.xs, color: colors.textMuted }}>
              {item.contextLabel}
            </Text>
          </View>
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
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing['2'], gap: Spacing['2'] }}>
        <BookmarkSimpleIcon size={IconSize.sm} color={colors.accent} weight="fill" />
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.xs, color: colors.accent, letterSpacing: Tracking.wider }}>
          {label}
        </Text>
        <Text style={{ fontFamily: FontFamily.uiMedium, fontSize: FontSize.xs, color: colors.textSubtle, letterSpacing: Tracking.wider }}>
          · {reference}
        </Text>
      </View>
      <Text
        style={{ fontFamily: FontFamily.bodyItalic, fontSize: FontSize.subhead, color: colors.text, lineHeight: Leading[22] }}
        numberOfLines={3}
      >
        "{quote}"
      </Text>
    </TouchableOpacity>
  );
});
