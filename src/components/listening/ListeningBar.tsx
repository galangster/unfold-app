import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { PauseIcon, PlayIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { FloatingBar } from '@/components/ui/FloatingBar';
import { PressFade } from '@/components/ui/PressFade';
import { PressScale } from '@/components/ui/PressScale';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, Layer, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAmbientSoundVisibility } from '@/hooks/useAmbientSoundVisibility';
import { useAsleepLook } from '@/hooks/useAsleepLook';
import { useFloatingPlace } from '@/hooks/useFloatingPlace';
import { Arrive, Leave } from '@/lib/arrive';
import { formatTrackDuration } from '@/lib/ambient-audio-catalog';
import { useFootCovered, useStandsAtFoot } from '@/lib/floating-floor';
import { Touch } from '@/lib/haptics';
import { useLampHeard } from '@/lib/lamp-read';
import { leaveListening, toggleListening, useListening } from '@/lib/listening/player';
import { useTheme } from '@/lib/theme';
import { useToldSeconds } from './useVoice';

/** The reading that goes on while its reader is elsewhere in the app: its name, a way back to it, and a way to stop it. */
export function ListeningBar() {
  const recording = useListening((voice) => voice.recording);
  const ended = useListening((voice) => voice.status === 'ended');
  // It comes up with the keyboard on Android, over what is being written.
  const { keyboardVisible } = useAmbientSoundVisibility();
  const covered = useFootCovered((foot) => foot.covered);
  return recording && !ended && !keyboardVisible && !covered ? <Bar title={recording.title} seconds={recording.narration.seconds} /> : null;
}

function Bar({ title, seconds }: { title: string; seconds: number }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { entering, exiting } = useAccessibleAnimation();
  const { left, width, bottom } = useFloatingPlace({ over: 'player' });
  const { style: asleepLook, ...asleep } = useAsleepLook();
  const onLayout = useStandsAtFoot('voice');
  const playing = useListening((voice) => voice.status === 'playing');
  const told = useToldSeconds();
  // The lamp's ring goes on filling with it.
  useLampHeard(told / seconds);
  const Mark = playing ? PauseIcon : PlayIcon;
  const time = `${formatTrackDuration(Math.round(seconds - told))} left`;
  return (
    <Animated.View entering={entering(Arrive.soft())} exiting={exiting(Leave.quick())} pointerEvents="box-none" style={[styles.place, { left, width, bottom }]}>
      <Animated.View {...asleep} style={asleepLook}>
        <FloatingBar placed testID="listening-bar" onLayout={onLayout} onClose={() => { Touch.tap(); leaveListening(); }} closeLabel="Stop listening">
          <View style={styles.row}>
            <PressScale
              onPress={() => { Touch.press(); toggleListening(); }}
              style={styles.lamp}
              accessibilityRole="button"
              accessibilityLabel={playing ? 'Pause the reading' : 'Go on listening'}
              testID="listening-bar-toggle"
            >
              <Mark size={IconSize.xl} color={colors.accent} weight={IconWeight.on} />
            </PressScale>
            <PressFade
              onPress={() => { Touch.tap(); router.navigate('/listen'); }}
              style={styles.words}
              accessibilityRole="button"
              accessibilityLabel={`${title}, ${time}`}
              accessibilityHint="Opens the reading"
              testID="listening-bar-open"
            >
              <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.control} style={[styles.title, { color: colors.text }]}>{title}</Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={TextCap.control} style={[styles.time, { color: colors.textMuted }]}>{time}</Text>
            </PressFade>
          </View>
        </FloatingBar>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', zIndex: Layer.float },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing['1'] },
  lamp: { width: Size.touch, height: Size.touch, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minHeight: Size.touch, justifyContent: 'center' },
  title: { ...Type.block.medium.sm },
  time: { ...Type.block.text.xs },
});
