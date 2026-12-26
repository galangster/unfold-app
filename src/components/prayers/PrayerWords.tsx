import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { CrisisResourcesCard } from '@/components/journal/CrisisResourcesCard';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { WritingField } from '@/components/ui/WritingField';
import { Measure, Page, Size, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useCrisisMentions } from '@/hooks/useCrisisMentions';
import { Arrive } from '@/lib/arrive';
import { namesCrisis } from '@/lib/crisis-words';
import { useTheme } from '@/lib/theme';

/** Writing under a lamp: a new prayer, or how one was answered. */
export function PrayerWords({ asks, about, placeholder, value, onChange, keep, onKeep, away, onAway, mayKeep, after, sill, foot }: {
  asks: string;
  /** The prayer it is about. */
  about?: string;
  placeholder: string;
  value: string;
  onChange: (text: string) => void;
  keep: string;
  onKeep: () => void;
  away: string;
  onAway: () => void;
  mayKeep: boolean;
  /** The words wait this long, until the lamp has made room for them (ms). */
  after: number;
  /** Where the lamp's sill stands. */
  sill: number;
  foot: number;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const crisis = useCrisisMentions(value);
  return (
    <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View entering={reducedMotion ? undefined : Arrive.tell(after)} testID="prayer-words" style={[styles.under, { marginTop: sill + Spacing['5'], paddingBottom: foot + Spacing['3'] }]}>
        {about ? <Text numberOfLines={2} style={[styles.about, { color: colors.accent }]}>{about}</Text> : null}
        <Text accessibilityRole="header" style={[styles.asks, { color: colors.textMuted }]}>{asks}</Text>
        <WritingField
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          accessibilityLabel={asks}
          multiline
          autoFocus
          style={[styles.field, { color: colors.text }]}
        />
        {namesCrisis(crisis) ? <CrisisResourcesCard crisis={crisis} /> : null}
        <View style={styles.actions}>
          <Button variant="ghost" quiet size="lg" label={away} onPress={onAway} />
          <Button size="lg" haptic={false} label={keep} disabled={!mayKeep} onPress={onKeep} />
        </View>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  under: { flex: 1, width: '100%', maxWidth: Measure.dialog, alignSelf: 'center', paddingHorizontal: Page.gutter, alignItems: 'center', gap: Spacing['2'] },
  about: { ...Type.block.title.xl, textAlign: 'center' },
  asks: { ...Type.block.text.subhead, textAlign: 'center' },
  field: { ...Type.block.title.xl, flexShrink: 1, width: '100%', minHeight: Size.field, textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing['3'] },
});
