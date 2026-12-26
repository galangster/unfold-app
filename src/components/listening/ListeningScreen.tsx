import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { CaretDownIcon } from '@/components/icons';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Passage } from '@/constants/animations';
import { Measure, Page, Reach, Size, Spacing } from '@/constants/spacing';
import { useAccessibleAnimation } from '@/hooks/useAccessibility';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useIdleKeepAwake } from '@/hooks/useIdleKeepAwake';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { resolveAdaptivePanes } from '@/lib/adaptive-layout';
import { Touch } from '@/lib/haptics';
import { useListeningChoices, WAYS, type Way } from '@/lib/listening/choices';
import { AHEAD, sentencesOf } from '@/lib/listening/model';
import { starAt, starsOf } from '@/lib/listening/places';
import { beginListening, listenFrom, useListening } from '@/lib/listening/player';
import type { Recording } from '@/lib/listening/source';
import { useTheme } from '@/lib/theme';
import { CONTROLS_HEIGHT, ListeningControls } from './ListeningControls';
import { ListeningSheet } from './ListeningSheet';
import { FlameScene, LandScene, SkyScene, WordsScene } from './ListeningScene';
import { LitReading } from './LitReading';
import { LitSentence } from './LitSentence';
import { useBegun, useVoice } from './useVoice';

const KEEP_AWAKE_TAG = 'unfold-listening';
/** The controls step back this long after the last touch (ms), except over the page itself. */
const QUIET_AFTER = 4000;
/** Shares of the height: where the words stand, and where the sky turns and the flame stands. */
const STANDS = { over: 0.245, under: 0.665, beside: 0.42, pole: 0.345, low: 0.665 } as const;
/** How far the outermost star stands from the middle, as a share of the scene's width and of the height. */
const SKY = { wide: 0.39, tall: 0.185 } as const;
/** How far from a star a finger may land. */
const STAR_REACH = Size.touch / 2 + Reach.close;

/** The way that is drawn. A new one comes up once the last has gone. */
function useTurn(way: Way, still: boolean) {
  const [drawn, setDrawn] = useState(way);
  const seen = useSharedValue(1);
  useEffect(() => {
    if (drawn === way) {
      seen.value = withTiming(1, still ? Passage.still : Passage.arrive);
      return;
    }
    const goes = still ? Passage.still : Passage.leave;
    seen.value = withTiming(0, goes);
    const turn = setTimeout(() => setDrawn(way), goes.duration);
    return () => clearTimeout(turn);
  }, [drawn, seen, still, way]);
  const look = useAnimatedStyle(() => ({ opacity: seen.value }));
  return { drawn, look };
}

/** True once nobody has touched the page for a while. `wake` is called at every touch. */
function useQuiet(may: boolean): { quiet: boolean; wake: () => void } {
  const [quiet, setQuiet] = useState(false);
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wake = useCallback(() => {
    if (wait.current) clearTimeout(wait.current);
    setQuiet(false);
    if (may) wait.current = setTimeout(() => setQuiet(true), QUIET_AFTER);
  }, [may]);
  useEffect(() => {
    wake();
    return () => { if (wait.current) clearTimeout(wait.current); };
  }, [wake]);
  return { quiet, wake };
}

