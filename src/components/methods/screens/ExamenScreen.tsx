import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { cancelAnimation, runOnJS, useAnimatedReaction, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { LightField } from '@/components/light/LightField';
import { useFlow } from '@/components/light/useFlow';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { LightMove } from '@/constants/light';
import { Radius } from '@/constants/radius';
import { Gap, Measure, Size, Spacing } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { citedIn } from '../kit/cited';
import { Drawing, Spark, usePen, type Pen } from '../kit/Drawing';
import { from, own, quote } from '../kit/fit';
import { AtNight, MethodFrame } from '../kit/MethodFrame';
import { Stack } from '../kit/Stack';
import { useRoom } from '../kit/useRoom';
import { fieldEffect } from '../method-shaders';
import type { ShapedScreenProps } from '../ShapedScreen';

/** The day runs from six in the morning to eleven at night. */
const DAY = { from: 6 * 60, to: 23 * 60, step: 15 };
const EVENING = 0.86;
/** Where the sun may go: never quite down to the water. */
const LOW = 0.03;
const TITLE = Type.block.title.display;
const BUTTONS = Size.action + Spacing['4'];

export const hourAt = (share: number): string => {
  const minutes = Math.round((DAY.from + share * (DAY.to - DAY.from)) / DAY.step) * DAY.step;
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
};
/** A place on the day's way. */
const placeAt = (share: number, x: number, y: number, r: number) => {
  'worklet';
  const angle = Math.PI * (1 - share);
  return { x: x + r * Math.cos(angle), y: y - r * Math.sin(angle) };
};

/**
 * Examen. The reader draws the sun back over the day that just was, and leaves
 * two lights on it: one to thank God for, and one that was hard. Then the day
 * is finished.
 */
export function ExamenScreen(props: ShapedScreenProps<'examen_with_scripture'>) {
  return <AtNight><Examen {...props} /></AtNight>;
}

function Examen({ experience, reference, ...screen }: ShapedScreenProps<'examen_with_scripture'>) {
  const { still } = screen;
  const { asks, close } = experience;
  const { colors } = useTheme();
  const room = useRoom({ art: 0.62, stacked: true });
  const seconds = useFlow(still);
  const pen = usePen(seconds);
  const t = useSharedValue(EVENING);
  const [now, setNow] = useState(() => hourAt(EVENING));
  const [part, setPart] = useState(asks.length - 1);
  const [thanks, setThanks] = useState<number | null>(null);
  const [hard, setHard] = useState<number | null>(null);
  const done = thanks !== null && hard !== null;

  const level = room.art.y + room.art.height;
  const middle = room.width / 2;
  const r = Math.min(room.art.width / 2 - Spacing['4'], room.art.height - Spacing['6'], 300);

  const tell = useCallback((share: number) => {
    setNow(hourAt(share));
    setPart(Math.min(asks.length - 1, Math.floor(share * asks.length)));
  }, [asks.length]);
  useAnimatedReaction(() => Math.round(t.value * 68), (at, before) => { if (at !== before) runOnJS(tell)(at / 68); }, [tell]);
  const tick = useCallback(() => { Touch.select(); }, []);
  useAnimatedReaction(() => Math.floor(t.value * asks.length), (at, before) => { if (before !== null && at !== before) runOnJS(tick)(); }, [asks.length, tick]);

  const start = useSharedValue(EVENING);
  const drag = useMemo(() => {
    const at = (x: number, y: number) => {
      'worklet';
      const angle = Math.atan2(Math.max(0, level - y), x - middle);
      return Math.min(1 - LOW, Math.max(LOW, 1 - angle / Math.PI));
    };
    return Gesture.Pan().activeOffsetX([-6, 6])
      .onStart((event) => {
        // Taken up wherever the finger is, so the sun never jumps to it.
        cancelAnimation(t);
        start.value = t.value - at(event.x, event.y);
      })
      .onUpdate((event) => { t.value = Math.min(1 - LOW, Math.max(LOW, at(event.x, event.y) + start.value)); });
  }, [level, middle, start, t]);
  const tap = useMemo(() => Gesture.Tap().onEnd((event, whole) => {
    if (!whole) return;
    const angle = Math.atan2(Math.max(0, level - event.y), event.x - middle);
    const to = Math.min(1 - LOW, Math.max(LOW, 1 - angle / Math.PI));
    t.value = still ? to : withTiming(to, LightMove.travel);
  }), [level, middle, still, t]);

  const go = (by: number) => {
    const to = Math.min(1 - LOW, Math.max(LOW, t.value + by / asks.length));
    t.value = still ? to : withTiming(to, LightMove.travel);
  };
  const uniforms = useDerivedValue(() => {
    const sun = placeAt(t.value, middle, level, r);
    return { u_sun: [sun.x, sun.y], u_level: level, u_round: r, u_high: Math.sin(Math.PI * t.value) };
  }, [level, middle, r]);

  const leave = (which: 'thanks' | 'hard') => {
    (which === 'thanks' ? setThanks : setHard)(t.value);
    const other = which === 'thanks' ? hard : thanks;
    Touch.kept();
    if (other === null) return;
    // Both are left, so the day may end.
    const low = 1 - LOW;
    t.value = still ? low : withTiming(low, LightMove.set);
  };
  const again = () => {
    setThanks(null);
    setHard(null);
    t.value = still ? EVENING : withTiming(EVENING, LightMove.travel);
  };

  const cited = citedIn(reference, experience.translation);
  const asked = useMemo(() => asks.map((ask) => [own(ask)]), [asks]);
  const last = useMemo(() => [[quote(close.text), from(cited.verse(close.verse))]], [cited, close]);
  const cue = done
    ? 'Thank God for one. Hand Him the other. The day is finished.'
    : thanks !== null || hard !== null ? 'Now find the other one.' : 'Draw the sun back through your day.';

  return (
    <MethodFrame screen={screen} cue={cue} done={done} onAgain={again} testID="examen-screen">
      <LightField effect={fieldEffect('dayarc')} width={room.width} height={room.height} seconds={seconds} uniforms={uniforms} />
      <Drawing width={room.width} height={room.height}>
        {thanks === null ? null : <Left share={thanks} x={middle} y={level} r={r} pen={pen} on={1} />}
        {hard === null ? null : <Left share={hard} x={middle} y={level} r={r} pen={pen} on={0} />}
      </Drawing>
      <GestureDetector gesture={Gesture.Race(drag, tap)}>
        <View
          style={StyleSheet.absoluteFill}
          collapsable={false}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Time of day"
          accessibilityValue={{ text: `${now}. ${asks[part]}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) => go(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
          testID="examen-day"
        />
      </GestureDetector>
      <Text pointerEvents="none" maxFontSizeMultiplier={TextCap.display} style={[styles.hour, { top: level - Math.min(r * 0.5, 96) - TITLE.lineHeight / 2, color: colors.text }]}>{done ? ' ' : now}</Text>
      <Stack lines={done ? null : asked[part]} all={asked} name={part} rect={{ ...room.words, height: room.words.height - BUTTONS }} still={still} />
      <Stack lines={done ? last[0] : null} all={last} name="close" rect={room.words} still={still} />
      {done ? null : (
        <View pointerEvents="box-none" style={[styles.buttons, { top: room.foot.y - Spacing['2'] }]}>
          <Button variant="secondary" size="lg" haptic={false} label="Thankful" icon={<Light on />} disabled={thanks !== null} onPress={() => leave('thanks')} style={styles.button} testID="examen-thanks" />
          <Button variant="secondary" size="lg" haptic={false} label="Hard" icon={<Light on={false} />} disabled={hard !== null} onPress={() => leave('hard')} style={styles.button} testID="examen-hard" />
        </View>
      )}
    </MethodFrame>
  );
}

/** A light left on the day: full for thanks, open for what was hard. */
function Left({ share, x, y, r, pen, on }: { share: number; x: number; y: number; r: number; pen: Pen; on: number | SharedValue<number> }) {
  const at = placeAt(share, x, y, r);
  return <Spark x={at.x} y={at.y} pen={pen} r={7} reach={5} on={on} />;
}

/** The same two lights, on their buttons. */
function Light({ on }: { on: boolean }) {
  const { colors } = useTheme();
  return <View style={[styles.light, { borderColor: colors.accent, backgroundColor: on ? colors.accent : 'transparent' }]} />;
}

const styles = StyleSheet.create({
  hour: { position: 'absolute', left: 0, right: 0, ...TITLE, textAlign: 'center' },
  buttons: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: Gap.inside, paddingHorizontal: Spacing['6'] },
  button: { flex: 1, maxWidth: Measure.caption },
  light: { width: Spacing['3'], height: Spacing['3'], borderRadius: Radius.full, borderWidth: Spacing['0.5'] },
});
