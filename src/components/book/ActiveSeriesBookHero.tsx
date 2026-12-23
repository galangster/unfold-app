import { useRef } from 'react';
import { TouchableOpacity, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { GestureDetector } from 'react-native-gesture-handler';
import { bookActionLabel, bookDayCaption, bookPlaceLine, heroBookSize, type BookOpeningCover } from '@/lib/book-opening';
import { useBookPageOpening } from './useBookPageOpening';
import { bookPageColors } from './book-page-colors';
import { SeriesBookCover } from '@/components/bookshelf/SeriesBookCover';
import { projectBook } from '@/lib/series-book-geometry';
import { FontFamily, FontSize, Leading, Tracking } from '@/constants/fonts';
import { Spacing, PressOpacity } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import type { BookTodayPage } from '@/lib/book-of-seasons';
import type { ColorTheme } from '@/constants/colors';
import { Radius } from '@/constants/radius';

export function ActiveSeriesBookHero({
  page,
  book,
  colors,
  isDark,
  onContinue,
}: {
  page: BookTodayPage;
  book: BookOpeningCover;
  colors: ColorTheme;
  isDark: boolean;
  onContinue: (openingId?: string) => void;
}) {
  const pageRef = useRef<View>(null);
  const coverRef = useRef<View>(null);
  const { width, height, fontScale } = useWindowDimensions();
  const size = heroBookSize(width, height, fontScale);
  const opening = useBookPageOpening({ pageRef, coverRef, page, colors, isDark, onContinue, cover: book });
  const paper = bookPageColors(colors, isDark);
  const previewScale = size.width / 256;
  const board = projectBook(size.width, size.height);
  const interiorCaptionStyle = [styles.interiorCaption, { color: paper.muted, fontSize: 12 * previewScale, lineHeight: 18 * previewScale }];
  const actionLabel = bookActionLabel(page.action);
  const statusLine = bookPlaceLine(page);

  return (
    <View testID="active-series-book" accessibilityLabel="Your current reading" style={styles.hero}>
      {/* The canvas covers this source atomically with its book and backdrop. */}
      <View style={styles.coverWrap}>
        <GestureDetector gesture={opening.gesture}>
          <TouchableOpacity
            testID="active-series-cover"
            accessibilityRole="button"
            accessibilityLabel={`${book.title}. ${actionLabel ?? 'Reading is being prepared'}`}
            accessibilityHint="Opens this reading. You can also swipe the book to the left."
            accessibilityState={{ disabled: !page.canOpen }}
            onPress={page.canOpen ? opening.open : undefined}
            disabled={!page.canOpen}
            activeOpacity={PressOpacity.none}
          >
            <View
              onLayout={(event) => opening.onLayout(event.nativeEvent.layout.width, event.nativeEvent.layout.height)}
              style={{ width: size.width, height: size.height }}
            >
              {/* The page stays full size for its capture, but only shows behind the front board, never through the book's open corners. */}
              <View testID="book-interior-clip" pointerEvents="none" style={[styles.interiorClip, { width: board.frontWidth, height: board.frontHeight }]}>
                <View ref={pageRef} testID="book-interior-capture" cssInterop={false} collapsable={false}
                  accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                  style={[styles.interior, { width: size.width, height: size.height }, { backgroundColor: paper.surface, padding: 24 * previewScale, gap: 16 * previewScale }]}>
                  <Text allowFontScaling={false} style={interiorCaptionStyle}>{bookDayCaption(page)}</Text>
                  <Text accessibilityRole="header" allowFontScaling={false} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.6}
                    style={[styles.interiorTitle, { color: paper.ink, fontSize: 29 * previewScale, lineHeight: 34 * previewScale }]}>{page.title}</Text>
                  {page.invitation ? <Text allowFontScaling={false} numberOfLines={4} style={interiorCaptionStyle}>{page.invitation}</Text> : null}
                  {page.scriptureReference ? <Text allowFontScaling={false} style={[interiorCaptionStyle, { color: paper.accent }]}>{page.scriptureReference}</Text> : null}
                </View>
              </View>
              <View ref={coverRef} testID="book-cover-capture" cssInterop={false} collapsable={false}>
                <SeriesBookCover devotional={book} width={size.width} height={size.height} />
              </View>
            </View>
          </TouchableOpacity>
        </GestureDetector>
      </View>
      <Text style={[styles.caption, { color: colors.textMuted }]}>{bookDayCaption(page)}</Text>
      {page.chapterName ? <Text style={[styles.chapter, { color: colors.textMuted }]}>{page.chapterName}</Text> : null}
      {page.title ? <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{page.title}</Text> : null}
      {page.invitation ? <Text style={[styles.invitation, { color: colors.textMuted }]}>{page.invitation}</Text> : null}
      {actionLabel && page.canOpen ? (
        <TouchableOpacity
          testID="book-continue-reading"
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          accessibilityHint={statusLine}
          onPress={opening.open}
          activeOpacity={PressOpacity.soft}
          style={styles.continue}
        >
          <Text style={[styles.continueLabel, { color: colors.text, textDecorationColor: colors.accent }]}>{actionLabel}</Text>
          {statusLine ? <Text style={[styles.status, { color: colors.textMuted }]}>{statusLine}</Text> : null}
        </TouchableOpacity>
      ) : null}
      {(!actionLabel || !page.canOpen) && statusLine ? (
        <Text style={[styles.status, { color: colors.textMuted }]}>{statusLine}</Text>
      ) : null}
      {opening.showHint && actionLabel && page.canOpen ? (
        <Text style={[styles.hint, { color: colors.textMuted }]} pointerEvents="none">
          Swipe left to open
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  interiorClip: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  interior: { justifyContent: 'center', borderRadius: Radius.xs, overflow: 'hidden' },
  interiorCaption: { fontFamily: FontFamily.body },
  interiorTitle: { fontFamily: FontFamily.display, flexShrink: 1 },
  hero: {
    marginBottom: Spacing['8'],
  },
  coverWrap: {
    alignSelf: 'center',
    marginBottom: Spacing['6'],
  },
  caption: {
    ...Typography.cardMeta,
    fontVariant: ['tabular-nums'],
    marginBottom: Spacing['2'],
  },
  chapter: {
    ...Typography.cardMeta,
    marginBottom: Spacing['2'],
  },
  title: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.headline,
    lineHeight: Leading[36],
    letterSpacing: Tracking.tight,
    marginBottom: Spacing['2'],
  },
  invitation: {
    fontFamily: FontFamily.body,
    fontSize: FontSize.sm,
    lineHeight: Leading[22],
    maxWidth: 280,
    marginBottom: Spacing['2'],
  },
  continue: {
    minHeight: 44,
    paddingTop: Spacing['3'],
    paddingBottom: Spacing['2'],
  },
  continueLabel: {
    fontFamily: FontFamily.display,
    fontSize: FontSize.xl,
    lineHeight: Leading[28],
    textDecorationLine: 'underline',
    textDecorationStyle: 'solid',
  },
  status: {
    marginTop: Spacing['1.5'],
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    lineHeight: Leading[18],
  },
  hint: {
    marginTop: Spacing['2'],
    fontFamily: FontFamily.ui,
    fontSize: FontSize.xs,
    lineHeight: Leading[18],
  },
});