/** One reading, heard in the way the reader likes best. The voice goes on when this page is closed. */
export function ListeningScreen({ recording, waited = false, note, onClose }: { recording: Recording; /** Its reader had to wait for it, so it comes by itself. */ waited?: boolean; /** What there is to say about the voices, in place of the time. */ note?: string; onClose: () => void }) {
  const { colors } = useTheme();
  const { reducedMotion } = useAccessibleAnimation();
  const hears = useScreenReaderEnabled();
  const layout = useAdaptiveLayout();
  const { width, height, insetTop, insetBottom, insetLeft, insetRight } = layout;
  const { narration } = recording;
  const way = useListeningChoices((kept) => kept.way);
  const { drawn, look } = useTurn(way, reducedMotion);
  const playing = useListening((voice) => voice.status === 'playing');
  const ended = useListening((voice) => voice.status === 'ended');
  const rate = useListening((voice) => voice.rate);
  const [choosing, setChoosing] = useState(false);
  const { quiet, wake } = useQuiet(drawn !== 'words' && !hears && (playing || (ended && drawn === 'flame')));
  useIdleKeepAwake({ tag: KEEP_AWAKE_TAG, forMs: (narration.seconds * 1000) / rate, active: playing });
  useEffect(() => { beginListening(recording, waited); }, [recording, waited]);

  const { moment, drawn: drawnMoment, moves } = useVoice(narration, drawn);
  const sentences = useMemo(() => sentencesOf(narration), [narration]);
  const at = useBegun(moment, useMemo(() => sentences.map(({ from }) => from - AHEAD), [sentences]));
  const spot = useSharedValue([0, -height, 0, 0]);

  // On a wide window the scene has the first page, and the words and the lamp the second.
  const panes = resolveAdaptivePanes(layout);
  const first = panes ? { left: insetLeft + panes.lead, width: panes.first } : { left: insetLeft, width: width - insetLeft - insetRight };
  const second = panes ? { left: first.left + panes.first + panes.gutter, width: panes.second } : first;
  const middle = first.left + first.width / 2;
  const top = insetTop + Size.action;
  const bottom = Math.max(insetBottom, Spacing['4']);
  const foot = bottom + CONTROLS_HEIGHT;
  const column = Math.min(first.width - Page.gutter * 2, Measure.page);
  const pole = height * (panes ? STANDS.beside : STANDS.pole);
  const radius = Math.min(first.width * SKY.wide, height * SKY.tall * (panes ? 1.5 : 1));
  const stars = useMemo(() => starsOf(sentences.length, { x: middle, y: pole }, radius), [middle, pole, radius, sentences.length]);
  const touchStar = useMemo(() => Gesture.Tap().runOnJS(true).onEnd(({ x, y }) => {
    const star = starAt(stars, x, y, STAR_REACH);
    if (star < 0) return;
    Touch.lit();
    listenFrom(sentences[star]!.from);
  }), [sentences, stars]);
  const scene = { width, height, middle, narration, moment: drawnMoment, moves };
  const name = WAYS.find(({ id }) => id === way)!.name;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} onTouchStart={wake} onAccessibilityEscape={onClose} testID="listening-screen">
      <Animated.View style={[StyleSheet.absoluteFill, look]}>
        {drawn === 'words' ? (
          <>
            <WordsScene {...scene} spot={spot} />
            <LitReading
              narration={narration}
              sentences={sentences}
              at={at}
              moment={moment}
              moves={moves}
              left={middle - column / 2}
              width={column}
              height={height}
              top={top}
              foot={panes ? bottom : foot}
              spot={spot}
            />
          </>
        ) : null}
        {drawn === 'land' ? <LandScene {...scene} /> : null}
        {drawn === 'flame' ? <FlameScene {...scene} low={height * STANDS.low} /> : null}
        {drawn === 'sky' ? (
          <>
            <SkyScene {...scene} stars={stars} at={at} pole={pole} sentences={sentences} />
            {/* For a finger. With a screen reader, the sentence buttons do the same. */}
            <GestureDetector gesture={touchStar}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="listening-sky" style={StyleSheet.absoluteFill} />
            </GestureDetector>
          </>
        ) : null}
        {drawn === 'words' ? null : (
          <LitSentence
            sentences={sentences}
            moment={moment}
            left={second.left}
            width={second.width}
            middle={height * (panes ? STANDS.beside : drawn === 'sky' ? STANDS.under : STANDS.over)}
            goes={drawn === 'flame'}
          />
        )}
      </Animated.View>
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insetTop, paddingLeft: insetLeft, paddingRight: insetRight }]}>
        <ScreenHeader
          spansPages
          onBack={onClose}
          backLabel="Back, and go on listening"
          backTestID="listening-close"
          right={
            <Button
              variant="ghost"
              quiet
              haptic={false}
              label={name}
              icon={<CaretDownIcon />}
              iconPosition="right"
              accessibilityLabel={`Ways to listen, ${name}`}
              onPress={() => { Touch.tap(); setChoosing(true); }}
              testID="listening-ways"
            />
          }
        />
      </View>
      <View pointerEvents="box-none" style={[styles.foot, { left: second.left, width: second.width, bottom }]}>
        <ListeningControls moment={moment} quiet={quiet} note={note} />
      </View>
      <ListeningSheet visible={choosing} voices={recording.voice !== undefined} onClose={() => setChoosing(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { position: 'absolute', left: 0, right: 0, top: 0 },
  foot: { position: 'absolute' },
});
