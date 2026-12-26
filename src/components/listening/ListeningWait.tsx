import { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SpeakerHighIcon } from '@/components/icons';
import { Breathing } from '@/components/light/Breathing';
import { LightPool } from '@/components/light/LightPool';
import { TimeRing } from '@/components/light/TimeRing';
import { useLight } from '@/components/light/useLight';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { IconSize, IconWeight, Measure, Page, Size, Spacing } from '@/constants/spacing';
import { Type, Typography } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useIdleKeepAwake } from '@/hooks/useIdleKeepAwake';
import { Arrive } from '@/lib/arrive';
import type { WhyNot } from '@/lib/listening/recordings';
import { useTheme } from '@/lib/theme';

const LAMP = Size.action;
const POOL = LAMP * 3.4;
/** The phone stays awake while a reading is made, for this long at most (ms). */
const AWAKE = 180_000;

const WHY_NOT: Record<WhyNot, string> = {
  offline: 'The first time a day is heard, it needs a connection. After that it stays on your phone.',
  limit: 'That’s all the listening for today. There’s more tomorrow.',
  long: 'This day is too long to be read aloud.',
  away: 'Listening isn’t available right now. Try again in a moment.',
};

/** The lamp fills while a voice gets a day ready, or it says why it can't be heard. */
export function ListeningWait({ title, voice, share, why, onRetry, onClose }: {
  title: string;
  /** Whose voice it is, by name. */
  voice: string;
  /** How far it has come, 0 to 1. */
  share: number;
  why: WhyNot | null;
  onRetry: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { light } = useLight();
  const { entering } = useAccessibleAnimation();
  const { insetTop, insetBottom, insetLeft, insetRight } = useAdaptiveLayout();
  useIdleKeepAwake({ tag: 'unfold-listening-wait', forMs: AWAKE, active: why === null });
  const line = why ? WHY_NOT[why] : `${voice} is getting ready to read to you. The first time takes a few minutes.`;
  // Android reads the live region below.
  useEffect(() => { if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(line); }, [line]);
  return (
    <View
      style={[styles.page, { backgroundColor: colors.background, paddingTop: insetTop, paddingBottom: Math.max(insetBottom, Spacing['4']), paddingLeft: insetLeft, paddingRight: insetRight }]}
      onAccessibilityEscape={onClose}
      testID="listening-wait"
    >
      <ScreenHeader onBack={onClose} backTestID="listening-wait-close" />
      <Animated.View entering={entering(Arrive.soft())} style={styles.middle}>
        <Text accessibilityRole="header" style={[Typography.sheetTitle, styles.words, { color: colors.text }]}>{title}</Text>
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Getting ready" accessibilityValue={{ min: 0, max: 100, now: Math.round((why ? 0 : share) * 100) }} style={styles.lamp}>
          <Breathing still={why !== null} style={styles.pool}><LightPool width={POOL} color={light} strength={why ? 0.4 : 1} /></Breathing>
          <TimeRing left={why ? 0 : share} size={LAMP}>
            <SpeakerHighIcon size={IconSize['2xl']} color={why ? colors.textMuted : colors.text} weight={IconWeight.base} />
          </TimeRing>
        </View>
        <Text accessibilityLiveRegion="polite" style={[styles.words, styles.line, { color: colors.textMuted }]}>
          {line}
        </Text>
        {why === 'offline' || why === 'away' ? <Button variant="soft" size="lg" label="Try again" onPress={onRetry} testID="listening-retry" /> : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing['8'], paddingHorizontal: Page.gutter },
  words: { textAlign: 'center', maxWidth: Measure.dialog },
  line: { ...Type.block.text.base },
  lamp: { alignItems: 'center', justifyContent: 'center' },
  pool: { position: 'absolute' },
});
