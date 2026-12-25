import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { CaretRightIcon, CircleIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { GlassSurface } from '@/components/ui/GlassSurface';
import { PressFade } from '@/components/ui/PressFade';
import { Corner } from '@/constants/radius';
import { IconSize, IconWeight, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useCalendarNow } from '@/hooks/useCalendarNow';
import { dayOfDate, yearDay } from '@/lib/church-year';
import { useYearChoice } from '@/lib/church-year-choice';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';

/** Where today stands in the year, for whoever keeps it. A day that is nothing by itself leaves the name of the place. */
export function YearRow() {
  const { colors } = useTheme();
  const router = useRouter();
  const today = dayOfDate(useCalendarNow());
  const { keep, easter } = useYearChoice();
  if (keep === 'none') return null;
  const day = yearDay(today, { keep, easter });
  const named = keep === 'every' || day.feast;
  return (
    <PressFade
      onPress={() => {
        Touch.tap();
        router.push('/year');
      }}
      accessibilityRole="button"
      accessibilityLabel={named ? `${day.name}. Open the year` : 'Open the year'}
      testID="today-year"
    >
      <GlassSurface radius={Corner.cardPanel} style={styles.year}>
        <CircleIcon size={IconSize.lg} color={colors.accent} weight={IconWeight.base} />
        <Text style={[styles.label, styles.day, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={TextCap.label}>{named ? day.name : 'The year, from here'}</Text>
        {named ? <Text style={[styles.place, { color: colors.textMuted }]} numberOfLines={1} maxFontSizeMultiplier={TextCap.label}>The year</Text> : null}
        <CaretRightIcon size={IconSize.sm} color={colors.textSubtle} weight={IconWeight.base} />
      </GlassSurface>
    </PressFade>
  );
}

const styles = StyleSheet.create({
  year: { minHeight: Size.large, paddingHorizontal: Spacing['4'], flexDirection: 'row', alignItems: 'center', gap: Spacing['3'] },
  label: { ...Type.line.medium.xs },
  day: { flex: 1 },
  place: { ...Type.line.text.xs },
});
