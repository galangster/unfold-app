import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { CrisisResourcesCard } from '@/components/journal/CrisisResourcesCard';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { SegmentButton } from '@/components/ui/SegmentButton';
import { Gap, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { Arrive, Leave } from '@/lib/arrive';
import { beat } from '@/constants/animations';
import { Touch } from '@/lib/haptics';
import { lengthsOf, minutesOf, type Meditation } from '@/lib/meditation/model';
import { HELP_DOOR, meditationsIn, type Place } from '@/lib/meditation/places';
import { useMeditationChoices } from '@/lib/meditation/state';
import { useTheme } from '@/lib/theme';
import { MeditationRow } from './MeditationRow';

const CRISIS = { selfHarm: true, abuse: false, assault: false } as const;

/** What is found in a place: one meditation, ready to begin, and the others under it. */
export function PlacePanel({ place, chosen, onChoose, onOptions, onBegin, padBottom }: {
  place: Place;
  chosen: Meditation;
  onChoose: (meditation: Meditation) => void;
  /** Guidance, voice and sound. */
  onOptions: () => void;
  onBegin: (meditation: Meditation) => void;
  padBottom: number;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const { length, saved, set } = useMeditationChoices();
  const others = useMemo(() => meditationsIn(place).filter(({ id }) => id !== chosen.id), [chosen.id, place]);
  const lengths = lengthsOf(chosen.practice);
  return (
    <Animated.View
      key={place.id}
      style={styles.fill}
      entering={reducedMotion ? undefined : Arrive.linger(beat(2))}
      exiting={reducedMotion ? undefined : Leave.quick()}
      testID="meditate-place"
    >
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.content, { paddingBottom: padBottom + Spacing['8'] }]}
        showsVerticalScrollIndicator={false}
      >
        <Text accessibilityRole="header" style={[styles.name, { color: colors.text }]}>{place.name}</Text>
        <Text style={[styles.verse, { color: colors.textMuted }]}>
          {`${place.line} `}
          <Text style={{ color: colors.accent }}>{place.reference}</Text>
        </Text>

        {/* People to call come before anything to listen to. */}
        {place.id === HELP_DOOR ? <View style={styles.crisis}><CrisisResourcesCard crisis={CRISIS} /></View> : null}
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{chosen.title}</Text>
        <Text style={[styles.line, { color: colors.textMuted }]}>{chosen.line}</Text>

        <View style={styles.lengths}>
          {lengths.length > 1 ? lengths.map((id) => (
            <SegmentButton
              key={id}
              label={`${minutesOf(chosen.practice, id)} min`}
              selected={length === id}
              accessibilityLabel={`${minutesOf(chosen.practice, id)} minutes`}
              onPress={() => { void Touch.select(); set({ length: id }); }}
              style={styles.length}
            />
          )) : <Text style={[styles.only, { color: colors.textMuted }]}>{`${minutesOf(chosen.practice, 'short')} minutes`}</Text>}
        </View>
        <Button
          size="hero"
          fullWidth
          lit
          label="Begin"
          accessibilityHint={chosen.title}
          onPress={() => onBegin(chosen)}
          testID="meditate-begin"
        />
        <Button variant="ghost" quiet label="Voice and sound" onPress={onOptions} style={styles.options} testID="meditate-options" />

        <View style={styles.others}>
          {others.map((one, i) => (
            <MeditationRow key={one.id} meditation={one} length={length} saved={saved.includes(one.id)} first={i === 0} onPress={onChoose} />
          ))}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: Spacing['6'] },
  name: { ...Typography.displayLg },
  verse: { ...Type.block.text.sm, marginTop: Spacing['1'] },
  title: { ...Typography.sheetTitle, marginTop: Spacing['5'] },
  line: { ...Type.block.text.sm, marginTop: Spacing['0.5'] },
  lengths: { flexDirection: 'row', gap: Spacing['2'], marginTop: Gap.inside, marginBottom: Gap.inside },
  length: { flex: 1 },
  only: { ...Type.line.text.sm, paddingVertical: Spacing['2'] },
  options: { alignSelf: 'center', marginTop: Spacing['1'] },
  crisis: { marginTop: Spacing['4'] },
  others: { marginTop: Spacing['2'] },
});
