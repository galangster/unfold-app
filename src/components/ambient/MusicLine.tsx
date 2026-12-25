import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useAnimatedReaction, useDerivedValue, useFrameCallback, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { LightField } from '@/components/light/LightField';
import { inSteps } from '@/components/light/useFlow';
import { useLightSeen } from '@/components/light/useLightSeen';
import { Ease } from '@/constants/animations';
import { Flow, LightMove } from '@/constants/light';
import { Size, Spacing } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { AMBIENT_TRACKS, formatTrackDuration } from '@/lib/ambient-audio-catalog';
import { loudAround, loudnessOf, songShape } from '@/lib/ambient-loudness';
import { Touch } from '@/lib/haptics';
import { useTheme } from '@/lib/theme';
import { SONG_PARTS, musicEffect } from './music-lines';

const HEIGHT = 120;
/** Room for the light to fall past either end of the lines. */
const BLEED = Spacing[6];
/** The part a finger can take: the lines and a thumb's height around them. */
const REACH = -(HEIGHT - Size.action) / 2;
/** A step longer than this many seconds is a jump, not the music going on. */
const JUMP = 3;
/** How far the music itself can get, in seconds, while the light is still on its way to a jump. */
const ON_ITS_WAY = 1;
/** A player at rest lands this close to the second it was sent to. */
const LANDS = 0.25;
const STEP_SECONDS = 10;
/** The strings of a song that is not known. */
const SILENCE: readonly number[] = [];

const inside = (value: number) => {
  'worklet';
  return Math.max(0, Math.min(1, value));
};

/** To the nearest part of one, so the lines are not drawn again for a change nobody can see. */
const nearest = (value: number, parts: number) => {
  'worklet';
  return Math.round(value * parts) / parts;
};

const TURN = Math.PI * 2;
/** How long the light takes to believe a change in the music (ms), so a drag through a whole song doesn't shake it. */
const FOLLOWS = 500;
/** The light going to a finger that came down away from it. */
const REACHES = { duration: LightMove.gather.duration, easing: Ease.drift };

/** What the shader draws a song's strings from: how loud each part is, and where they start turning. */
const stringsOf = (song: number) => {
  const id = AMBIENT_TRACKS[song]?.id;
  return [...(id ? songShape(id, SONG_PARTS) : new Array<number>(SONG_PARTS).fill(0)), (song * 1.7) % TURN];
};

/**
 * How far along the song is, moving on between the player's half-second tellings while `glides`. A jump travels there.
 * While a finger holds the light, `take(true)`, it is left alone. `arrive` says where the light was let go and is going by itself.
 */
function usePlayhead(song: number, position: number, duration: number, playing: boolean, glides: boolean) {
  const at = duration > 0 ? inside(position / duration) : 0;
  const head = useSharedValue(at);
  const told = useRef({ song, position, duration, when: 0, lands: 0, bound: position });
  const taken = useRef(false);
  useEffect(() => {
    const before = told.current;
    const now = Date.now();
    // Whatever held the light in the last song has no hold on this one.
    const another = before.song !== song;
    if (another) taken.current = false;
    if (!another && before.position === position && before.duration === duration) {
      if (before.when === 0) told.current.when = now;
      return;
    }
    const step = position - before.position;
    // The list of songs has their lengths in whole seconds; the player tells the rest once it has loaded one.
    const sameLength = Math.abs(before.duration - duration) < 1;
    told.current = { ...before, song, position, duration, when: now };
    if (taken.current) return;
    if (!glides) {
      head.value = at;
    } else if (!another && sameLength && now < before.lands && Math.abs(position - before.bound) <= (playing ? ON_ITS_WAY : LANDS)) {
      // Still on its way there. Sent again it would lurch; the next telling makes up the second it missed.
    } else if (another || !sameLength || step <= 0 || step > JUMP) {
      told.current.lands = now + LightMove.travel.duration;
      told.current.bound = position;
      head.value = withTiming(at, LightMove.travel);
    } else {
      head.value = withTiming(at, { duration: Math.min(now - before.when, LightMove.ring.duration), easing: Ease.steady });
    }
  }, [at, duration, glides, head, playing, position, song]);
  const take = useCallback((by: boolean) => { taken.current = by; }, []);
  const arrive = useCallback((second: number) => {
    taken.current = false;
    told.current.lands = Date.now() + LightMove.travel.duration;
    told.current.bound = second;
  }, []);
  return { head, take, arrive };
}

