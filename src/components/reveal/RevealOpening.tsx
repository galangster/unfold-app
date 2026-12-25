import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SkImage } from '@shopify/react-native-skia';
import { useLightSeen } from '@/components/light/useLightSeen';
import { dayTitleStyle } from '@/components/reading/day-title';
import { AppText as Text } from '@/components/ui/AppText';
import { PressFade } from '@/components/ui/PressFade';
import { Page, Reach, Spacing } from '@/constants/spacing';
import { Veil } from '@/constants/tint';
import { Type } from '@/constants/typography';
import { useAdaptiveLayout } from '@/hooks/useAdaptiveLayout';
import { useRevealActivity } from '@/hooks/useRevealActivity';
import { Touch } from '@/lib/haptics';
import type { FontSize } from '@/lib/reading-size';
import { REVEALS, type Reveal } from '@/lib/reveal-variant';
import type { DevotionalDay } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { PageToCome } from './PageToCome';
import { layPieces, type Felt, type RevealAnswer, type RevealPlace } from './reveal-touch';
import { RevealScene, revealEffect } from './RevealScene';
import { usePicture } from './usePicture';
import { useReveal } from './useReveal';
import { useRevealSound } from './useRevealSound';
import { WaitingWords, type WordsPlace } from './WaitingWords';

/** `far` is how far open it is, 0 to 1. */
const FEEL: Record<Felt, (far: number) => void> = {
  tick: Touch.notch,
  soft: Touch.soft,
  knock: Touch.press,
  firm: Touch.opens,
  bloom: Touch.blooms,
};

/** The title waits here, and with everything under it stays above the scene (shares of the page). */
const TITLE_AT = 0.16;
const TITLE_ENDS = 0.4;
/** A page that takes longer than this to be ready comes up with the reader instead (ms). */
const PAGE_LIMIT = 1500;
/** By this long after the page is first laid out, its lines have stopped being broken anew (ms). */
const PAGE_SETTLES = 300;

/**
 * A new day, about to be opened: the scene, the title waiting in it, what to do
 * and a button that does the same. The reading itself comes up inside the
 * scene, from a picture taken of the page while the light was still coming in.
 */
