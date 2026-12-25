import { Fragment, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CloseButton } from '@/components/ui/CloseButton';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { pointerStyle } from '@/components/ui/utils/pointer';
import { AppText as Text } from '@/components/ui/AppText';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, FadeOut, ReduceMotion } from 'react-native-reanimated';

import { ExclusiveOfferSheet } from '@/components/ExclusiveOfferSheet';
import { ArrowClockwiseIcon, BookOpenIcon, CaretLeftIcon } from '@/components/icons';
import { PageLight } from '@/components/light/PageLight';
import { TouchLight, useTouchLight } from '@/components/light/TouchLight';
import { ReaderText } from '@/components/reading/ReaderText';
import { Button } from '@/components/ui';
import { Duration, Ease, Delay } from '@/constants/animations';
import { FEELINGS, FEELINGS_TRANSLATION, displayVerses, getFeeling, type Feeling, type Passage } from '@/constants/feelings';
import { FontFamily, FontSize, Tracking } from '@/constants/fonts';
import { Spacing, IconWeight, Stroke, Size, Measure } from '@/constants/spacing';
import { InText, Type, Typography, TextCap } from '@/constants/typography';
import { useCreationGate } from '@/hooks/useCreationGate';
import { useGuardedBack } from '@/hooks/useGuardedBack';
import { useWayBack } from '@/hooks/useWayBack';
import { useStartNewSeries } from '@/hooks/useStartNewSeries';
import { referenceToRoute } from '@/lib/bible-constants';
import { useTheme } from '@/lib/theme';
import { useReadingFont } from '@/lib/useReadingFont';
import { Touch } from '@/lib/haptics';

// Display type keeps its layout under the app's 1.8 Dynamic Type ceiling: the
// headings stop growing at 1.28, and the words drop to one column at 1.5.
const SINGLE_COLUMN_FONT_SCALE = 1.5;

// The single-line words shrink to fit, so they take no lineHeight: iOS shrinks
// the font but not a fixed line, and a frame that rounds a hair short then never
// fits and the word falls to 4 pt. PP Editorial's own line is 1.4x its size, all
// of the extra above the letters, so a negative top margin trims the line back
// to the designed height.
const DISPLAY_NATURAL_LINE = 1.4;
const trimToLine = (fontSize: number, lineHeight: number) => lineHeight - fontSize * DISPLAY_NATURAL_LINE;

// Motion. Each piece rises a little as it fades in; nothing runs past 340 ms.
const RISE = 8;
const PROMPT_START = 50;
const WORDS_START = 150;
/** The answer starts while the list is still fading out. */
const ANSWER_START = Duration.instant;
/** The word lands first, then the passage, then the actions. */
const PASSAGE_START = ANSWER_START + 120;
const ACTIONS_START = PASSAGE_START + 80;

/** The light stands over the question, then goes to the word that was picked. */
const LIGHT_ON_LIST = { x: 0.5, y: 0 };
const LIGHT_ON_WORD = { x: 0.3, y: 0.2 };

function arrive(delay: number) {
  return FadeInDown.duration(Duration.slow)
    .delay(delay)
    .easing(Ease.out)
    .withInitialValues({ transform: [{ translateY: RISE }] })
    .reduceMotion(ReduceMotion.System);
}

const leave = FadeOut.duration(Duration.fast).easing(Ease.out).reduceMotion(ReduceMotion.System);

/**
 * VoiceOver loses its place when the list and the answer swap, so the view that
 * arrives takes focus on its heading once its entrance has finished.
 */
function useFocusOnArrival(ref: RefObject<Text | null>, enabled: boolean, delayMs: number) {
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => {
      if (ref.current) AccessibilityInfo.sendAccessibilityEvent(ref.current, 'focus');
    }, delayMs);
    return () => clearTimeout(timer);
  }, [ref, enabled, delayMs]);
}

/**
 * "How are you?": pick a word, read a passage for it.
 *
 * `unfold://feelings` opens the list; `?feeling=<id>` opens that feeling's
 * answer. Ids the content does not know open the list.
 */
export default function FeelingsScreen() {
  const { feeling } = useLocalSearchParams<{ feeling?: string | string[] }>();
  const requested = getFeeling(Array.isArray(feeling) ? feeling[0] : feeling);
  // A link that names another feeling while the screen is open starts over on it.
  return <FeelingsCheckIn key={requested?.id ?? 'list'} initialFeeling={requested} />;
}

