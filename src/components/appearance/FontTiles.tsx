import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LockSimpleIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { FontFamily, FontSize, Leading } from '@/constants/fonts';
import { Corner } from '@/constants/radius';
import { IconSize, IconWeight, Spacing } from '@/constants/spacing';
import { usePremiumAccessPolicy } from '@/hooks/usePremiumAccessPolicy';
import { DEFAULT_READING_FONT_ID, useReadingFontLoaded } from '@/lib/reading-font-availability';
import { loadAllReadingFonts } from '@/lib/reading-fonts-loader';
import { READING_FONTS, type ReadingFont, type ReadingFontId } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { ChosenRing } from './ChosenRing';

/** Above this, three names no longer fit side by side. */
const TWO_ACROSS_FROM = 1.15;

interface FontTilesProps {
  /** The font the reader picked. Once Premium has ended, the free one is marked, since that is what they see. */
  value: ReadingFontId;
  onChange: (value: ReadingFontId) => void;
  isPremium: boolean;
  onLockedPress: () => void;
}

/** Every reading font, written in itself. */
export function FontTiles({ value, onChange, isPremium, onLockedPress }: FontTilesProps) {
  const shown = usePremiumAccessPolicy() === 'denied' ? DEFAULT_READING_FONT_ID : value;

  // Only the default family loads with the app. This is the one place that shows them all.
  useEffect(() => {
    void loadAllReadingFonts();
  }, []);

  return (
    <View style={styles.grid}>
      {READING_FONTS.map((font) => {
        const locked = !isPremium && font.id !== DEFAULT_READING_FONT_ID;
        return (
          <FontTile
            key={font.id}
            font={font}
            chosen={font.id === shown}
            locked={locked}
            onPress={() => (locked ? onLockedPress() : onChange(font.id))}
          />
        );
      })}
    </View>
  );
}

function FontTile({ font, chosen, locked, onPress }: { font: ReadingFont; chosen: boolean; locked: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const loaded = useReadingFontLoaded(font.id);

  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${font.name} reading font${locked ? ', needs Premium' : ''}`}
      accessibilityHint={font.preview}
      accessibilityState={{ selected: chosen }}
      style={[
        styles.tile,
        fontScale > TWO_ACROSS_FROM ? styles.half : styles.third,
        { backgroundColor: chosen ? colors.fillSelected : colors.fillSubtle },
      ]}
    >
      <Text maxFontSizeMultiplier={1} style={[styles.letters, { color: colors.text, fontFamily: loaded ? font.regular : undefined }]}>
        Aa
      </Text>
      <Text
        style={[
          styles.name,
          { color: chosen ? colors.text : colors.textMuted, fontFamily: chosen ? FontFamily.uiMedium : FontFamily.ui },
        ]}
      >
        {font.name}
      </Text>
      {locked && (
        <View style={styles.lock}>
          <LockSimpleIcon size={IconSize.xs} color={colors.textMuted} weight={IconWeight.firm} />
        </View>
      )}
      <ChosenRing chosen={chosen} color={colors.accent} style={styles.ring} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2'] },
  tile: {
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: Spacing['2.5'],
    paddingHorizontal: Spacing['1'],
    borderRadius: Corner.cardNested,
  },
  third: { flexBasis: '30%' },
  half: { flexBasis: '45%' },
  letters: { fontSize: FontSize['2xl'], lineHeight: Leading['32'] },
  name: { fontSize: FontSize.xs, lineHeight: Leading['16'], textAlign: 'center' },
  lock: { position: 'absolute', top: Spacing['2'], right: Spacing['2'] },
  ring: { borderRadius: Corner.cardNested },
});
