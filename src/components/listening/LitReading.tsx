import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { calmly, share } from '@/components/light/sunrise';
import { dayTitleStyle } from '@/components/reading/day-title';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { AppText as Text } from '@/components/ui/AppText';
import { alpha } from '@/components/ui/utils/alpha';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useScreenReaderEnabled } from '@/hooks/useScreenReaderEnabled';
import { Touch } from '@/lib/haptics';
import { AHEAD, lastBegun, wordsOf, type Narration, type PlacedSentence, type SpokenKind, type SpokenWord } from '@/lib/listening/model';
import { nearer, type Moment } from '@/lib/listening/moment';
import { placesOf, type WordPlace } from '@/lib/listening/places';
import { listenFrom } from '@/lib/listening/player';
import { FONT_SIZE_VALUES, useUnfoldStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { GOLD, wordLight, type Inks } from './word-light';

/** The reader's own line height for its words. */
const LEADING = 1.75;
/** How a word is lit, from its first sound and after its last (seconds). */
const WORD = { early: 0.1, comes: 0.32, cools: 0.8, wakes: 0.6 } as const;
/** How much nearer to ink the rest of its sentence stands. */
const NEAR = 0.35;
/** The line being said rests this far down the page. */
const LINE = 0.42;
/** How quickly the page follows it, and how long it waits once a finger has let go (seconds). */
const FOLLOW = 2.3;
const WAITS = 3.5;
/** Where the page may not glide, it moves only when the line has left this part of it. */
const BAND = { top: 0.18, foot: 0.66 } as const;
/** The light goes along a line quickly, and from one line down to the next a little slower (seconds). */
const SPOT = { along: 0.08, down: 0.1 } as const;

const LitWord = memo(function LitWord({ word, begins, moment, inks }: { word: SpokenWord & { shown: string }; begins: number; moment: SharedValue<Moment>; inks: Inks }) {
  const color = useAnimatedStyle(() => {
    const { shown } = moment.value;
    return { color: wordLight(shown, word, WORD, calmly(share(shown, begins, begins + WORD.wakes)) * NEAR, inks) };
  });
  return <AnimatedText style={color}>{word.shown}</AnimatedText>;
});

/** The words of a part as they are written: the stop after a title is only there for the voice. */
const written = (kind: SpokenKind, words: readonly SpokenWord[]) =>
  words.map((word, i) => ({ ...word, shown: kind === 'title' && i === words.length - 1 ? word.text.replace(/\.$/, '') : word.text }));

interface PartOnPage { y: number; places: readonly WordPlace[] }

/** One paragraph. `at` is the sentence being said, counted from this part's first; only it and its neighbors are lit word by word. */
const LitPart = memo(function LitPart({ part, kind, sentences, at, moment, inks, style, onPlaces }: {
  part: number;
  kind: SpokenKind;
  sentences: readonly PlacedSentence[];
  at: number;
  moment: SharedValue<Moment>;
  inks: Inks;
  style: TextStyle;
  onPlaces: (part: number, told: Partial<PartOnPage>) => void;
}) {
  const parts = useMemo(() => sentences.map(({ words }) => written(kind, words)), [kind, sentences]);
  const words = useMemo(() => parts.flatMap((said) => said.map(({ shown }) => shown)), [parts]);
  return (
    <Text
      accessible
      accessibilityRole={kind === 'title' ? 'header' : 'text'}
      accessibilityLabel={words.join(' ')}
      onTextLayout={({ nativeEvent: { lines } }) => onPlaces(part, { places: placesOf(words, lines) })}
      style={[style, { color: inks.quiet }]}
    >
      {parts.map((said, i) => {
        const from = sentences[i]!.from;
        const space = i < parts.length - 1 ? ' ' : '';
        return (
          <Text key={from} suppressHighlighting onPress={() => { Touch.soft(); listenFrom(from); }} style={{ color: i < at ? inks.ink : inks.quiet }}>
            {Math.abs(i - at) > 1
              ? said.map(({ shown }) => shown).join(' ')
              : said.map((word, k) => [k ? ' ' : '', <LitWord key={k} word={word} begins={from - AHEAD} moment={moment} inks={inks} />])}
            {space}
          </Text>
        );
      })}
    </Text>
  );
});

/**
 * The reading as its page has it, with each word lit as it is said. The page
 * follows the voice until a finger moves it, and comes back a little later.
 * `spot` is told where the word being said stands, for the light behind it.
 */
export function LitReading({ narration, sentences, at, moment, moves, left, width, height, top, foot, spot }: {
  narration: Narration;
  sentences: readonly PlacedSentence[];
  /** The sentence being said. */
  at: number;
  moment: SharedValue<Moment>;
  moves: boolean;
  /** Its column on the page. */
  left: number;
  width: number;
  height: number;
  /** What stands over it at the top and at the foot. */
  top: number;
  foot: number;
  spot: SharedValue<number[]>;
}) {
  const { colors, isDark } = useTheme();
  const { fontScale } = useWindowDimensions();
  const readingFont = useReadingFont();
  const fontSize = useUnfoldStore((state) => state.user?.fontSize ?? 'medium');
  const hears = useScreenReaderEnabled();
  const { textMuted, text, accent } = colors;
  const inks = useMemo<Record<'words' | 'reference', Inks>>(() => ({
    words: { quiet: textMuted, ink: text, gold: accent, golden: isDark ? GOLD.dark : GOLD.light },
    // It is gold in the reader too.
    reference: { quiet: accent, ink: accent, gold: accent, golden: 0 },
  }), [accent, isDark, text, textMuted]);
  const looks = useMemo<Record<SpokenKind, TextStyle>>(() => {
    const { body, scripture } = FONT_SIZE_VALUES[fontSize];
    const read = (size: number): TextStyle => ({ fontFamily: readingFont.body, fontSize: size, lineHeight: size * LEADING });
    return {
      title: { ...dayTitleStyle(fontSize), marginBottom: Spacing['8'] },
      reference: { ...Typography.cardMeta, marginBottom: Spacing['3.5'] },
      verse: { ...read(scripture), marginBottom: Spacing['10'] },
      paragraph: { ...read(body), marginBottom: Spacing['6'] },
    };
  }, [fontSize, readingFont.body]);
  const parts = useMemo(() => narration.parts.map(({ kind }, part) => {
    const first = sentences.findIndex((sentence) => sentence.part === part);
    return { kind, first, sentences: sentences.filter((sentence) => sentence.part === part) };
  }), [narration, sentences]);
  const begins = useMemo(() => wordsOf(narration).map(({ from }) => from - WORD.early), [narration]);

  // Four numbers for each word, in its column, once every paragraph has said where its lines are.
  const onPage = useRef<PartOnPage[]>([]);
  const [places, setPlaces] = useState<number[]>([]);
  const note = useCallback((part: number, told: Partial<PartOnPage>) => {
    const known = onPage.current;
    known[part] = { ...(known[part] ?? { y: -1, places: [] }), ...told };
    if (known.length < parts.length || !parts.every((_, i) => known[i] && known[i].y >= 0 && known[i].places.length)) return;
    setPlaces(known.flatMap(({ y, places: words }) => words.flatMap(([middle, down, wide, begun]) => [middle, y + down, wide, begun])));
  }, [parts]);

  const page = useAnimatedRef<Animated.ScrollView>();
  const scrolled = useSharedValue(0);
  const speed = useSharedValue(0);
  /** How much longer the page is the reader's own to move (seconds). */
  const held = useSharedValue(0);
  const tall = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: ({ contentOffset }) => { scrolled.value = contentOffset.y; },
    onBeginDrag: () => { held.value = Number.POSITIVE_INFINITY; speed.value = 0; },
    onEndDrag: () => { held.value = WAITS; },
    onMomentumEnd: () => { held.value = WAITS; },
  }, []);
  // Someone who has a screen reader moves the page themselves.
  const follows = !hears;

  useAnimatedReaction(() => moment.value, ({ shown, passed, play, end }) => {
    const word = Math.max(0, lastBegun(begins, shown)) * 4;
    if (places.length < word + 4) return;
    const down = places[word + 1]!;
    held.value = Math.max(0, held.value - passed);
    // A page that is read by a finger while the voice stands stays where it is.
    if (follows && held.value === 0 && play > 0.5 && end < 0.5) {
      const most = Math.max(0, tall.value - height);
      const aim = Math.min(most, Math.max(0, down - height * LINE));
      const far = aim - scrolled.value;
      if (!moves) {
        const on = (down - scrolled.value) / height;
        if (Math.abs(far) > 1 && (on < BAND.top || on > BAND.foot)) scrollTo(page, 0, aim, false);
      } else if (Math.abs(far) > 0.5 || Math.abs(speed.value) > 2) {
        speed.value += (FOLLOW * FOLLOW * far - 2 * FOLLOW * speed.value) * passed;
        scrolled.value += speed.value * passed;
        scrollTo(page, 0, scrolled.value, false);
      } else speed.value = 0;
    }
    const to = [left + places[word]!, down - scrolled.value, places[word + 2]!, left + places[word + 3]!];
    const was = spot.value;
    // A light that would have to cross the page comes up where it is wanted.
    const near = moves && Math.abs(was[1]! - to[1]!) < height / 8;
    // Nothing is drawn again for a light that has not moved.
    if (was.every((one, i) => Math.abs(one - to[i]!) < 0.1)) return;
    spot.value = near
      ? [nearer(was[0]!, to[0]!, passed, SPOT.along), nearer(was[1]!, to[1]!, passed, SPOT.down), nearer(was[2]!, to[2]!, passed, SPOT.along), to[3]!]
      : to;
  }, [begins, follows, height, left, moves, places]);

  const ground = [colors.background, alpha(colors.background, 0)] as const;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.ScrollView
        ref={page}
        testID="lit-reading"
        onScroll={onScroll}
        scrollEventThrottle={16}
        onContentSizeChange={(_, high) => { tall.value = high; }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: top + Spacing['6'], paddingBottom: height * (1 - LINE) }}
      >
        {parts.map(({ kind, first, sentences: own }, part) => (
          <View key={`${part}-${fontScale}`} onLayout={({ nativeEvent: { layout } }) => note(part, { y: layout.y })} style={{ marginLeft: left, width }}>
            <LitPart
              part={part}
              kind={kind}
              sentences={own}
              // Further away it makes no difference where the voice is, so those paragraphs are left as they are.
              at={Math.min(own.length + 1, Math.max(-2, at - first))}
              moment={moment}
              inks={kind === 'reference' ? inks.reference : inks.words}
              style={looks[kind]}
              onPlaces={note}
            />
          </View>
        ))}
      </Animated.ScrollView>
      <LinearGradient pointerEvents="none" colors={ground} locations={[0.6, 1]} style={[styles.edge, { top: 0, height: top + Spacing['6'] }]} />
      <LinearGradient pointerEvents="none" colors={ground} locations={[0.7, 1]} start={UP} end={DOWN} style={[styles.edge, { bottom: 0, height: foot + Spacing['12'] }]} />
    </View>
  );
}

const UP = { x: 0, y: 1 };
const DOWN = { x: 0, y: 0 };

const styles = StyleSheet.create({ edge: { position: 'absolute', left: 0, right: 0 } });
