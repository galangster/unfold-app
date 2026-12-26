import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import { PathLand } from '@/components/light/PathLand';
import { usePathLand } from '@/components/light/usePathLand';
import { PathWords } from '@/components/series/PathWords';
import { usePathPage } from '@/components/series/land-page';
import { Touch } from '@/lib/haptics';
import { goalsFor, lampStart, landFor, LIFTED, wordAt, wordSpots, WORD_SETS } from '@/lib/path-land';
import { PATH_LETS_GO, pathSounds } from '@/lib/path-sounds';
import { onceSoundIsFree, soundFreeIn } from './scene';

const WORDS = WORD_SETS[0];
/** How much of the chord is there. */
const FULL = 0.3;

/** The first page of a new series. What is chosen here is not kept. */
export function SeriesScene({ foot }: {
  /** How much of the page's end is taken. */
  foot: number;
}) {
  const page = usePathPage();
  const [theme, setTheme] = useState<(typeof WORDS)[number]['id'] | null>(null);
  const spots = useMemo(() => wordSpots(page, WORDS.length, foot), [foot, page]);
  const start = useMemo(() => lampStart(page, foot), [foot, page]);
  const at = WORDS.findIndex((word) => word.id === theme);
  const goals = useMemo(
    () => goalsFor({ stage: 'word', land: landFor({ theme: theme ?? undefined }), days: 7, lamp: spots[at]?.light ?? start }),
    [at, spots, start, theme],
  );
  const { seconds, uniforms, carry, letGo, ring } = usePathLand({ page, goals, days: 7 });

  useEffect(() => {
    let held = false;
    const leave = onceSoundIsFree(() => {
      held = true;
      pathSounds.hold();
      pathSounds.follow(FULL);
    });
    return () => {
      leave();
      if (!held) return;
      pathSounds.letGo();
      soundFreeIn(PATH_LETS_GO);
    };
  }, []);

  const choose = useCallback((index: number) => {
    const word = WORDS[index];
    if (!word || word.id === theme) return;
    Touch.select();
    setTheme(word.id);
    ring(spots[index].light.x, spots[index].light.y);
    pathSounds.step(index);
    pathSounds.land(landFor({ theme: word.id }));
  }, [ring, spots, theme]);

  const last = useSharedValue(-1);
  const carrying = useMemo(() => {
    const follow = (x: number, y: number) => {
      'worklet';
      const up = Math.max(page.horizon + 12, y - LIFTED);
      carry({ x, y: up });
      const near = wordAt(spots, x, up);
      if (near < 0 || near === last.value) return;
      last.value = near;
      runOnJS(choose)(near);
    };
    const pan = Gesture.Pan()
      .maxPointers(1)
      .minDistance(6)
      .onStart(({ x, y }) => { last.value = -1; follow(x, y + page.horizon); })
      .onUpdate(({ x, y }) => follow(x, y + page.horizon))
      .onFinalize(() => letGo());
    const tap = Gesture.Tap().onEnd(({ x, y }) => {
      const near = wordAt(spots, x, y + page.horizon);
      if (near >= 0) runOnJS(choose)(near);
    });
    return Gesture.Race(pan, tap);
  }, [carry, choose, last, letGo, page, spots]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <PathLand page={page} seconds={seconds} uniforms={uniforms} />
      <GestureDetector gesture={carrying}>
        <View accessible={false} testID="whats-new-path" style={[styles.land, { top: page.horizon, bottom: foot }]} />
      </GestureDetector>
      <PathWords name="Words to begin with" words={WORDS} spots={spots} chosen={theme} onChoose={choose} width={page.width} />
    </View>
  );
}

const styles = StyleSheet.create({ land: { position: 'absolute', left: 0, right: 0 } });
