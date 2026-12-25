import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { OptionRow } from '@/components/ui/OptionRow';
import { SegmentButton } from '@/components/ui/SegmentButton';
import { Gap, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { dateName, nextEaster } from '@/lib/church-year';
import { YEAR_KEEP_WORDS, YEAR_KEEPS, type YearChoice, type YearEaster, type YearKeep } from '@/lib/church-year-choice';
import { useTheme } from '@/lib/theme';

const EASTERS: Record<YearEaster, string> = { western: 'Easter', eastern: 'Orthodox' };

/** How much of the year someone keeps, and whose Easter. The ring over it answers at once. */
export function YearAsk({ today, choice, onChoose }: { today: number; choice: YearChoice; onChoose: (change: Partial<YearChoice>) => void }) {
  const { colors } = useTheme();
  return (
    <View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>How do you keep the year?</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="How do you keep the year?">
        {YEAR_KEEPS.map((keep: YearKeep, index) => (
          <OptionRow
            key={keep}
            {...YEAR_KEEP_WORDS[keep]}
            selected={choice.keep === keep}
            last={index === YEAR_KEEPS.length - 1}
            inset={false}
            onPress={() => onChoose({ keep })}
          />
        ))}
      </View>
      {choice.keep === 'none' ? null : (
        <View style={styles.easters}>
          {(['western', 'eastern'] as const).map((easter) => {
            const label = `${EASTERS[easter]}, ${dateName(nextEaster(today, easter))}`;
            return (
              <SegmentButton
                key={easter}
                label={label}
                accessibilityLabel={easter === 'eastern' ? `Orthodox Easter, ${dateName(nextEaster(today, easter))}` : label}
                selected={choice.easter === easter}
                onPress={() => onChoose({ easter })}
                style={styles.easter}
              />
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...Type.block.title['2xl'], marginBottom: Spacing['1'] },
  easters: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing['2'], marginTop: Gap.inside },
  easter: { flexGrow: 1, flexBasis: Spacing['40'] - Spacing['5'] },
});