function FeelingsCheckIn({ initialFeeling }: { initialFeeling: Feeling | undefined }) {
  const { colors } = useTheme();
  // A full-screen modal: SafeAreaView reads no insets here, so pad from the
  // window insets, as unfolded.tsx does.
  const insets = useSafeAreaInsets();
  const close = useGuardedBack();
  const { gate, showExclusiveOffer, dismissOffer, handleOfferVerifiedExit } = useCreationGate();
  const scrollRef = useRef<ScrollView>(null);
  const [chosen, setChosen] = useState(initialFeeling ?? null);
  const startNewSeries = useStartNewSeries(gate, chosen?.id);
  // Focus moves only after a swap; the view the screen opens on keeps VoiceOver's own placement.
  const [swapped, setSwapped] = useState(false);

  const show = (next: Feeling | null) => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    setChosen(next);
    setSwapped(true);
  };

  const choose = (next: Feeling) => {
    Touch.select();
    show(next);
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <PageLight at={chosen ? LIGHT_ON_WORD : LIGHT_ON_LIST} rises />
      <View style={styles.topBar}>
        {chosen && (
          <Animated.View entering={arrive(ANSWER_START)} exiting={leave}>
            <Button
              variant="ghost"
              label="All feelings"
              icon={<CaretLeftIcon weight={IconWeight.base} />}
              accessibilityHint="Returns to the list of feelings"
              onPress={() => show(null)}
              style={styles.back}
            />
          </Animated.View>
        )}
        <CloseButton on="page" onPress={close} style={styles.close} />
      </View>
      {/* cssInterop off: through NativeWind's interop the ref never attaches,
          and show() needs it to open each view at the top. */}
      <ScrollView ref={scrollRef} cssInterop={false} contentContainerStyle={styles.content}>
        {chosen ? (
          <FeelingAnswer key={chosen.id} feeling={chosen} onBeginSeries={startNewSeries} focusOnArrival={swapped} />
        ) : (
          <FeelingList onChoose={choose} focusOnArrival={swapped} />
        )}
      </ScrollView>
      <ExclusiveOfferSheet
        visible={showExclusiveOffer}
        onDismiss={dismissOffer}
        onPurchaseSuccess={handleOfferVerifiedExit}
        surface="churned_sheet"
        context="churned"
      />
    </View>
  );
}

