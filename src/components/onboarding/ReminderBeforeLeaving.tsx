import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { OptionCard } from '@/components/ui/OptionCard';
import { Page, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { REMINDER_TIME_OPTIONS } from '@/lib/reminder-time-options';
import { formatReminderTime } from '@/lib/format-reminder-time';
import type { ColorTheme } from '@/constants/colors';

interface Props {
  colors: ColorTheme;
  /** The time already chosen for this reader. */
  initialTime: string;
  /** Asks for notifications, then finishes. */
  onRemind: (time: string) => Promise<void>;
  onNotNow: () => void;
}

/**
 * The last question for a reader who goes on without Premium. Without it, nothing
 * ever brings them back: the step that sets a reminder comes after the plans.
 */
export function ReminderBeforeLeaving({ colors, initialTime, onRemind, onNotNow }: Props) {
  const insets = useSafeAreaInsets();
  const [time, setTime] = useState(initialTime);
  const [leaving, setLeaving] = useState(false);
  const leftRef = useRef(false);

  const leaveOnce = (leave: () => void) => {
    if (leftRef.current) return;
    leftRef.current = true;
    setLeaving(true);
    leave();
  };

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {'When should we bring you\u00A0back?'}
        </Text>
        <Text style={[styles.note, { color: colors.textMuted }]}>
          One gentle nudge a day to open Scripture. You can turn it off in Settings.
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Reminder time" style={styles.times}>
          {REMINDER_TIME_OPTIONS.map((option) => (
            <OptionCard
              key={option.value}
              label={option.label}
              detail={formatReminderTime(option.time)}
              accessibilityLabel={`${option.label}, ${formatReminderTime(option.time)}`}
              selected={time === option.value}
              onPress={() => setTime(option.value)}
            />
          ))}
        </View>
      </ScrollView>
      <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, Spacing['4']) }]}>
        <Button size="lg" label="Remind me" disabled={leaving} onPress={() => leaveOnce(() => { void onRemind(time); })} />
        <Button variant="ghost" quiet label="Not now" disabled={leaving} onPress={() => leaveOnce(onNotNow)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: Page.gutter, paddingTop: Spacing['10'], paddingBottom: Spacing['6'] },
  title: { ...Typography.onboardingHeadline },
  note: { ...Type.block.text.lg, marginTop: Spacing['3'], marginBottom: Spacing['6'] },
  times: { gap: Spacing['3'] },
  actions: { paddingHorizontal: Page.gutter, paddingTop: Spacing['3'], gap: Spacing['2'] },
});
