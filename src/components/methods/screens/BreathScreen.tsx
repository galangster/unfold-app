import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { BreathRing } from '@/components/light/BreathRing';
import { useBreath } from '@/components/light/useBreath';
import { PressFade } from '@/components/ui/PressFade';
import { PressOpacity, Spacing } from '@/constants/spacing';
import type { BreathCue } from '@/lib/meaningful-motion';
import { Touch } from '@/lib/haptics';
import { citedIn } from '../kit/cited';
import { Dots } from '../kit/Dots';
import { from, quote } from '../kit/fit';
import { MethodFrame } from '../kit/MethodFrame';
import { Stack } from '../kit/Stack';
import { centered, useRoom } from '../kit/useRoom';
import type { ShapedScreenProps } from '../ShapedScreen';

/** After this many breaths there is a way on, though the ring never stops by itself. */
const BREATHS = 4;
const WIDEST = 360;

/**
 * Breath prayer. The ring opens and the first half of the verse comes in with
 * the breath; it closes and the second half goes out with it. Nothing has to be
 * done but breathe. A tap rests it.
 */
export function BreathScreen({ experience, reference, ...screen }: ShapedScreenProps<'breath_prayer'>) {
  const { still } = screen;
  const { inhale, exhale } = experience;
  const room = useRoom({ art: 0.62, wordsFirst: true });
  const [running, setRunning] = useState(!still);
  const [cue, setCue] = useState<BreathCue>('in');
  const [breaths, setBreaths] = useState(0);
  /** A breath out has begun, so the next one in makes it whole. */
  const out = useRef(false);
  const onTurn = useCallback((next: BreathCue) => {
    setCue(next);
    if (next === 'in') Touch.breathIn();
    else Touch.breathOut();
    if (next === 'in' && out.current) setBreaths((count) => count + 1);
    out.current = next === 'out';
  }, []);
  useEffect(() => (running ? Touch.still : undefined), [running]);
  const { breath, on, seconds, words } = useBreath(running, still, onTurn);
  const seen = useAnimatedStyle(() => ({ opacity: words.value }));
  const cited = citedIn(reference, experience.translation).verse(inhale.verse, exhale.verse);
  const pages = useMemo(() => ({
    in: [quote(inhale.text), from(cited)],
    out: [quote(exhale.text), from(cited)],
    both: [quote(inhale.text), quote(exhale.text), from(cited)],
  }), [cited, exhale.text, inhale.text]);
  const all = useMemo(() => (still ? [pages.both] : [pages.in, pages.out]), [pages, still]);
  const size = Math.min(room.art.width, room.art.height, WIDEST);
  const place = centered(room.art, size, size);
  const toggle = () => {
    out.current = false;
    // The first breath in is felt in place of the tap.
    if (running) Touch.tap();
    setRunning(!running);
  };
  const says = still ? 'Breathe at your own pace.' : !running ? 'Tap to breathe again.' : cue === 'in' ? 'Breathe in.' : 'Breathe out.';

  return (
    <MethodFrame screen={screen} cue={says} done={still || breaths >= BREATHS} onAgain={() => { out.current = false; setBreaths(0); setRunning(!still); }} testID="breath-screen">
      <View pointerEvents="none" style={[styles.at, { left: place.x, top: place.y }]}>
        <BreathRing size={size} breath={breath} on={on} seconds={seconds} />
      </View>
      <Animated.View style={[StyleSheet.absoluteFill, running ? seen : null]} pointerEvents="none">
        <Stack lines={still ? pages.both : pages[cue]} all={all} name={still ? 'both' : cue} rect={room.words} still />
      </Animated.View>
      {still || breaths >= BREATHS ? null : (
        <View style={[styles.dots, { top: room.foot.y + Spacing['8'] }]}><Dots count={BREATHS} lit={breaths} /></View>
      )}
      {still ? null : (
        <PressFade
          activeOpacity={PressOpacity.none}
          accessibilityRole="button"
          accessibilityLabel={`${inhale.text} ${exhale.text}`}
          accessibilityHint={running ? 'Rests the ring' : 'Starts the ring again'}
          onPress={toggle}
          style={StyleSheet.absoluteFill}
          testID="breath-toggle"
        />
      )}
    </MethodFrame>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  dots: { position: 'absolute', left: 0, right: 0 },
});
