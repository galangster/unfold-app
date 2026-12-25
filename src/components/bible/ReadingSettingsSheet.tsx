import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { useRouter } from 'expo-router';
import { GearSixIcon } from '@/components/icons';
import { ReaderBottomSheet } from '@/components/reader/ReaderBottomSheet';
import { ReaderAppearanceControls } from '@/components/reader/ReaderAppearanceControls';
import { MarginsControl } from '@/components/reader/MarginsControl';
import { ReaderLibraryRow } from '@/components/reader/ReaderLibraryRow';
import { useReaderBrightness } from '@/hooks/useReaderBrightness';
import { Spacing, IconSize, IconWeight, Size } from '@/constants/spacing';
import { DEFAULT_READING_MARGIN } from '@/lib/reading-margins';
import { useTheme } from '@/lib/theme';
import { useUnfoldStore } from '@/lib/store';
import { Toggle } from '@/components/ui/Toggle';
import { SegmentButton } from '@/components/ui/SegmentButton';
import type { BibleReaderSettings, ReadingFontId, ThemeMode } from '@/lib/store';
import { TRANSLATION_NOTICES, type TranslationNotice } from '@/lib/bible-translations';
import { Type } from '@/constants/typography';

interface ReadingSettingsSheetProps {
  visible: boolean;
  onClose: () => void;
  tabBarHeight: number;
  onOpenSavedVerses?: () => void;
  savedVersesCount?: number;
  isPremium?: boolean;
  onLockedFontPress?: () => void;
}

const LINE_HEIGHT_OPTIONS: Array<{ label: string; value: number }> = [
  { label: 'Close', value: 1.55 },
  { label: 'Compact', value: 1.8 },
  { label: 'Comfortable', value: 2.1 },
  { label: 'Relaxed', value: 2.5 },
];

const PAGE_LAYOUT_OPTIONS: Array<{ label: string; value: NonNullable<BibleReaderSettings['pageLayout']> }> = [
  { label: 'Paragraphs', value: 'paragraphs' },
  { label: 'Verse by verse', value: 'verses' },
];

const TRANSLATIONS = TRANSLATION_NOTICES.filter((one): one is TranslationNotice & { id: BibleReaderSettings['translation'] } => one.id !== 'WEB');

export function ReadingSettingsSheet({
  visible,
  onClose,
  onOpenSavedVerses,
  savedVersesCount,
  isPremium = true,
  onLockedFontPress = () => {},
}: ReadingSettingsSheetProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const settings = useUnfoldStore((state) => state.bibleReaderSettings);
  const themeMode = useUnfoldStore((state) => state.user?.themeMode ?? 'dark');
  const readingFont = useUnfoldStore((state) => state.user?.readingFont ?? 'source-serif');
  const updateSettings = useUnfoldStore((state) => state.updateBibleReaderSettings);
  const updateUser = useUnfoldStore((state) => state.updateUser);
  const readerBrightness = useReaderBrightness();

  return (
    <ReaderBottomSheet
      visible={visible}
      title="Reading settings"
      onClose={onClose}
      bottomInset={0}
      maxHeightRatio={0.6}
      dimsPage={false}
      testID="bible-reader-preferences-sheet"
    >
      <View style={styles.content}>
        <ReaderAppearanceControls
          themeMode={themeMode}
          onThemeModeChange={(mode: ThemeMode) => updateUser({ themeMode: mode })}
          brightness={readerBrightness.brightness}
          brightnessAvailable={readerBrightness.brightnessAvailable}
          onBrightnessChange={readerBrightness.setBrightness}
          onResetBrightness={readerBrightness.resetBrightness}
          bibleFontSize={settings.fontSize}
          onBibleFontSizeChange={(fontSize) => updateSettings({ fontSize })}
          readingFont={readingFont}
          onReadingFontChange={(font: ReadingFontId) => updateUser({ readingFont: font })}
          isPremium={isPremium}
          onLockedFontPress={onLockedFontPress}
        />

        <View style={styles.bibleBlock}>
          <View style={styles.controlGroup}>
            <Text style={[styles.label, { color: colors.text }]}>Line height</Text>
            <View style={styles.segmentRow}>
              {LINE_HEIGHT_OPTIONS.map((option) => {
                const selected = settings.lineHeightMultiplier === option.value;
                return (
                  <SegmentButton
                    key={option.value}
                    label={option.label}
                    selected={selected}
                    onPress={() => updateSettings({ lineHeightMultiplier: option.value })}
                    accessibilityLabel={`${option.label} line height`}
                    style={styles.half}
                  />
                );
              })}
            </View>
          </View>

          <MarginsControl value={settings.margin ?? DEFAULT_READING_MARGIN} onChange={(margin) => updateSettings({ margin })} />

          <View style={styles.controlGroup}>
            <Text style={[styles.label, { color: colors.text }]}>Page</Text>
            <View style={styles.segmentRow}>
              {PAGE_LAYOUT_OPTIONS.map((option) => (
                <SegmentButton
                  key={option.value}
                  label={option.label}
                  selected={(settings.pageLayout ?? 'paragraphs') === option.value}
                  onPress={() => updateSettings({ pageLayout: option.value })}
                  accessibilityLabel={option.label}
                  style={styles.half}
                />
              ))}
            </View>
          </View>

          <View style={styles.controlGroup}>
            <Text style={[styles.label, { color: colors.text }]}>Translation</Text>
            <View style={styles.segmentRow}>
              {TRANSLATIONS.map(({ id, name }) => (
                <SegmentButton
                  key={id}
                  label={name}
                  selected={settings.translation === id}
                  onPress={() => updateSettings({ translation: id })}
                  accessibilityLabel={name}
                  style={styles.half}
                />
              ))}
            </View>
          </View>

          <View>
            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: colors.text }]}>Verse numbers</Text>
              <Toggle
                value={settings.showVerseNumbers}
                onValueChange={(showVerseNumbers) => updateSettings({ showVerseNumbers })}
                accessibilityLabel="Verse numbers"
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={[styles.label, { color: colors.text }]}>Words of Jesus in red</Text>
              <Toggle
                value={settings.redLetters ?? true}
                onValueChange={(redLetters) => updateSettings({ redLetters })}
                accessibilityLabel="Words of Jesus in red"
              />
            </View>
          </View>
        </View>

        <View>
        {onOpenSavedVerses ? (
          <ReaderLibraryRow
            label="Highlights"
            count={savedVersesCount}
            testID="reader-saved-verses-row"
            onPress={onOpenSavedVerses}
            accessibilityLabel={`Open saved Bible highlights${savedVersesCount != null && savedVersesCount > 0 ? `, ${savedVersesCount} saved` : ''}`}
          />
        ) : null}

        {/* Entry to the full Settings screen. `from: 'bible'` lets
            useCrossTabBack return to the Bible tab on back. */}
        <ReaderLibraryRow
          label="All settings"
          icon={<GearSixIcon size={IconSize.lg} color={colors.text} weight={IconWeight.firm} />}
          testID="reader-all-settings-row"
          onPress={() => {
            onClose();
            router.push({ pathname: '/(tabs)/(you)/settings', params: { from: 'bible' } });
          }}
          accessibilityLabel="Open all settings"
        />
        </View>
      </View>
    </ReaderBottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing['3'],
  },
  bibleBlock: {
    gap: Spacing['3'],
  },
  controlGroup: {
    gap: Spacing['2'],
  },
  label: {
    ...Type.line.medium.sm,
  },
  segmentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing['2'],
  },
  half: { flexGrow: 1, flexBasis: '40%' },
  switchRow: { minHeight: Size.touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing['3'] },
});
