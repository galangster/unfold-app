import type { ReactNode } from 'react';
import { TouchableOpacity, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import Slider from '@react-native-community/slider';
import { LockSimpleIcon } from '@/components/icons';
import { FontFamily, FontSize as TypeSize, Leading } from '@/constants/fonts';
import { Spacing, PressOpacity, IconSize, IconWeight, Size } from '@/constants/spacing';
import { FONT_SIZE_VALUES, READING_BODY_SIZES, fontSizeForBody } from '@/lib/reading-size';
import { TextSizeStepper } from './TextSizeStepper';
import { useTheme } from '@/lib/theme';
import { SegmentButton } from '@/components/ui/SegmentButton';
import {
  READING_FONTS,
  type FontSize,
  type ReadingFontId,
  type ThemeMode,
} from '@/lib/store';

type ThemeOption = { label: string; value: ThemeMode; accessibilityLabel: string };

interface ReaderAppearanceControlsProps {
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;

  brightness: number | null;
  brightnessAvailable: boolean;
  onBrightnessChange: (value: number) => void;
  onResetBrightness?: () => void;

  fontSizeKind?: FontSize;
  onFontSizeKindChange?: (value: FontSize) => void;

  bibleFontSize?: number;
  onBibleFontSizeChange?: (value: number) => void;

  readingFont: ReadingFontId;
  onReadingFontChange: (font: ReadingFontId) => void;
  isPremium: boolean;
  onLockedFontPress: () => void;
}

const THEME_OPTIONS: ThemeOption[] = [
  { label: 'System', value: 'system', accessibilityLabel: 'Use system theme' },
  { label: 'Light', value: 'light', accessibilityLabel: 'Use light theme' },
  { label: 'Dark', value: 'dark', accessibilityLabel: 'Use dark theme' },
];

const MIN_BIBLE_FONT_SIZE = 14;
const MAX_BIBLE_FONT_SIZE = 28;
const BIBLE_FONT_SIZES = Array.from({ length: MAX_BIBLE_FONT_SIZE - MIN_BIBLE_FONT_SIZE + 1 }, (_, i) => MIN_BIBLE_FONT_SIZE + i);
const FREE_READING_FONT_ID: ReadingFontId = 'source-serif';

export function ReaderAppearanceControls({
  themeMode,
  onThemeModeChange,
  brightness,
  brightnessAvailable,
  onBrightnessChange,
  onResetBrightness,
  fontSizeKind,
  onFontSizeKindChange,
  bibleFontSize,
  onBibleFontSizeChange,
  readingFont,
  onReadingFontChange,
  isPremium,
  onLockedFontPress,
}: ReaderAppearanceControlsProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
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
              sizes={READING_BODY_SIZES}
              value={FONT_SIZE_VALUES[fontSizeKind].body}
              onChange={(body) => onFontSizeKindChange(fontSizeForBody(body))}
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
            minimumTrackTintColor={colors.accent}
            maximumTrackTintColor={colors.borderStrong}
            thumbTintColor={colors.text}
            onValueChange={onBrightnessChange}
            accessibilityRole="adjustable"
            accessibilityLabel="Reader brightness"
            accessibilityState={{ disabled: false }}
          />
        ) : (
          <Text style={[styles.helperText, { color: colors.textMuted }]}>Brightness is not available on this device.</Text>
        )}
        {brightnessAvailable && onResetBrightness ? (
          <TouchableOpacity
            style={styles.resetButton}
            onPress={onResetBrightness}
            activeOpacity={PressOpacity.default}
            accessibilityRole="button"
            accessibilityLabel="Reset reader brightness to system level"
            accessibilityState={{ disabled: false }}
          >
            <Text style={[styles.resetText, { color: colors.accent }]}>Reset</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.group}>
        <Text style={[styles.label, { color: colors.text }]}>Theme</Text>
        <View style={styles.choices}>
          {THEME_OPTIONS.map(({ label, value, accessibilityLabel }) => (
            <SegmentButton
              key={value}
              label={label}
              selected={themeMode === value}
              onPress={() => onThemeModeChange(value)}
              accessibilityLabel={accessibilityLabel}
              style={styles.segment}
            />
          ))}
        </View>
      </View>

      <View style={styles.group}>
        <Text style={[styles.label, { color: colors.text }]}>Reading font</Text>
        <View style={styles.choices}>
          {READING_FONTS.map((font) => {
            const locked = !isPremium && font.id !== FREE_READING_FONT_ID;
            return (
              <SegmentButton
                key={font.id}
                label={font.name}
                selected={readingFont === font.id}
                icon={locked ? <LockSimpleIcon size={IconSize.xs} color={colors.textMuted} weight={IconWeight.firm} /> : undefined}
                onPress={() => (locked ? onLockedFontPress() : onReadingFontChange(font.id))}
                accessibilityLabel={`${font.name} reading font${locked ? ', Premium locked' : ''}`}
                accessibilityHint={font.preview}
                style={fontScale > 1.15 ? styles.fontHalf : styles.fontThird}
              />
            );
          })}
        </View>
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
    fontFamily: FontFamily.uiMedium,
    fontSize: TypeSize.sm,
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing['2'],
  },
  segment: { flex: 1 },
  slider: { flex: 1 },
  // Three fonts to a line, or two once the letters are larger.
  fontThird: { flexGrow: 1, flexBasis: '30%', paddingHorizontal: Spacing['1'] },
  fontHalf: { flexGrow: 1, flexBasis: '45%' },
  resetButton: {
    minHeight: Size.touch,
    justifyContent: 'center',
    paddingLeft: Spacing['2'],
  },
  resetText: {
    fontFamily: FontFamily.uiMedium,
    fontSize: TypeSize.sm,
  },
  helperText: {
    flex: 1,
    fontFamily: FontFamily.ui,
    fontSize: TypeSize.sm,
    lineHeight: Leading[20],
  },
});
