import { memo, useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { calmly, share } from '@/components/light/sunrise';
import { AnimatedText } from '@/components/ui/AnimatedText';
import { AppText as Text } from '@/components/ui/AppText';
import { Measure, Page } from '@/constants/spacing';
import { TextCap, Type } from '@/constants/typography';
import { AHEAD, phrasesOf, textOf, type Phrase, type PlacedSentence, type SpokenWord } from '@/lib/listening/model';
import type { Moment } from '@/lib/listening/moment';
import { useTheme } from '@/lib/theme';
import { useBegun } from './useVoice';
import { GOLD, wordLight } from './word-light';

/** A phrase comes, and is gone before the next one stands (seconds from its start, and before the next one's). */
const PHRASE = { comes: 0.42, goes: 0.62, gone: 0.28 } as const;
/** What is still to be said stands nearer to ink than on the page, since the light comes up behind it. */
const NEAR = 0.4;
const WORD = { early: 0.12, comes: 0.34, cools: 0.9 } as const;
/** Letters that stand together, and those that still fit in the largest size. */
const BOUND = 14;
const MOST = { together: 120, large: 56 } as const;
/** A window lower than this has room for fewer lines over the light. */
const ROOMY = 812;
/** How much of the last words goes with the light. */
const DARKENS = 0.75;
/** Room for the longest phrase in the largest text, around its middle. */
const HIGH = 240;

const Word = memo(function Word({ word, text, moment }: { word: SpokenWord; text: string; moment: SharedValue<Moment> }) {
  const { colors, isDark } = useTheme();
  const inks = { quiet: colors.textMuted, ink: colors.text, gold: colors.accent, golden: isDark ? GOLD.dark : GOLD.light };
  const color = useAnimatedStyle(() => ({ color: wordLight(moment.value.shown, word, WORD, NEAR, inks) }));
  return <AnimatedText style={color}>{text}</AnimatedText>;
});

const Words = memo(function Words({ phrase, next, moment }: { phrase: Phrase; next?: number; moment: SharedValue<Moment> }) {
  const { kind, words } = phrase;
  const begins = phrase.from - AHEAD;
  // The last one stays.
  const ends = next ?? Number.POSITIVE_INFINITY;
  const seen = useAnimatedStyle(() => {
    const { shown } = moment.value;
    const comes = calmly(share(shown, begins, begins + PHRASE.comes));
    return { opacity: Number.isFinite(ends) ? comes * (1 - calmly(share(shown, ends - PHRASE.goes, ends - PHRASE.gone))) : comes };
  });
  const said = kind === 'title' ? words.map(({ text }, i) => (i === words.length - 1 ? text.replace(/\.$/, '') : text)) : words.map(({ text }) => text);
  const letters = textOf(phrase).length;
  // A short last word doesn't stand on a line of its own.
  const bound = said.length > 2 && said.slice(-2).join(' ').length <= BOUND;
  const look = kind === 'title' ? styles.title : kind === 'reference' ? styles.small : letters > MOST.large ? styles.long : styles.short;
  return (
    <Animated.View style={[styles.phrase, seen]}>
      <Text accessible accessibilityLabel={said.join(' ')} maxFontSizeMultiplier={TextCap.control} style={[look, styles.words]}>
        {words.map((word, i) => [i === 0 ? '' : bound && i === words.length - 1 ? '\u00a0' : ' ', <Word key={i} word={word} text={said[i]!} moment={moment} />])}
      </Text>
    </Animated.View>
  );
});

/** What is being said, a phrase at a time, for the ways that leave the page. Each one stands where the one before it stood. */
export function LitSentence({ sentences, moment, left, width, middle, goes = false }: {
  sentences: readonly PlacedSentence[];
  moment: SharedValue<Moment>;
  left: number;
  width: number;
  /** How far down the page its middle is. */
  middle: number;
  /** The last words go with the light, so that a room to sleep in gets dark. */
  goes?: boolean;
}) {
  const { fontScale, height } = useWindowDimensions();
  const most = Math.round((MOST.together * Math.min(1, width / Measure.action) * Math.min(1, height / ROOMY)) / Math.min(TextCap.control, Math.max(1, fontScale)) ** 2);
  const phrases = useMemo(() => phrasesOf(sentences, most), [most, sentences]);
  const begins = useMemo(() => phrases.map(({ from }) => from - AHEAD), [phrases]);
  const at = useBegun(moment, begins);
  const room = useAnimatedStyle(() => ({ opacity: goes ? 1 - moment.value.end * DARKENS : 1 }), [goes]);
  return (
    <Animated.View pointerEvents="none" testID="lit-sentence" style={[styles.place, room, { left, width, top: middle - HIGH / 2 }]}>
      {phrases.slice(Math.max(0, at - 1), at + 2).map((phrase, i) => {
        const index = Math.max(0, at - 1) + i;
        return <Words key={index} phrase={phrase} next={phrases[index + 1]?.from} moment={moment} />;
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', height: HIGH },
  phrase: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Page.gutter },
  words: { textAlign: 'center', maxWidth: Measure.panel },
  title: { ...Type.read.title['4xl'] },
  short: { ...Type.read.title.headline },
  long: { ...Type.read.title['2xl'] },
  small: { ...Type.read.title.xl },
});
