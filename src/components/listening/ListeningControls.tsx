import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, type SharedValue } from 'react-native-reanimated';
import { PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon } from '@/components/icons';
import { LightPool } from '@/components/light/LightPool';
import { TimeRing } from '@/components/light/TimeRing';
import { useLight } from '@/components/light/useLight';
import { AppText as Text } from '@/components/ui/AppText';
import { PressScale } from '@/components/ui/PressScale';
import { LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { IconSize, IconWeight, Size, Spacing } from '@/constants/spacing';
import { Veil } from '@/constants/tint';
import { TextCap, Type } from '@/constants/typography';
import { formatTrackDuration } from '@/lib/ambient-audio-catalog';
import { Touch } from '@/lib/haptics';
import type { Moment } from '@/lib/listening/moment';
import { hopSentence, toggleListening, useListening } from '@/lib/listening/player';
import { useTheme } from '@/lib/theme';
import { useToldSeconds } from './useVoice';

const LAMP = Size.action;
const POOL = LAMP * 2.6;
/** The light around the lamp: at rest, and how much the voice adds. */
const GLOW = { rests: 0.3, speaks: 0.5 } as const;
/** How much of the two arrows is left while nobody needs them. The time goes out: faint words can't be read. */
const QUIET = 1 - Veil.muted;

/** The height they take at the foot of the page, above what the phone keeps there. */
export const CONTROLS_HEIGHT = Size.action + Size.touch + Spacing['8'];

/** The lamp carries the voice: its ring fills as the reading is heard, and a touch stops it or lets it go on. */
export function ListeningControls({ moment, quiet, note }: { moment: SharedValue<Moment>; /** Nobody has touched the page for a while. */ quiet: boolean; /** Said in place of the time that is left. */ note?: string }) {
  const { colors } = useTheme();
  const { light } = useLight();
  const status = useListening((voice) => voice.status);
  const seconds = useListening((voice) => voice.recording?.narration.seconds ?? 0);
  const told = useToldSeconds();
  const playing = status === 'playing';
  const ended = status === 'ended';
  const glow = useAnimatedStyle(() => ({ opacity: GLOW.rests + GLOW.speaks * moment.value.loud }));
  const seen = useAnimatedStyle(() => ({ opacity: withTiming(quiet ? QUIET : 1, quiet ? LightMove.pass : LightMove.gather) }), [quiet]);
  const read = useAnimatedStyle(() => ({ opacity: withTiming(quiet && !note ? 0 : 1, quiet && !note ? LightMove.pass : LightMove.gather) }), [note, quiet]);
  const hop = (by: 1 | -1) => () => { Touch.select(); hopSentence(by); };
  const Mark = playing ? PauseIcon : PlayIcon;
  return (
    <View style={styles.controls}>
      <View style={styles.row}>
        <Animated.View style={seen}>
          <PressScale onPress={hop(-1)} style={styles.hop} accessibilityRole="button" accessibilityLabel="Back one sentence" testID="listening-back">
            <SkipBackIcon size={IconSize.xl} color={colors.text} weight={IconWeight.firm} />
          </PressScale>
        </Animated.View>
        <View style={styles.lamp}>
          <Animated.View pointerEvents="none" style={[styles.pool, glow]}><LightPool width={POOL} color={light} strength={1} /></Animated.View>
          <TimeRing left={seconds ? told / seconds : 0} size={LAMP}>
            <PressScale
              onPress={() => { Touch.press(); toggleListening(); }}
              style={styles.press}
              accessibilityRole="button"
              accessibilityLabel={playing ? 'Pause' : ended ? 'Listen again' : 'Go on listening'}
              testID="listening-lamp"
            >
              <Mark size={IconSize['2xl']} color={colors.text} weight={IconWeight.on} />
            </PressScale>
          </TimeRing>
        </View>
        <Animated.View style={seen}>
          <PressScale onPress={hop(1)} style={styles.hop} accessibilityRole="button" accessibilityLabel="Forward one sentence" testID="listening-on">
            <SkipForwardIcon size={IconSize.xl} color={colors.text} weight={IconWeight.firm} />
          </PressScale>
        </Animated.View>
      </View>
      <Animated.View style={read}>
        <Text accessibilityLiveRegion={note ? 'polite' : 'none'} maxFontSizeMultiplier={TextCap.control} testID="listening-left" style={[styles.left, { color: colors.textMuted }]}>
          {note ? note : ended ? 'Listen again' : `${formatTrackDuration(Math.round(seconds - told))} left`}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { height: CONTROLS_HEIGHT, alignItems: 'center', justifyContent: 'flex-end' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing['2'] },
  hop: { width: Size.large, height: Size.large, alignItems: 'center', justifyContent: 'center' },
  lamp: { alignItems: 'center', justifyContent: 'center' },
  pool: { position: 'absolute' },
  press: { width: LAMP, height: LAMP, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  left: { ...Type.block.text.footnote, textAlign: 'center' },
});
