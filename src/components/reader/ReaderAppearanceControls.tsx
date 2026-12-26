import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { Slider } from '@/components/ui/Slider';
import { Spacing, Size } from '@/constants/spacing';
import { FONT_SIZE_VALUES, READING_BODY_SIZES, fontSizeForBody } from '@/lib/reading-size';
import { TextSizeStepper } from './TextSizeStepper';
import { useTheme } from '@/lib/theme';
import { FontTiles } from '@/components/appearance/FontTiles';
import { ThemePages } from '@/components/appearance/ThemePages';
import { useReadingFont } from '@/lib/useReadingFont';
import type { FontSize, ReadingFontId, ThemeMode } from '@/lib/store';
import { Type } from '@/constants/typography';
import { PressFade } from '@/components/ui/PressFade';

interface ReaderAppearanceControlsProps {
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;

  brightness: number | null;
  brightnessAvailable: boolean;
  onBrightnessChange: (value: number) => void;
  onResetBrightness?: () => void;

  fontSizeKind?: FontSize;
  /** What a wide page adds to the size (`widePageExtra`), so the number is the one on the page. */
  bodyExtra?: number;
  onFontSizeKindChange?: (value: FontSize) => void;

  bibleFontSize?: number;
  onBibleFontSizeChange?: (value: number) => void;

  /** How the pages stand, under the text size. */
  pages?: ReactNode;

  readingFont: ReadingFontId;
  onReadingFontChange: (font: ReadingFontId) => void;
  isPremium: boolean;
  onLockedFontPress: () => void;
}

const MIN_BIBLE_FONT_SIZE = 14;
const MAX_BIBLE_FONT_SIZE = 28;
const BIBLE_FONT_SIZES = Array.from({ length: MAX_BIBLE_FONT_SIZE - MIN_BIBLE_FONT_SIZE + 1 }, (_, i) => MIN_BIBLE_FONT_SIZE + i);

export function ReaderAppearanceControls({
  themeMode,
  onThemeModeChange,
  brightness,
  brightnessAvailable,
  onBrightnessChange,
  onResetBrightness,
  fontSizeKind,
  bodyExtra = 0,
  onFontSizeKindChange,
  bibleFontSize,
  onBibleFontSizeChange,
  pages,
  readingFont,
  onReadingFontChange,
  isPremium,
  onLockedFontPress,
}: ReaderAppearanceControlsProps) {
  const { colors } = useTheme();
  const face = useReadingFont().body;
  const sliderValue = brightness ?? 0.5;

  // One line for each control and no boxes around them, so the page being
  // changed stays in view above the sheet.
  const textSizeRow = (stepper: ReactNode) => (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.text }]}>Text size</Text>
      {stepper}
    </View>
  );

  return (
    <View style={styles.container}>
      {fontSizeKind && onFontSizeKindChange
        ? textSizeRow(
            <TextSizeStepper
              sizes={READING_BODY_SIZES.map((body) => body + bodyExtra)}
              value={FONT_SIZE_VALUES[fontSizeKind].body + bodyExtra}
              onChange={(body) => onFontSizeKindChange(fontSizeForBody(body - bodyExtra))}
            />,
          )
        : null}

      {bibleFontSize != null && onBibleFontSizeChange
        ? textSizeRow(
            <TextSizeStepper
              sizes={BIBLE_FONT_SIZES}
              value={bibleFontSize}
              onChange={onBibleFontSizeChange}
              name="Bible text size"
            />,
          )
        : null}

      {pages}

      <View style={styles.row}>
        <Text style={[styles.label, { color: colors.text }]}>Brightness</Text>
        {brightnessAvailable ? (
          <Slider
            testID="reader-brightness-slider"
            style={styles.slider}
            value={sliderValue}
            minimumValue={0.15}
            maximumValue={1}
            step={0.01}
            onValueChange={onBrightnessChange}
            accessibilityRole="adjustable"
            accessibilityLabel="Reader brightness"
            accessibilityState={{ disabled: false }}
          />
        ) : (
          <Text style={[styles.helperText, { color: colors.textMuted }]}>Brightness is not available on this device.</Text>
        )}
        {brightnessAvailable && onResetBrightness ? (
          <PressFade
            style={styles.resetButton}
            onPress={onResetBrightness}
            accessibilityRole="button"
            accessibilityLabel="Reset reader brightness to system level"
            accessibilityState={{ disabled: false }}
          >
            <Text style={[styles.resetText, { color: colors.accent }]}>Reset</Text>
          </PressFade>
        ) : null}
      </View>

      <View style={styles.group}>
        <Text style={[styles.label, { color: colors.text }]}>Theme</Text>
        <ThemePages value={themeMode} onChange={onThemeModeChange} face={face} />
      </View>

      <View style={styles.group}>
        <Text style={[styles.label, { color: colors.text }]}>Reading font</Text>
        <FontTiles value={readingFont} onChange={onReadingFontChange} isPremium={isPremium} onLockedPress={onLockedFontPress} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing['3'],
  },
  row: {
    minHeight: Size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing['3'],
  },
  group: {
    gap: Spacing['2'],
  },
  label: {
    ...Type.line.medium.sm,
  },
  slider: { flex: 1 },
  resetButton: {
    minHeight: Size.touch,
    justifyContent: 'center',
    paddingLeft: Spacing['2'],
  },
  resetText: {
    ...Type.line.medium.sm,
  },
  helperText: {
    flex: 1,
    ...Type.block.text.sm,
  },
});