function FeelingList({ onChoose, focusOnArrival }: { onChoose: (feeling: Feeling) => void; focusOnArrival: boolean }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const promptRef = useRef<Text>(null);
  useFocusOnArrival(promptRef, focusOnArrival, PROMPT_START + Duration.slow);
  const cellStyle = fontScale >= SINGLE_COLUMN_FONT_SCALE ? styles.wholeRow : styles.halfRow;

  return (
    <Animated.View exiting={leave} style={styles.section}>
      <Animated.View entering={arrive(PROMPT_START)}>
        <ReaderText
          ref={promptRef}
          accessibilityRole="header"
          maxFontSizeMultiplier={TextCap.body}
          style={[styles.prompt, { color: colors.text }]}
        >
          How are you?
        </ReaderText>
      </Animated.View>
      <View style={styles.words}>
        {FEELINGS.map((feeling, i) => (
          <Animated.View key={feeling.id} entering={arrive(WORDS_START + i * Delay.xs)} style={cellStyle}>
            <FeelingWord feeling={feeling} onPress={() => onChoose(feeling)} />
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  );
}

/** One word of the list. Light gathers under the finger; without motion the word takes the accent instead. */
function FeelingWord({ feeling, onPress }: { feeling: Feeling; onPress: () => void }) {
  const { colors } = useTheme();
  const { state, touch, answers } = useTouchLight();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={feeling.word}
      accessibilityHint={`Shows a passage ${feeling.label.charAt(0).toLowerCase()}${feeling.label.slice(1)}`}
      onPress={onPress}
      {...touch}
      style={[pointerStyle(), styles.word, { borderTopColor: colors.border }]}
    >
      {({ pressed }) => (
        <>
          <TouchLight state={state} />
          <View pointerEvents="none">
            <ReaderText
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              style={[styles.wordText, { color: pressed && !answers ? colors.accent : colors.text }]}
            >
              {feeling.word}
            </ReaderText>
          </View>
        </>
      )}
    </Pressable>
  );
}

function FeelingAnswer({ feeling, onBeginSeries, focusOnArrival }: { feeling: Feeling; onBeginSeries: () => void; focusOnArrival: boolean }) {
  const { colors } = useTheme();
  const headingRef = useRef<Text>(null);
  useFocusOnArrival(headingRef, focusOnArrival, ANSWER_START + Duration.slow);
  const [shown, setShown] = useState({ index: 0, cycled: false });
  const passage = feeling.passages[shown.index];
  const count = feeling.passages.length;
  const router = useRouter();
  const wayBack = useWayBack();
  // A reading that waits comes before a new series, which would pause it.
  const waiting = wayBack?.kind === 'ready' ? wayBack : null;
  const place = referenceToRoute(passage.reference);

  const anotherPassage = () => {
    const index = (shown.index + 1) % count;
    setShown({ index, cycled: true });
    AccessibilityInfo.announceForAccessibility(feeling.passages[index].reference);
  };

  return (
    <Animated.View exiting={leave} style={styles.section}>
      <Animated.View entering={arrive(ANSWER_START)}>
        <ReaderText style={[styles.kicker, { color: colors.textMuted }]}>{feeling.label}</ReaderText>
        <ReaderText
          ref={headingRef}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
          maxFontSizeMultiplier={TextCap.body}
          style={[styles.answerWord, { color: colors.text }]}
        >
          {feeling.word}
        </ReaderText>
      </Animated.View>
      {/* Keyed so another passage replaces this one: out, then in. */}
      <Animated.View key={shown.index} entering={arrive(shown.cycled ? Duration.instant : PASSAGE_START)} exiting={leave}>
        <PassageText passage={passage} />
        <ReaderText style={[styles.source, { color: colors.textMuted }]}>
          {`${passage.reference} · ${FEELINGS_TRANSLATION}`}
        </ReaderText>
      </Animated.View>
      <Animated.View entering={arrive(ACTIONS_START)} style={styles.actions}>
        {waiting ? (
          <Button
            size="lg"
            fullWidth
            label="Open today’s reading"
            accessibilityHint={waiting.title}
            onPress={() => {
              // Back to the tabs under this page. Replacing would open a second set of them.
              if (typeof waiting.href === 'object' && waiting.href.pathname === '/reveal') router.replace(waiting.href);
              else router.dismissTo(waiting.href);
            }}
          />
        ) : (
          <Button size="lg" fullWidth label="Start a series on this" onPress={onBeginSeries} />
        )}
        {place && (
          <Button
            variant="ghost"
            label="Read it in the Bible"
            accessibilityHint={`Opens ${passage.reference}`}
            icon={<BookOpenIcon weight={IconWeight.base} />}
            onPress={() => router.dismissTo({
              pathname: '/(tabs)/(bible)/reader',
              params: { bookId: String(place.bookId), chapter: String(place.chapter), verse: String(place.verse ?? 1) },
            })}
            style={styles.another}
          />
        )}
        <Button
          variant="ghost"
          label={`Another passage ${shown.index + 1}/${count}`}
          accessibilityLabel={`Another passage, ${shown.index + 1} of ${count}`}
          accessibilityHint="Shows the next passage for this feeling"
          icon={<ArrowClockwiseIcon weight={IconWeight.base} />}
          onPress={anotherPassage}
          style={styles.another}
        />
      </Animated.View>
    </Animated.View>
  );
}

/** Numbered verses in the reader's scripture face, verse numbers in the accent. */
function PassageText({ passage }: { passage: Passage }) {
  const { colors } = useTheme();
  const readingFont = useReadingFont();
  return (
    <ReaderText style={[styles.passage, { fontFamily: readingFont.body, color: colors.text }]}>
      {displayVerses(passage).map((verse, i) => (
        <Fragment key={verse.number}>
          {i > 0 ? ' ' : null}
          <Text style={[styles.verseNumber, { color: colors.accent }]}>{`${verse.number} `}</Text>
          {withSmallCapsLord(verse.text)}
        </Fragment>
      ))}
    </ReaderText>
  );
}

/** "LORD" as printed Bibles set it: a capital L, then small capitals. The words stay the same. */
function withSmallCapsLord(text: string): ReactNode[] {
  return text.split('LORD').flatMap((part, i) => (i === 0
    ? [part]
    : ['L', <Text key={i} style={InText.smallCaps}>ORD</Text>, part]));
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: Size.field,
    paddingHorizontal: Spacing['3.5'],
  },
  back: { paddingLeft: Spacing['1'], paddingRight: Spacing['2.5'] },
  close: { marginLeft: 'auto' },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: Measure.page,
    alignSelf: 'center',
    paddingHorizontal: Spacing['7'],
    paddingTop: Spacing['6'],
    paddingBottom: Spacing['6'],
  },
  section: { flexGrow: 1 },
  kicker: {
    ...Typography.cardMeta,
    fontFamily: FontFamily.uiMedium,
    letterSpacing: Tracking.label,
    // Capitals on purpose: from the approved prototype.
    textTransform: 'uppercase',
  },
  prompt: {
    ...Type.block.title.display,
    letterSpacing: Tracking.display,
    marginTop: Spacing['2.5'],
    marginBottom: Spacing['4'],
  },
  words: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing['5'] },
  // Two per row: the basis leaves room for the gap, and the grow evens them out.
  halfRow: { flexBasis: '40%', flexGrow: 1 },
  wholeRow: { flexBasis: '100%' },
  // A 1 pt rule above each word, as the approved prototype draws it.
  word: { minHeight: Size.row, justifyContent: 'center', borderTopWidth: Stroke.line, paddingVertical: Spacing['2'] },
  wordText: { ...Type.line.title.headline, letterSpacing: Tracking.tight, marginTop: trimToLine(FontSize.headline, 34) },
  answerWord: {
    ...Type.line.title['6xl'],
    letterSpacing: Tracking.display,
    marginTop: Spacing['1.5'] + trimToLine(FontSize['6xl'], 68),
    marginBottom: Spacing['5'],
  },
  passage: { ...Type.read.text.xl },
  verseNumber: { ...Type.line.medium.xs, fontVariant: ['tabular-nums'] },
  source: { ...Typography.cardMeta, marginTop: Spacing['4'] },
  actions: { marginTop: 'auto', paddingTop: Spacing['9'], gap: Spacing['1'] },
  another: { alignSelf: 'center' },
});