/**
 * Where the song is: strings of light with the shape of the song itself, close
 * where it is quiet and open where it is loud. They turn slowly while it plays
 * and settle when it stops. The part that has been heard is lit, and the light
 * at its front lifts the strings as loud as the music is there, grows under a
 * finger and goes where it is taken.
 */
export const MusicLine = memo(function MusicLine({ position, duration, playing, loading = false, volume, song, onSeek, onHold }: {
  /** Seconds. */
  position: number;
  duration: number;
  playing: boolean;
  /** The song is still on its way, so there is nothing to move through yet. */
  loading?: boolean;
  /** 0 to 1. */
  volume: number;
  /** Which song, so each has a wave of its own. */
  song: number;
  /** Let go at this second of this song. */
  onSeek: (second: number, song: number) => void;
  /** The second under the finger, or null once it is gone without choosing one. It can arrive after the song has changed. */
  onHold: (second: number | null, song: number) => void;
}) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const seen = useLightSeen();
  const [width, setWidth] = useState(0);
  const glides = seen && !reducedMotion;
  const { head, take, arrive } = usePlayhead(song, position, duration, playing, glides);
  const holding = useSharedValue(false);
  const taken = useSharedValue(0);
  const held = useSharedValue(0);
  /** How far the light has come from the music to the finger. */
  const grip = useSharedValue(0);
  const front = useDerivedValue(() => head.value + (taken.value - head.value) * grip.value);

  // Another song's strings are not put in place of these: these turn into them.
  const id = AMBIENT_TRACKS[song]?.id;
  const readings = useMemo(() => (id ? loudnessOf(id) : SILENCE), [id]);
  const [first] = useState(() => stringsOf(song));
  const shape = useSharedValue(first);
  const drawn = useRef({ song, turned: first[SONG_PARTS] });
  useEffect(() => {
    if (drawn.current.song === song) return;
    const next = stringsOf(song);
    // The short way round, or the strings would whirl on the way from the last song to the first.
    const way = next[SONG_PARTS] - drawn.current.turned;
    next[SONG_PARTS] = drawn.current.turned + way - TURN * Math.round(way / TURN);
    drawn.current = { song, turned: next[SONG_PARTS] };
    shape.value = glides ? withTiming(next, LightMove.turn) : next;
    // A finger still down holds the song that has gone.
    holding.value = false;
    grip.value = glides ? withTiming(0, LightMove.travel) : 0;
    held.value = withTiming(0, LightMove.release);
  }, [glides, grip, held, holding, shape, song]);

  // They come to rest slowly when the music stops, so the clock runs on until they have.
  const clock = useSharedValue(Flow.still);
  const pace = useSharedValue(0);
  const loudHere = useSharedValue(0);
  // Kept from one drawing to the next: a new callback would lose a frame each time the player tells its second.
  const step = useCallback(({ timeSincePreviousFrame }: { timeSincePreviousFrame: number | null }) => {
    'worklet';
    const passed = Math.min(timeSincePreviousFrame ?? 0, 50);
    clock.value += passed * pace.value;
    loudHere.value += (loudAround(readings, front.value * duration) - loudHere.value) * (1 - Math.exp(-passed / FOLLOWS));
  }, [clock, duration, front, loudHere, pace, readings]);
  const flow = useFrameCallback(step, false);
  useEffect(() => {
    if (!glides) {
      pace.value = 0;
      flow.setActive(false);
      return;
    }
    pace.value = withTiming(playing ? 1 : 0, LightMove.pass);
    if (playing) {
      flow.setActive(true);
      return;
    }
    const rest = setTimeout(() => flow.setActive(false), LightMove.pass.duration);
    return () => clearTimeout(rest);
  }, [flow, glides, pace, playing]);
  useEffect(() => () => flow.setActive(false), [flow]);

  const loud = playing ? 0.7 + 0.3 * volume : 0;
  const on = useSharedValue(loud);
  useEffect(() => {
    on.value = glides ? withTiming(loud, LightMove.pass) : loud;
  }, [glides, loud, on]);

  const hold = (second: number | null, of: number) => {
    // The word about a song that has gone must not keep hold of this one.
    if (of === drawn.current.song) take(second !== null);
    onHold(second, of);
  };
  const letGo = (second: number, of: number) => {
    if (of === drawn.current.song) arrive(second);
    Touch.soft();
    onSeek(second, of);
  };

  useAnimatedReaction(
    () => (holding.value ? Math.floor(taken.value * duration) : -1),
    (now, before) => {
      if (now !== before && now >= 0) runOnJS(hold)(now, song);
    },
  );

  const ready = duration > 0 && width > 0 && !loading;
  const drag = Gesture.Pan()
    .enabled(ready)
    .hitSlop({ vertical: REACH })
    // The sheet scrolls under it, so a slanted scroll is not a drag.
    .activeOffsetX([-10, 10])
    .failOffsetY([-12, 12])
    .onStart(({ x }) => {
      // From where the light is, also when it was still on its way back from the last time.
      head.value = front.value;
      grip.value = 0;
      taken.value = inside(x / width);
      holding.value = true;
      grip.value = glides ? withTiming(1, REACHES) : 1;
      held.value = withTiming(1, LightMove.gather);
      runOnJS(Touch.tap)();
    })
    .onUpdate(({ x }) => { taken.value = inside(x / width); })
    .onEnd((_, finished) => {
      if (!finished || !holding.value) return;
      head.value = front.value;
      // Let go before the light was there, it goes the rest of the way, on the same curve and as fast as it was.
      const left = Math.sqrt(Math.max(0, 1 - grip.value));
      grip.value = 0;
      head.value = glides ? withTiming(taken.value, { duration: REACHES.duration * left, easing: REACHES.easing }) : taken.value;
      runOnJS(letGo)(taken.value * duration, song);
    })
    .onFinalize((_, finished) => {
      if (holding.value && !finished) {
        grip.value = glides ? withTiming(0, LightMove.travel) : 0;
        runOnJS(hold)(null, song);
      }
      holding.value = false;
      held.value = withTiming(0, LightMove.release);
    });
  const tap = Gesture.Tap()
    .enabled(ready)
    .hitSlop({ vertical: REACH })
    .onEnd(({ x }) => {
      runOnJS(Touch.tap)();
      runOnJS(onSeek)(inside(x / width) * duration, song);
    });

  const seconds = useDerivedValue(() => (inSteps(clock.value, Flow.frame) / 1000) * Flow.pace);
  const at = useDerivedValue(() => nearest(front.value, width * 4 || 1));
  const now = useDerivedValue(() => nearest(loudHere.value, 100));
  const uniforms = useDerivedValue(() => ({
    u_side: BLEED,
    u_loud0: shape.value.slice(0, 4),
    u_loud1: shape.value.slice(4, 8),
    u_loud2: shape.value.slice(8, 12),
    u_loud3: shape.value.slice(12, 16),
    u_shape: shape.value[SONG_PARTS],
    u_at: at.value,
    u_now: now.value,
    u_on: on.value,
    u_held: held.value,
  }));

  return (
    <GestureDetector gesture={Gesture.Exclusive(drag, tap)}>
      <View
        testID="music-line"
        style={styles.touch}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Song position"
        accessibilityState={{ disabled: duration <= 0 || loading }}
        accessibilityValue={{ text: `${formatTrackDuration(position)} of ${formatTrackDuration(duration)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        // Without it, a double tap with VoiceOver would press the middle of the line and seek there.
        onAccessibilityTap={() => undefined}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          const second = position + (actionName === 'increment' ? STEP_SECONDS : -STEP_SECONDS);
          if (duration > 0 && !loading) onSeek(Math.max(0, Math.min(duration, second)), song);
        }}
      >
        {width > 0 ? (
          <View pointerEvents="none" style={styles.light}>
            <LightField effect={musicEffect()} width={width + BLEED * 2} height={HEIGHT} seconds={seconds} uniforms={uniforms} ground={colors.backgroundElevated} />
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  touch: { height: HEIGHT, marginBottom: -Spacing[4] },
  light: { position: 'absolute', left: -BLEED, right: -BLEED, top: 0, bottom: 0 },
});
