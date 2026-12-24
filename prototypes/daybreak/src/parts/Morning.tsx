import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { FIRST } from '../content';
import { feel } from '../feel';
import { firstSun, PAGE, type Frame } from '../layout';
import { FADE, SHIFT, FIRST_LIGHT as TIME, IN_OUT, OUT, ramp, REDUCED } from '../motion';
import type { SkyHandle } from '../sky/Sky';
import { SPACE } from '../space';
import type { Theme } from '../theme';
import { face, LEADING, SIZE } from '../type';
import { Button } from './Button';
import { Words, type WordsHandle } from './Words';

type Props = { f: Frame; sky: SkyHandle; /** Where the sun goes from here. */ at: { x: number; y: number }; night: Theme; still: boolean; /** Lets the words come in. */ on: boolean; onRise: () => void };

/** The first time anyone opens the app it is still night. One line, and a sun that waits below the edge for the reader to bring it up. */
export function Morning({ f, sky, at, night, still, on, onRise }: Props) {
  const words = useRef<WordsHandle>(null);
  const more = useSharedValue(0);
  const held = useSharedValue(false);
  const pulled = useSharedValue(0);
  const risen = useRef(false);
  const W = f.page.w;
  const shape = f.kind === 'phone' ? 'phone' : 'duo';
  const { x: mid, y: low } = firstSun(f);
  useEffect(() => {
    if (!on) return;
    risen.current = false;
    pulled.value = 0;
    words.current?.light({ delay: still ? 0 : TIME.wordsAt, per: TIME.per, sun: { x: mid, y: low } });
    more.value = withDelay(still ? 0 : TIME.moreAt, withTiming(1, { duration: still ? REDUCED : FADE.slow, easing: OUT }));
  }, [on]); // eslint-disable-line
  // A fold moves the page, and the sun waits under its middle.
  const was = useRef({ mid, low });
  useEffect(() => {
    if (was.current.mid === mid && was.current.low === low) return;
    was.current = { mid, low };
    if (on && !held.value) sky.to({ x: mid, y: low }, TIME.follow);
  }, [held, low, mid, on, sky]);
  // The light under the edge comes and goes like a breath, so the sky is seen to be waiting.
  useEffect(() => {
    if (!on || still) return;
    let up = false;
    const id = setInterval(() => { if (held.value || risen.current) return; up = !up; sky.to({ y: low - (up ? f.H * TIME.reach : 0), bloom: up ? TIME.bloom : 0 }, TIME.breath / 1000); }, TIME.breath);
    return () => clearInterval(id);
  }, [f.H, held, low, on, sky, still]);
  const rise = useRef(() => {});
  rise.current = () => {
    if (risen.current) return;
    risen.current = true;
    words.current?.leave();
    more.value = withTiming(0, { duration: still ? REDUCED : TIME.leave, easing: IN_OUT });
    onRise();
  };
  const pan = useMemo(() => {
    const done = () => rise.current();
    return Gesture.Pan().enabled(on).activeOffsetY([-10, 10])
      .onStart(() => { held.value = true; })
      .onUpdate((e) => {
        // The sun is in the hand. It never comes into full day until it is let go.
        const up = Math.max(0, -e.translationY);
        const free = f.H * TIME.free;
        const p = Math.min(1, up / free);
        pulled.value = up;
        sky.toUI({ x: mid, y: low - Math.min(up, free) - Math.max(0, up - free) * TIME.give, rise: TIME.rise * p, bloom: TIME.bloom * p }, TIME.follow);
      })
      .onEnd((e) => {
        if (-e.translationY > f.H * TIME.enough || e.velocityY < -TIME.throw) scheduleOnRN(done);
        else { pulled.value = withTiming(0, { duration: FADE.long }); sky.toUI({ x: mid, y: low, rise: 0, bloom: 0 }, SHIFT.settle); scheduleOnRN(feel.soft); }
      })
      .onFinalize(() => { held.value = false; });
  }, [f.H, held, pulled, low, mid, on, sky]);
  const moreS = useAnimatedStyle(() => ({ opacity: more.value }));
  const beginS = useAnimatedStyle(() => ({ opacity: more.value * (1 - Math.min(1, pulled.value / TIME.clear)) }));
  const verseS = useAnimatedStyle(() => ({ opacity: 1 - ramp(TIME.verse[0]!, TIME.verse[1]!, pulled.value / f.H) }), [f.H]);
  return (
    <GestureDetector gesture={pan}>
      <View pointerEvents={on ? 'auto' : 'none'} style={[styles.all, { paddingLeft: f.page.x, paddingRight: f.W - f.page.x - W, paddingBottom: PAGE[shape].hero.bottom }]}>
        <Animated.View style={[styles.middle, verseS]}>
          <Words ref={words} text={FIRST.verse} size={SIZE.title.first[shape]} leading={LEADING.tight} color={night.ink} heading within={W - 56} theme={night} sky={sky} still={still} />
          <Animated.Text maxFontSizeMultiplier={1.4} style={[styles.from, { color: night.accent }, moreS]}>{FIRST.from}</Animated.Text>
        </Animated.View>
        <Animated.View style={beginS}><Button gold label={FIRST.begin} onPress={() => rise.current()} still={still} theme={night} sky={sky} mid={mid} /></Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  all: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' },
  middle: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', paddingTop: SPACE[10] },
  from: { ...face('uiMedium', SIZE.ui.label), marginTop: SPACE[4] },
});