export function RevealOpening({ name, series, title, dayLabel, day, devotionalId, fontSize, label, still, onOpen, onOpened }: {
  name: Reveal;
  series: string;
  title: string;
  dayLabel: string;
  /** Today's reading; undefined while it is still being written. */
  day: DevotionalDay | undefined;
  devotionalId: string;
  fontSize: FontSize;
  /** For a screen reader. */
  label: string;
  still: boolean;
  onOpen: () => void;
  /** The reading stands. Its picture, where there is one, is the caller's from here. */
  onOpened: (picture: SkImage | null) => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const layout = useAdaptiveLayout();
  const { width, height } = useWindowDimensions();
  const active = useRevealActivity();
  const seen = useLightSeen();
  const words = usePicture();
  const page = usePicture();

  // Where everything stands.
  const [readTitle, setReadTitle] = useState<{ x: number; y: number; width: number } | null>(null);
  const [wordsPlace, setWordsPlace] = useState<WordsPlace | null>(null);
  const left = readTitle?.x ?? insets.left + Page.gutter;
  const across = readTitle?.width ?? layout.availableWidth - Page.gutter * 2;
  const tall = wordsPlace ? wordsPlace.all[3] - wordsPlace.title[1] : 0;
  const above = wordsPlace ? wordsPlace.title[1] - wordsPlace.all[1] : Spacing['7'];
  const highest = insets.top + Spacing['2'] + above;
  // On the water the day already lies where it will be read. Elsewhere the title rises by whole points, so it stands as sharp as it was set.
  const wanted = Math.max(highest, Math.min(height * TITLE_AT, height * TITLE_ENDS - tall));
  const readAt = readTitle?.y ?? Math.round(wanted);
  const waitsAt = name === 'still' && readTitle ? readAt : readAt - Math.floor(readAt - wanted);
  // Words that don't fit over the scene, or that no picture could be taken of, are read as they are, on a page that scrolls.
  const [apart, setApart] = useState(false);
  const draws = revealEffect(name) !== null;
  const plain = apart || !draws;

  const middle = insets.left + layout.availableWidth / 2;
  const place = useSharedValue<RevealPlace>({ width, height, middle, left: Spacing['4'], right: width - Spacing['4'], pieces: [] });
  const ready = useSharedValue(!day || !draws);
  const setting = useMemo(() => ({
    words: plain ? null : wordsPlace,
    rise: readTitle ? [readTitle.x - left, readTitle.y - waitsAt] as const : [0, 0] as const,
  }), [left, plain, readTitle, waitsAt, wordsPlace]);

  const takeWords = words.take;
  const onWords = useCallback((next: WordsPlace) => {
    setWordsPlace(next);
    if (name !== 'still' && highest + next.all[3] - next.title[1] > height * TITLE_ENDS) setApart(true);
    const stands = { width, height, middle, left: insets.left + Spacing['4'], right: width - insets.right - Spacing['4'] };
    place.value = { ...stands, pieces: layPieces(stands, next.pieces.length ? next.pieces : [next.title]) };
    void takeWords().then((taken) => { if (taken === 'missed') setApart(true); });
  }, [height, highest, insets.left, insets.right, middle, name, place, takeWords, width]);

  const takePage = page.take;
  const settling = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (settling.current) clearTimeout(settling.current); }, []);
  const onPage = useCallback(() => {
    const taken = () => { void takePage().then((done) => { if (done === 'taken') ready.value = true; }); };
    taken();
    // A line that would end on a lone word is broken again a moment after it is first set, without a word to anyone.
    if (settling.current) clearTimeout(settling.current);
    settling.current = setTimeout(taken, PAGE_SETTLES);
  }, [ready, takePage]);
  const onTitle = useCallback((x: number, y: number, wide: number) => setReadTitle({ x, y, width: wide }), []);

  // Opening.
  const opened = useRef(false);
  const begun = useRef(false);
  const [opening, setOpening] = useState(false);
  const { hear, share } = useRevealSound(name, active);
  const far = useRef(0);
  const holding = useRef(false);
  const here = useRef(active);
  // Its clock stops with it, so nobody else would say that the hand is gone.
  useEffect(() => {
    here.current = active;
    if (active) return () => { here.current = false; Touch.letGo(); };
    holding.current = false;
  }, [active]);
  const keepPage = page.keep;
  const onAnswers = useCallback((answers: RevealAnswer[]) => {
    for (const answer of answers) {
      if ('felt' in answer) FEEL[answer.felt](far.current);
      else if ('share' in answer) {
        far.current = answer.share;
        share(answer.share);
        if (answer.held && here.current) Touch.hold(answer.share);
        else if (holding.current) Touch.letGo();
        holding.current = answer.held;
      } else if ('heard' in answer) {
        hear(answer.heard, answer.at);
        if (answer.heard === 'open') setOpening(true);
      } else if (!opened.current) {
        opened.current = true;
        onOpened(keepPage());
      }
    }
  }, [hear, keepPage, onOpened, share]);
  const { state, frame, flow, gesture, open } = useReveal({ name, place, still, active, flowing: seen && !still, enabled: !plain, ready, onAnswers });
  useEffect(() => {
    if (!opening) return;
    const timer = setTimeout(() => { ready.value = true; }, PAGE_LIMIT);
    return () => clearTimeout(timer);
  }, [opening, ready]);

  const press = useCallback(() => {
    // Pressed again, it opens again: only the first press is told.
    if (!begun.current) {
      begun.current = true;
      Touch.press();
      onOpen();
    }
    open();
  }, [onOpen, open]);

  const asking = useAnimatedStyle(() => {
    void frame.value;
    return { opacity: state.value.ask };
  });
  const leaving = useAnimatedStyle(() => {
    void frame.value;
    return { opacity: state.value.phase === 'wait' ? 1 : Math.max(0, 1 - state.value.opened * 3) };
  });

  // Under words that are read as they are, the scene stays faint until it opens.
  const under = useAnimatedStyle(() => {
    void frame.value;
    return { opacity: plain ? 1 - Veil.muted * Math.max(0, 1 - state.value.opened * 3) : 1 };
  }, [plain]);

  const said = { series, title, day: dayLabel, fontSize };
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]} testID="reveal-opening">
      {day && draws ? <PageToCome ref={page.ref} day={day} devotionalId={devotionalId} fontSize={fontSize} onTitle={onTitle} onReady={onPage} /> : null}
      {plain ? null : (
        <View ref={words.ref} collapsable={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
          <WaitingWords {...said} left={left} width={across} titleTop={waitsAt} onPlace={onWords} />
        </View>
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />
      <GestureDetector gesture={gesture}>
        <View
          collapsable={false}
          style={StyleSheet.absoluteFill}
          accessible={!plain}
          accessibilityRole="header"
          accessibilityLabel={label}
          accessibilityActions={ACTIONS}
          onAccessibilityAction={({ nativeEvent }) => { if (nativeEvent.actionName === 'activate') press(); }}
          testID="reveal-scene"
        >
          <Animated.View style={[StyleSheet.absoluteFill, under]}>
            <RevealScene
              name={name}
              width={width}
              height={height}
              state={state}
              frame={frame}
              flow={flow}
              place={place}
              setting={setting}
              wordsPicture={words.picture}
              pagePicture={page.picture}
            />
          </Animated.View>
        </View>
      </GestureDetector>
      {plain ? (
        <Animated.View style={[StyleSheet.absoluteFill, leaving]}>
          <PlainWords {...said} top={insets.top} left={insets.left} right={insets.right} />
        </Animated.View>
      ) : null}
      <Animated.View pointerEvents={opening ? 'none' : 'box-none'} style={[styles.foot, { paddingBottom: insets.bottom + Spacing['3'], paddingLeft: insets.left, paddingRight: insets.right }, plain ? { backgroundColor: colors.background } : null, leaving]}>
        {plain ? null : (
          <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={asking}>
            <Text style={[styles.ask, { color: colors.text }]}>{REVEALS[name].ask}</Text>
          </Animated.View>
        )}
        <PressFade
          onPress={press}
          hitSlop={{ top: Reach.close, bottom: Reach.close, left: Spacing['4'], right: Spacing['4'] }}
          style={styles.button}
          accessibilityRole="button"
          accessibilityLabel="Reveal today's reading"
        >
          <Text style={[styles.buttonWords, { color: colors.textMuted }]}>Reveal</Text>
        </PressFade>
      </Animated.View>
    </View>
  );
}

const ACTIONS = [{ name: 'activate', label: 'Reveal' }] as const;

/** The words of a day as they are, on a page that scrolls when they are long. */
export function PlainWords({ series, title, day, fontSize, top, left, right }: {
  series: string;
  title: string;
  day: string;
  fontSize: FontSize;
  top: number;
  left: number;
  right: number;
}) {
  const { colors } = useTheme();
  const quiet = [Type.block.text.footnote, { color: colors.textMuted }];
  return (
    <ScrollView contentContainerStyle={[styles.plain, { paddingTop: top + Spacing['16'], paddingLeft: left + Page.gutter, paddingRight: right + Page.gutter }]}>
      <Text style={quiet}>{series}</Text>
      <Text accessibilityRole="header" style={[dayTitleStyle(fontSize), { color: colors.text }]}>{title}</Text>
      <Text style={quiet}>{day}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  ask: { ...Type.block.medium.base, textAlign: 'center' },
  button: { marginTop: Spacing['3'], paddingVertical: Spacing['1.5'], paddingHorizontal: Spacing['3'] },
  buttonWords: { ...Type.line.text.footnote, textAlign: 'center' },
  plain: { flexGrow: 1, gap: Spacing['3'], paddingBottom: Spacing['32'] },
});
